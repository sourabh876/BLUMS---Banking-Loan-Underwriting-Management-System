import type {
  Request,
  Response,
  NextFunction,
} from "express";

import {
  generateReport,
  getReportById,
  getReportsByApplicationId,
  getAllReports,
  ReportServiceError,
  type ReportDependencies,
} from "./report.service.js";

import { exportReport } from "./report.export.js";

import {
  validateReportInput,
  validateReportQuery,
  validateReportId,
  validateReportApplicationId,
  validateReportExportQuery,
} from "./report.validation.js";

// 1. Controller dependencies
export interface ReportControllerDependencies
  extends ReportDependencies {
  getAuthenticatedUserId: (
    req: Request,
  ) => string | undefined;
}

// 2. Create report controller
export const createReportController = (
  dependencies: ReportControllerDependencies,
) => {
  // Generate report
  const generate = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId =
        dependencies.getAuthenticatedUserId(req);

      if (!userId) {
        throw new ReportServiceError(
          "UNAUTHORIZED",
          "Authentication required",
          401,
        );
      }

      const input = validateReportInput(req.body);

      const report = await generateReport(
        input,
        userId,
        dependencies,
      );

      res.status(201).json({
        success: true,
        message: "Report generated successfully",
        data: report,
      });
    } catch (error) {
      next(error);
    }
  };

  // Get report by ID
  const getById = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { reportId } = validateReportId(req.params);

      const report = await getReportById(reportId);

      res.status(200).json({
        success: true,
        data: report,
      });
    } catch (error) {
      next(error);
    }
  };

  // Get reports by application ID
  const getByApplicationId = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { applicationId } =
        validateReportApplicationId(req.params);

      const reports =
        await getReportsByApplicationId(applicationId);

      res.status(200).json({
        success: true,
        data: reports,
      });
    } catch (error) {
      next(error);
    }
  };

  // Get all reports
  const getAll = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const query = validateReportQuery(req.query);

      const result = await getAllReports(query);

      res.status(200).json({
        success: true,
        data: result.reports,
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  };

  // Download report
  const download = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { reportId } = validateReportId(req.params);

      const { format } =
        validateReportExportQuery(req.query);

      const report = await exportReport(
        reportId,
        format,
      );

      res.setHeader(
        "Content-Type",
        report.contentType,
      );

      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${report.fileName}"`,
      );

      res.setHeader("Cache-Control", "no-store");

      res.status(200).send(
        typeof report.content === "string"
          ? report.content
          : Buffer.from(report.content),
      );
    } catch (error) {
      next(error);
    }
  };

  return {
    generate,
    getById,
    getByApplicationId,
    getAll,
    download,
  };
};