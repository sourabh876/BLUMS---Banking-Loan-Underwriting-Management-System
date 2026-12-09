import {
  reportInputSchema,
  reportQuerySchema,
  reportIdParamsSchema,
  reportApplicationParamsSchema,
  reportExportQuerySchema,
} from "@blums/shared";

// 1. Validate report generation input
export const validateReportInput = (input: unknown) =>
  reportInputSchema.parse(input);

// 2. Validate report query
export const validateReportQuery = (query: unknown) =>
  reportQuerySchema.parse(query);

// 3. Validate report ID
export const validateReportId = (params: unknown) =>
  reportIdParamsSchema.parse(params);

// 4. Validate application ID
export const validateReportApplicationId = (
  params: unknown,
) => reportApplicationParamsSchema.parse(params);

// 5. Validate export format
export const validateReportExportQuery = (
  query: unknown,
) => reportExportQuerySchema.parse(query);

// 6. Export validation functions
export const reportValidation = {
  validateReportInput,
  validateReportQuery,
  validateReportId,
  validateReportApplicationId,
  validateReportExportQuery,
};