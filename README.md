# BLUMS --- Banking Loan Underwriting Management System

A full-stack loan underwriting platform built with a React + TypeScript
client and a Node.js + Express + TypeScript API. MongoDB stores
application data, while Redis and BullMQ handle background jobs such as
email notifications, outbox dispatch, recovery, and notification
cleanup.

> **Repository:**
> `https://github.com/sourabh876/BLUMS---Banking-Loan-Underwriting-Management-System.git`\
> **Monorepo:** npm workspaces (`apps/client`, `apps/server`,
> `packages/shared`)

------------------------------------------------------------------------

## 1. Project structure

``` text
BLUMS/
├── apps/
│   ├── client/          # React + Vite + TypeScript frontend
│   └── server/          # Express + TypeScript backend and workers
├── packages/
│   └── shared/          # Shared TypeScript types and constants
├── package.json         # Root workspace scripts
├── package-lock.json
└── README.md
```

The backend is a modular monolith: the API and its feature modules run
in one server application. Background workers run as part of the server
process and use Redis/BullMQ for asynchronous work.

## 2. Technology stack

  Area                         Technology
  ---------------------------- -----------------------------------------------
  Frontend                     React, Vite, TypeScript
  Backend                      Node.js, Express, TypeScript
  Database                     MongoDB, Mongoose
  Validation                   Zod
  Authentication               JWT access/refresh tokens in HttpOnly cookies
  Password hashing             bcrypt
  Background jobs              BullMQ
  Queue/cache infrastructure   Redis, ioredis
  Email                        Nodemailer / SMTP
  Shared contracts             `@blums/shared`

## 3. Prerequisites

Install these before setting up the project:

-   **Git**
-   **Node.js** and **npm** (use the same Node major version as the rest
    of the team where possible)
-   **Docker Desktop** (recommended for running Redis)
-   **MongoDB** with replica-set support enabled
-   An SMTP account and credentials if you need to test email delivery

Check your installations:

``` powershell
node --version
npm --version
git --version
docker --version
docker compose version
mongosh --version
```

The MongoDB instance must support transactions. This project has been
developed against a local MongoDB replica set named `rs0`.

## 4. Clone the repository

Open PowerShell:

``` powershell
git clone https://github.com/sourabh876/BLUMS---Banking-Loan-Underwriting-Management-System.git
cd BLUMS---Banking-Loan-Underwriting-Management-System
```

To work from the shared integration branch:

``` powershell
git checkout develop
git pull origin develop
```

Create your own feature branch rather than committing directly to
`develop`:

``` powershell
git checkout -b feature/your-feature-name
```

**Important:** The `develop` branch must contain the backend/client
changes you need. If the Dev A changes have not yet been merged into
`develop`, coordinate with the team and use the agreed branch containing
those changes.

## 5. Install dependencies

Run this once from the repository root:

``` powershell
npm ci
```

Build the shared package before building or running the server:

``` powershell
npm run build --workspace=@blums/shared
```

The shared package exports common types, enums, and constants used by
the client and server. Rebuild it after changing files under
`packages/shared/src/`.

## 6. Configure environment variables

The backend reads its environment file from:

``` text
apps/server/.env
```

Create that file locally. Do not commit it or send its secret values to
other people.

Example template:

``` dotenv
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173

MONGO_URI=mongodb://127.0.0.1:27017/blums?replicaSet=rs0

JWT_ACCESS_SECRET=replace_with_a_long_random_secret
JWT_REFRESH_SECRET=replace_with_a_different_long_random_secret
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

OTP_SECRET=replace_with_a_long_random_secret

SMTP_HOST=your_smtp_host
SMTP_PORT=587
SMTP_USER=your_smtp_username
SMTP_PASS=your_smtp_password
EMAIL_FROM=BLUMS <no-reply@example.com>

REDIS_HOST=127.0.0.1
REDIS_PORT=6379
# REDIS_PASSWORD=
```

Notes:

-   Replace every placeholder with values appropriate to your local
    environment.
-   Use different, strong random values for the JWT and OTP secrets.
-   `CLIENT_URL` must match the URL/port used by the Vite client so
    credentialed CORS requests work.
-   Configure valid SMTP credentials to test verification,
    password-reset, email-change, and document-notification emails.
-   Do not use production secrets in a local development environment.
-   Never commit `.env` files.

### Client environment

The client runs with Vite. If the client contains an `.env.example`,
copy it to `apps/client/.env` and fill in the values.

The exact client-side API environment variable depends on the API
configuration currently used in `apps/client`. Check the client API
configuration before setting it; do not assume that the variable name is
the same across branches. The local backend base URL is:

``` text
http://localhost:5000/api/v1
```

Vite environment variables exposed to browser code must use the `VITE_`
prefix. Never put private secrets in client environment variables.

## 7. Start MongoDB

MongoDB must run as a **replica set**, because transaction-based
operations are used by the backend.

