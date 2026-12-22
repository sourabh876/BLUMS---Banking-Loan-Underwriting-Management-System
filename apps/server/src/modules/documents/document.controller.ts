
import { createReadStream } from "node:fs";
import type {
    Request,
    Response,
    NextFunction,
} from "express";

import {
    applicationDocumentParamsSchema,
    documentParamsSchema,
    uploadDocumentSchema,
    listDocumentsSchema,
    verifyDocumentSchema,
    rejectDocumentSchema,
} from "./document.validation.js";

import {
    uploadLoanDocument,
    listApplicationDocuments,
    getLoanDocumentById,
    DocumentServiceError,
    verifyLoanDocument,
    rejectLoanDocument,
    getLoanDocumentFile,
} from "./document.service.js";

const handleDocumentError = (
    error: unknown,
    next: NextFunction
) => {
    if (error instanceof DocumentServiceError) {
        return next(error);
    }

    return next(error);
};

// Upload a document for a loan application.
export const uploadDocumentHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { applicationId } =
            applicationDocumentParamsSchema.parse(req.params);

        const { documentType , replacesDocumentId, } = uploadDocumentSchema.parse(req.body);

        

        const document = await uploadLoanDocument(
            req.file!,                                                             
            applicationId,
            req.authUser.id,
            documentType,
            req,
            replacesDocumentId
        );

        return res.status(201).json({
            success: true,
            message: "Document uploaded successfully.",
            data: document,
        });
    } catch (error) {
        return handleDocumentError(error, next);
    }
};

// List documents associated with an application.
export const listApplicationDocumentsHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { applicationId } =
            applicationDocumentParamsSchema.parse(req.params);

        const query = listDocumentsSchema.parse(req.query);

        const result = await listApplicationDocuments(
            applicationId,
            query.page,
            query.limit,
            {
                applicantId:
                    req.authUser.role === "CUSTOMER"
                        ? req.authUser.id
                        : undefined,
                documentType: query.documentType,
                verificationStatus: query.verificationStatus,
            }
        );

        return res.status(200).json({
            success: true,
            message: "Documents retrieved successfully.",
            data: result.documents,
            pagination: result.pagination,
        });
    } catch (error) {
        return next(error);
    }
};

// Retrieve a single document's metadata.
export const getDocumentByIdHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { documentId } =
            documentParamsSchema.parse(req.params);

        const document = await getLoanDocumentById(
            documentId,
            req.authUser.role === "CUSTOMER"
                ? req.authUser.id
                : undefined
        );

        return res.status(200).json({
            success: true,
            message: "Document retrieved successfully.",
            data: document,
        });
    } catch (error) {
        return next(error);
    }
};


export const verifyDocumentHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { documentId } =
            documentParamsSchema.parse(req.params);

        const input = verifyDocumentSchema.parse(req.body);

        const document = await verifyLoanDocument(
            documentId,
            req.authUser.id,
            input,
            req
        );

        return res.status(200).json({
            success: true,
            message: "Document verified successfully.",
            data: document,
        });
    } catch (error) {
        return next(error);
    }
};



export const rejectDocumentHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { documentId } =
            documentParamsSchema.parse(req.params);

        const input = rejectDocumentSchema.parse(req.body);

        const document = await rejectLoanDocument(
            documentId,
            req.authUser.id,
            input,
            req
        );

        return res.status(200).json({
            success: true,
            message: "Document rejected successfully.",
            data: document,
        });
    } catch (error) {
        return next(error);
    }
};


export const downloadDocumentHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { documentId } =
            documentParamsSchema.parse(req.params);

        const file = await getLoanDocumentFile(
            documentId,
            req.authUser.role === "CUSTOMER"
                ? req.authUser.id
                : undefined
        );

        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, no-store");

        res.type(file.mimeType);
        res.attachment(file.fileName);

        const fileStream = createReadStream(file.filePath);

        fileStream.on("error", (error) => {
            if (res.headersSent) {
                res.destroy(error);
                return;
            }

            next(error);
        });

        fileStream.pipe(res);
    } catch (error) {
        return next(error);
    }
};

