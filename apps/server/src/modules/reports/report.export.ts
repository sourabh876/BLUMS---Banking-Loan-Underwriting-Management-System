import PDFDocument from "pdfkit";

import {
  ReportFormat,
  type ReportExport,
} from "@blums/shared";

import { getReportById } from "./report.service.js";

// 1. Convert value into CSV-safe text
const escapeCsv = (value: unknown): string => {
  let text =
    value === null || value === undefined
      ? ""
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);

  // Prevent spreadsheet formula injection
  if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
};

// 2. Generate CSV content
const generateCsv = (
  report: Record<string, unknown>,
): string => {
  const rows = Object.entries(report).map(
    ([key, value]) =>
      `${escapeCsv(key)},${escapeCsv(value)}`,
  );

  return ["Field,Value", ...rows].join("\r\n");
};

// 3. Generate PDF content
const generatePdf = (
  report: Record<string, unknown>,
): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({
      size: "A4",
      margin: 50,
    });

    const chunks: Buffer[] = [];

    document.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });

    document.on("end", () => {
      resolve(Buffer.concat(chunks));
    });

    document.on("error", reject);

    document
      .fontSize(20)
      .text("BLUMS - Loan Report", {
        align: "center",
      });

    document.moveDown();

    for (const [key, value] of Object.entries(report)) {
      document
        .fontSize(12)
        .font("Helvetica-Bold")
        .text(key);

      document
        .fontSize(10)
        .font("Helvetica")
        .text(
          typeof value === "object"
            ? JSON.stringify(value, null, 2)
            : String(value ?? ""),
        );

      document.moveDown();
    }

    document.end();
  });
};

// 4. Export report
export const exportReport = async (
  reportId: string,
  format: ReportFormat = ReportFormat.JSON,
): Promise<ReportExport> => {
  const report = await getReportById(reportId);

  const data: Record<string, unknown> = {
    reportId: String(report._id),
    reportType: report.reportType,
    applicationId: report.applicationId,
    generatedBy: report.generatedBy,
    generatedAt: report.generatedAt,
    filters: report.filters,
    data: report.data,
  };

  const fileName = `loan-report-${reportId}`;

  switch (format) {
    case ReportFormat.JSON:
      return {
        fileName: `${fileName}.json`,
        contentType: "application/json",
        format,
        content: JSON.stringify(data, null, 2),
      };

    case ReportFormat.CSV:
      return {
        fileName: `${fileName}.csv`,
        contentType: "text/csv; charset=utf-8",
        format,
        content: generateCsv(data),
      };

    case ReportFormat.PDF:
      return {
        fileName: `${fileName}.pdf`,
        contentType: "application/pdf",
        format,
        content: await generatePdf(data),
      };

    default:
      throw new Error("Unsupported report format");
  }
};

// 5. Export service
export const reportExportService = {
  exportReport,
};