Use your local MongoDB service or a team-approved MongoDB deployment.
Ensure the replica-set name is `rs0` and that the connection string in
`MONGO_URI` includes:

``` text
?replicaSet=rs0
```

Check the replica-set status:

``` powershell
mongosh "mongodb://127.0.0.1:27017/blums?replicaSet=rs0"
```

Then, inside `mongosh`:

``` javascript
rs.status()
```

If the instance is already configured as `rs0`, do not run
`rs.initiate()` again. If you are setting up a new standalone local
MongoDB instance, configure it to start with replica-set mode first,
then initialize it once:

``` javascript
rs.initiate()
```

Wait until the node becomes PRIMARY, then confirm:

``` javascript
rs.status()
```

If `rs.initiate()` reports that replication is not enabled, MongoDB was
started without replica-set configuration. Stop it and configure the
MongoDB service with `--replSet rs0` (and the appropriate database path)
before initializing. Follow the installation method used on your
machine.

## 8. Start Redis

Redis is used by BullMQ workers. The simplest local setup is Docker.

Start Redis:

``` powershell
docker run -d `
  --name blums-redis `
  -p 6379:6379 `
  -v blums-redis-data:/data `
  redis:latest `
  redis-server --appendonly yes
```

Verify that Redis is responding:

``` powershell
docker exec -it blums-redis redis-cli ping
```

Expected output:

``` text
PONG
```

If the container already exists, start it instead of creating another
one:

``` powershell
docker start blums-redis
```

To stop Redis:

``` powershell
docker stop blums-redis
```

The named Docker volume keeps Redis data between container restarts. Do
not remove the volume unless you intentionally want to delete that local
Redis data.

## 9. Run the application

Make sure MongoDB and Redis are running, and that `apps/server/.env` is
configured.

Open **two PowerShell terminals** at the repository root.

### Terminal 1 --- backend API and workers

``` powershell
npm run dev:server
```

This starts the Express development server. The server connects to
MongoDB and initializes the configured Redis/BullMQ queues, workers, and
scheduled jobs.

Backend health check:

``` text
http://localhost:5000/api/v1/health
```

The health endpoint should return a successful response when the API is
running.

### Terminal 2 --- frontend client

``` powershell
npm run dev:client
```

Vite normally serves the client at:

``` text
http://localhost:5173
```

Open that URL in your browser. If Vite selects a different port because
the default is occupied, use the URL printed in the terminal and make
sure `CLIENT_URL` and the client API configuration match.

## 10. Build commands

Run these commands from the repository root.

Build shared types:

``` powershell
npm run build --workspace=@blums/shared
```

Build the backend:

``` powershell
npm run build:server
```

The root server build script targets the `@blums/server` workspace.

For a clean build after shared-package changes:

``` powershell
npm run build --workspace=@blums/shared
npm run build:server
```

Use the client workspace's own scripts for a production client build:

``` powershell
npm run build --workspace=@blums/client
```

If the client workspace does not expose a `build` script on your current
branch, inspect `apps/client/package.json` and use the script defined
there.

## 11. Background processing overview

The API handles normal request/response operations. Redis/BullMQ handles
work that should happen asynchronously.

``` text
Client
  |
  | HTTP request
  v
Express API
  |
  +----> MongoDB
  |       |
  |       +---- Application / user / document data
  |       +---- In-app notifications
  |       +---- Audit logs
  |       +---- Outbox events
  |
  +----> Redis / BullMQ queues
           |
           +---- Outbox dispatcher
           |       Reads pending Outbox events
           |       Adds email jobs to the email queue
           |
           +---- Notification email worker
           |       Sends email through SMTP
           |       Records delivery outcome
           |       Retries retryable failures
           |
           +---- Recovery worker
           |       Reconciles failed or stale deliveries
           |
           +---- Cleanup worker
                   Removes eligible old read notifications
```

Redis is not the primary database. MongoDB remains the source of truth
for application records, notifications, outbox events, and
email-delivery records.

### Notification delivery flow

1.  A document event occurs, such as upload, verification, rejection, or
    replacement upload.
2.  The backend writes the in-app notification and corresponding Outbox
    event as part of the notification transaction.
3.  The Outbox dispatcher claims pending events and adds BullMQ jobs to
    Redis.
4.  The email worker processes the job and sends the message through
    SMTP.
5.  The delivery record tracks the result, including successful,
    rejected, retryable, or uncertain outcomes.
6.  Retry and recovery processes handle eligible failures. Uncertain
    delivery outcomes are not blindly resent because the recipient may
    already have received the email.
7.  The cleanup worker removes eligible read in-app notifications older
    than the configured retention period.

### Current retention settings

-   Completed email queue jobs: retained for up to 24 hours, subject to
    the configured count limit.
-   Failed email queue jobs: retained for up to 7 days.
-   Read in-app notifications: cleanup targets records older than 90
    days.
-   These settings apply to different records. BullMQ job cleanup does
    **not** delete MongoDB notification, Outbox, or delivery records.

## 12. Useful development commands

Run from the repository root:

``` powershell
# Start backend
npm run dev:server

