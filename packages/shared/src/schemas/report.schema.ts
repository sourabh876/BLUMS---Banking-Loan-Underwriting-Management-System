import { z } from "zod";

import {
  ReportType,
  ReportFormat,
} from "../enums/report-type.enum.js";

import { ApprovalStatus } from "../enums/approval-status.enum.js";
import { RiskGrade } from "../enums/risk-grade.enum.js";

// MongoDB ObjectId validation
const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid MongoDB ObjectId");

// Common report filters
const filterFields = {
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional(),
  approvalStatus: z.enum(ApprovalStatus).optional(),
  riskGrade: z.enum(RiskGrade).optional(),
  loanType: z.string().trim().min(1).max(100).optional(),
};

// Validate date range
const isValidDateRange = (data: {
  startDate?: string;
  endDate?: string;
}): boolean =>
  !data.startDate ||
  !data.endDate ||
  data.startDate <= data.endDate;

// Report filters
export const reportFiltersSchema = z
  .strictObject(filterFields)
  .refine(isValidDateRange, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

// Report generation
export const reportInputSchema = z
  .strictObject({
    reportType: z.enum(ReportType),
    applicationId: objectIdSchema.optional(),
    format: z.enum(ReportFormat).default(ReportFormat.JSON),
    filters: reportFiltersSchema.optional(),
  })
  .superRefine((data, ctx) => {
    const isSummary =
      data.reportType === ReportType.LOAN_SUMMARY;

    if (!isSummary && !data.applicationId) {
      ctx.addIssue({
        code: "custom",
        path: ["applicationId"],
        message: "Application ID is required",
      });
    }

    if (isSummary && data.applicationId) {
      ctx.addIssue({
        code: "custom",
        path: ["applicationId"],
        message: "Application ID is not allowed for summary reports",
      });
    }
  });

// Report listing and pagination
export const reportQuerySchema = z
  .strictObject({
    ...filterFields,
    reportType: z.enum(ReportType).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .refine(isValidDateRange, {
    message: "Invalid date range",
    path: ["endDate"],
  });

// Report ID validation
export const reportIdParamsSchema = z.strictObject({
  reportId: objectIdSchema,
});

// Application ID validation
export const reportApplicationParamsSchema = z.strictObject({
  applicationId: objectIdSchema,
});

// Export format validation
export const reportExportQuerySchema = z.strictObject({
  format: z.enum(ReportFormat).default(ReportFormat.JSON),
});

// Inferred validation types
export type ReportInputData = z.infer<typeof reportInputSchema>;
export type ReportQueryData = z.infer<typeof reportQuerySchema>;
export type ReportExportQueryData = z.infer<
  typeof reportExportQuerySchema
>;