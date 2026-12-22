import type { UserRole, UserStatus } from "@blums/shared";

declare global {
  namespace Express {
    interface Request {
      authUser: {
        id: string;
        email: string;
        role: UserRole;
        status: UserStatus;
      };
    }
  }
}

export {};