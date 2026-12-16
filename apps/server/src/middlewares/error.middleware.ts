import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export const errorHandler: ErrorRequestHandler = (
    error,
    _req,
    res,
    _next
) => {
    console.error(error);

    if (error instanceof ZodError) {
        res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: error.issues.map((issue) => ({
                field: issue.path.map(String).join("."),
                message: issue.message,
            })),
        });
        return;
    }

    const statusCode =
        typeof error?.statusCode === "number"
            ? error.statusCode
            : typeof error?.status === "number"
              ? error.status
              : 500;

    res.status(statusCode).json({
        success: false,
        message:
            statusCode === 500
                ? "Internal server error"
                : error.message,
    });

};