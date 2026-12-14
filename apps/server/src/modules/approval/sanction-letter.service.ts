import { ApprovalStatus } from "@blums/shared";

import {
  getApprovalByApplicationId,
  ApprovalServiceError,
} from "./approval.service.js";

import {
  getLatestEligibility,
} from "../eligibility/eligibility.service.js";

// 1. Sanction letter details

export interface SanctionLetter {
  sanctionReference: string;
  applicationId: string;
  approvalId: string;
  sanctionedAmount: number;
  interestRate: number;
  tenureMonths: number;
  monthlyEMI: number;
  approvedBy: string;
  approvedAt: Date;
  currency: "INR";
  status: "SANCTIONED";
  termsAndConditions: string[];
}

// 2. Generate sanction letter

export const generateSanctionLetter = async (
  applicationId: string,
): Promise<SanctionLetter> => {
  const approval =
    await getApprovalByApplicationId(applicationId);

  // Verify approval status

  if (approval.status !== ApprovalStatus.APPROVED) {
    throw new ApprovalServiceError(
      "LOAN_NOT_APPROVED",
      "Sanction letter can only be generated for approved loans",
      409,
    );
  }

  // Verify approval details

  if (!approval.decidedBy || !approval.decidedAt) {
    throw new ApprovalServiceError(
      "INCOMPLETE_APPROVAL",
      "Approval decision details are missing",
      409,
    );
  }

  // Retrieve eligibility details

  const eligibility =
    await getLatestEligibility(applicationId);

  // Prevent outdated sanction letters

  if (
    approval.eligibilityId.toString() !== eligibility.id ||
    new Date(eligibility.updatedAt).getTime() >
      approval.decidedAt.getTime()
  ) {
    throw new ApprovalServiceError(
      "STALE_ELIGIBILITY",
      "Eligibility has changed after approval",
      409,
    );
  }

  // Verify loan eligibility

  if (eligibility.status !== "ELIGIBLE") {
    throw new ApprovalServiceError(
      "LOAN_NOT_ELIGIBLE",
      "Loan eligibility requirements are not satisfied",
      409,
    );
  }

  // Prevent sanction letters with unconfirmed lending terms

  throw new ApprovalServiceError(
    "SANCTION_TERMS_UNCONFIRMED",
    "Confirmed lending terms are required to generate a sanction letter",
    409,
  );
};

// 3. Export sanction letter service

export const sanctionLetterService = {
  generateSanctionLetter,
};