# Start frontend
npm run dev:client

# Build shared package
npm run build --workspace=@blums/shared

# Build backend
npm run build:server

# Inspect installed workspace dependencies
npm ls --workspace=@blums/server
```

Backend scripts and test/inspection utilities are located under:

``` text
apps/server/src/scripts/
```

Use a script only when you know what it does. Some scripts create test
records, send test emails, or interact with the local database. Review
the script before running it, and use a development database and test
email addresses.

## 13. Common problems

### `ECONNREFUSED` when connecting to MongoDB

-   Confirm the MongoDB service is running.
-   Confirm the host and port in `MONGO_URI`.
-   Confirm that the replica set is configured and has a PRIMARY member.
-   Confirm the replica-set name in the URI is `rs0`.

### MongoDB transaction or replica-set error

The backend uses transactions. A standalone MongoDB instance without
replica-set mode will not support the required transaction workflow.
Start MongoDB with replica-set configuration and initialize the replica
set once.

### Redis connection error / `ECONNREFUSED 127.0.0.1:6379`

Check the container:

``` powershell
docker ps
docker start blums-redis
docker exec -it blums-redis redis-cli ping
```

Confirm `REDIS_HOST` and `REDIS_PORT` in `apps/server/.env`.

### `Cannot find module` after installing dependencies

Run from the repository root:

``` powershell
npm ci
npm run build --workspace=@blums/shared
```

If the same specific package is still reported missing, do not randomly
install multiple packages or edit the lockfile by hand. Share the exact
error and the output of the relevant `npm ls <package-name>` command
with the team so the dependency/lockfile issue can be diagnosed
consistently.

### Shared package import or declaration errors

Rebuild the shared package:

``` powershell
npm run build --workspace=@blums/shared
npm run build:server
```

### CORS or cookie authentication problems

-   Confirm `CLIENT_URL` matches the exact frontend origin, including
    protocol and port.
-   Confirm the client sends credentialed requests where required.
-   Confirm the backend cookie parser and CORS credential settings are
    enabled.
-   Do not work around authentication by exposing tokens to browser
    local storage.

### Email is not being delivered

-   Confirm SMTP host, port, username, password, and sender address.
-   Confirm the SMTP provider permits the configured connection/security
    mode.
-   Check backend logs and the email-delivery record before retrying
    manually.
-   A delivery marked uncertain needs investigation; blindly resending
    can cause duplicate emails.

### Port already in use

If port `5000`, `5173`, or `6379` is already occupied, stop the
conflicting process/container or coordinate a port change with the team.
Update the corresponding environment and client configuration
consistently.

## 14. Team Git workflow

Recommended workflow:

``` text
main
  |
  +---- develop
          |
          +---- feature/dev-a-...
          |
          +---- feature/dev-b-...
```

1.  Pull the latest `develop`.

2.  Create a feature branch for your task.

3.  Commit only your task-related changes.

4.  Push your branch and set its upstream on the first push:

    ``` powershell
    git push --set-upstream origin feature/your-feature-name
    ```

5.  Open a Pull Request targeting `develop`.

6.  Resolve review feedback and merge only after checks/review.

7.  Pull the updated `develop` before starting the next task.

Do not commit `.env`, credentials, local uploads, `node_modules`, or
generated build output. Confirm `.gitignore` covers these files before
pushing.

## 15. Before asking for help

When reporting a setup issue, include:

-   The command you ran.
-   The complete error message (remove secrets, tokens, passwords, and
    private connection strings).
-   Whether MongoDB is PRIMARY in replica set `rs0`.
-   Whether `docker exec -it blums-redis redis-cli ping` returns `PONG`.
-   The output of `node --version` and `npm --version`.

Never share `.env` contents, JWT secrets, SMTP passwords, OTP secrets,
or real customer data in an issue or team chat.

------------------------------------------------------------------------

## Quick start checklist

-   [ ] Git, Node.js, npm, MongoDB, and Docker installed
-   [ ] Repository cloned and correct branch checked out
-   [ ] `npm ci` completed
-   [ ] Shared package built
-   [ ] `apps/server/.env` created and configured
-   [ ] MongoDB running as replica set `rs0`
-   [ ] Redis container running and `PING` returns `PONG`
-   [ ] Backend started with `npm run dev:server`
-   [ ] Health endpoint responds at
    `http://localhost:5000/api/v1/health`
-   [ ] Frontend started with `npm run dev:client`
-   [ ] Client opened at the Vite URL shown in the terminal

**Local development URLs**

-   Frontend: `http://localhost:5173`
-   Backend: `http://localhost:5000`
-   Backend health: `http://localhost:5000/api/v1/health`
