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

  await transporter.sendMail({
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
};
