import nodemailer from "nodemailer";
import { env } from "../../config/env.js";

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_PORT === 465,
  auth: {
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
  },
});

export type EmailDeliveryOutcome =
  | "RETRYABLE"
  | "REJECTED"
  | "UNCERTAIN";

export class EmailDeliveryError extends Error {
  constructor(
    message: string,
    public readonly outcome: EmailDeliveryOutcome,
    public readonly originalError?: unknown
  ) {
    super(message);
    this.name = "EmailDeliveryError";
  }
}

const classifyEmailError = (error: unknown): EmailDeliveryError => {
  if (error instanceof Error && "responseCode" in error) {
    const responseCode = Number(
      (error as Error & { responseCode?: number }).responseCode
    );

    if (responseCode >= 400 && responseCode < 500) {
      return new EmailDeliveryError(
        `SMTP temporarily rejected the email: ${error.message}`,
        "RETRYABLE",
        error
      );
    }

    if (responseCode >= 500 && responseCode < 600) {
      return new EmailDeliveryError(
        `SMTP permanently rejected the email: ${error.message}`,
        "REJECTED",
        error
      );
    }
  }

  return new EmailDeliveryError(
    error instanceof Error
      ? error.message
      : "Unknown email delivery outcome.",
    "UNCERTAIN",
    error
  );
};


interface SmtpRecipientResponse {
  accepted: Array<string | { address: string }>;
  rejected: Array<string | { address: string }>;
  rejectedErrors?: unknown[];
}

export const validateEmailRecipient = (
  info: SmtpRecipientResponse,
  email: string
): void => {
  const normalizeAddress = (
    recipient: string | { address: string }
  ): string => {
    return (
      typeof recipient === "string"
        ? recipient
        : recipient.address
    ).trim().toLowerCase();
  };

  const targetEmail = email.trim().toLowerCase();

  const recipientWasRejected = info.rejected.some(
    (recipient) => normalizeAddress(recipient) === targetEmail
  );

  if (recipientWasRejected) {
    const rejectionError = info.rejectedErrors?.[0];

    if (rejectionError) {
      throw classifyEmailError(rejectionError);
    }

    throw new EmailDeliveryError(
      "SMTP rejected the recipient without a clear response code.",
      "UNCERTAIN"
    );
  }

  const recipientWasAccepted = info.accepted.some(
    (recipient) => normalizeAddress(recipient) === targetEmail
  );

  if (!recipientWasAccepted) {
    throw new EmailDeliveryError(
      "SMTP did not confirm acceptance of the intended recipient.",
      "UNCERTAIN"
    );
  }
};


export const sendVerificationEmail = async (
  email: string,
  otp: string
): Promise<void> => {
  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: email,
    subject: "Verify your BLUMS account",
    text: `Your BLUMS email verification code is ${otp}. It expires in 10 minutes.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
        <h2>Welcome to BLUMS</h2>
        <p>Use the following code to verify your email address:</p>
        <h1 style="letter-spacing: 8px;">${otp}</h1>
        <p>This code expires in 10 minutes.</p>
        <p>If you did not create a BLUMS account, you can ignore this email.</p>
      </div>
    `,
  });
};

export const sendPasswordResetEmail = async (
  email: string,
  otp: string
): Promise<void> => {
  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: email,
    subject: "Reset your BLUMS password",
    text: `Your BLUMS password reset code is ${otp}. It expires in 10 minutes.`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px;">
        <h2>BLUMS Password Reset</h2>
        <p>We received a request to reset your password.</p>
        <h1 style="letter-spacing: 8px;">${otp}</h1>
        <p>This code expires in 10 minutes.</p>
        <p>If you did not request this, you can ignore this email.</p>
      </div>
    `,
  });
};

export const sendEmailChangeOtp = async (
  email: string,
  otp: string
): Promise<void> => {
  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: email,
    subject: "Verify your new BLUMS email address",
    text: `Your BLUMS email change verification code is ${otp}. It expires in 10 minutes.`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px;">
        <h2>Verify Your New Email Address</h2>
        <p>Use the following code to verify your new BLUMS email address:</p>
        <h1 style="letter-spacing: 8px;">${otp}</h1>
        <p>This code expires in 10 minutes.</p>
        <p>If you did not request this change, you can ignore this email.</p>
      </div>
    `,
  });
};


const escapeHtml = (value: string): string => {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character] ?? character;
  });
};

interface DocumentNotificationEmailInput {
  email: string;
  title: string;
  message: string;
}



export const sendDocumentNotificationEmail = async (
  input: DocumentNotificationEmailInput
): Promise<void> => {
  const safeTitle = escapeHtml(input.title);
  const safeMessage = escapeHtml(input.message);

  try {
    const info = await transporter.sendMail({
      from: env.EMAIL_FROM,
      to: input.email,
      subject: input.title,
      text: input.message,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px;">
          <h2>BLUMS - Loan Application Update</h2>
          <h3>${safeTitle}</h3>
          <p>${safeMessage}</p>
          <p>Please log in to your BLUMS account to view the details.</p>
          <hr />
          <p style="font-size: 12px; color: #777;">
            This is an automated notification from BLUMS.
            Please do not reply to this email.
          </p>
        </div>
      `,
    });
     

    validateEmailRecipient(info, input.email);
 
  } catch (error) {
    if (error instanceof EmailDeliveryError) {
      throw error;
    }

    throw classifyEmailError(error);
  }
};


