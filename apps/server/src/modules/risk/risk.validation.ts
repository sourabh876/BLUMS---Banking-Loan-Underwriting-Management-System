import {
  riskCalculationRequestSchema,
  riskIdParamsSchema,
  riskPaginationSchema,
} from "@blums/shared";

import type { z } from "zod";

// API validation schemas

export const calculateRiskSchema =
  riskCalculationRequestSchema;

export const getRiskByIdSchema =
  riskIdParamsSchema;

export const getRiskByApplicationSchema =
  riskCalculationRequestSchema;

export const listRiskEvaluationsSchema =
  riskPaginationSchema;

// Automatically inferred TypeScript types

export type CalculateRiskBody = z.infer<
  typeof calculateRiskSchema
>;

export type RiskIdParams = z.infer<
  typeof getRiskByIdSchema
>;

export type RiskApplicationParams = z.infer<
  typeof getRiskByApplicationSchema
>;

export type RiskListQuery = z.infer<
  typeof listRiskEvaluationsSchema
>;