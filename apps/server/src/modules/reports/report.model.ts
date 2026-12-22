import mongoose, { Schema, type Model } from "mongoose";

import {
  ReportType,
  ApprovalStatus,
  RiskGrade,
  type ReportFilters,
} from "@blums/shared";

interface ReportDocument {
  reportType: ReportType;
  applicationId?: string;
  generatedBy: string;
  generatedAt: Date;
  filters?: ReportFilters;
  data: unknown;
  createdAt: Date;
  updatedAt: Date;
}

const filtersSchema = new Schema<ReportFilters>(
  {
    startDate: String,
    endDate: String,

    approvalStatus: {
      type: String,
      enum: Object.values(ApprovalStatus),
    },

    riskGrade: {
      type: String,
      enum: Object.values(RiskGrade),
    },

    loanType: {
      type: String,
      trim: true,
    },
  },
  { _id: false },
);

const reportSchema = new Schema<ReportDocument>(
  {
    reportType: {
      type: String,
      enum: Object.values(ReportType),
      required: true,
    },

    applicationId: {
      type: String,
      match: /^[a-fA-F0-9]{24}$/,
      required: function (this: ReportDocument): boolean {
        return this.reportType !== ReportType.LOAN_SUMMARY;
      },
    },

    generatedBy: {
      type: String,
      required: true,
      trim: true,
    },

    generatedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },

    filters: {
      type: filtersSchema,
      default: undefined,
    },

    data: {
      type: Schema.Types.Mixed,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "loan_reports",
  },
);

reportSchema.index({ applicationId: 1, generatedAt: -1 });
reportSchema.index({ reportType: 1, generatedAt: -1 });
reportSchema.index({ generatedBy: 1, generatedAt: -1 });
reportSchema.index({ generatedAt: -1 });

export const ReportModel: Model<ReportDocument> =
  (mongoose.models.LoanReport as Model<ReportDocument>) ||
  mongoose.model<ReportDocument>("LoanReport", reportSchema);