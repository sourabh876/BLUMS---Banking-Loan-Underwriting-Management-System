
import mongoose from "mongoose";
import type { Request, Response } from "express";
import { createHash } from "node:crypto";
import { readFile, unlink, access } from "node:fs/promises";

import { createReadStream } from "node:fs";
import path from "node:path";

import type { DocumentType } from "@blums/shared";

import { LoanApplication } from "../loan-applications/loan-application.model.js";
import { LoanDocument } from "./document.model.js";
import { createAuditLog } from "../audit/audit-log.service.js";
import { notifyDocumentEvent } from "../notifications/notification.service.js";

import type {
    VerifyDocumentInput,
    RejectDocumentInput,
} from "./document.validation.js";

export class DocumentServiceError extends Error {
    constructor(
        message: string,
        public readonly statusCode: number
    ) {
        super(message);
        this.name = "DocumentServiceError";
    }
}

const getFileSignatureType = (buffer: Buffer): string | null => {
    // PDF signature: %PDF-
    if (buffer.subarray(0, 5).toString() === "%PDF-") {
        return "application/pdf";
    }

    // JPEG signature: FF D8 FF
    if (
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return "image/jpeg";
    }

    // PNG signature
    if (
        buffer.subarray(0, 8).equals(
            Buffer.from([
                0x89, 0x50, 0x4e, 0x47,
                0x0d, 0x0a, 0x1a, 0x0a,
            ])
        )
    ) {
        return "image/png";
    }

    return null;
};

export const uploadLoanDocument = async (
    file: Express.Multer.File,
    applicationId: string,
    applicantId: string,
    documentType: DocumentType,
    request?: Request,
    replacesDocumentId?: string
) => {
    if (!file) {
        throw new DocumentServiceError(
            "Please upload a document.",
            400
        );
    }

    try {
        // Read the actual file and verify its signature.
        const fileBuffer = await readFile(file.path);
        const actualMimeType = getFileSignatureType(fileBuffer);

        if (!actualMimeType || actualMimeType !== file.mimetype) {
            throw new DocumentServiceError(
                "The uploaded file content does not match its file type.",
                400
            );
        }

        const checksum = createHash("sha256")
            .update(fileBuffer)
            .digest("hex");

        const session = await mongoose.startSession();

        try {


            const createdDocument = await session.withTransaction(async () => {
                // Confirm that the application belongs to this customer.
                const application = await LoanApplication.findOne({
                    _id: applicationId,
                    applicantId,
                }).session(session);

                if (!application) {
                    throw new DocumentServiceError(
                        "Loan application not found.",
                        404
                    );
                }

                // Documents can be uploaded during these stages.
                const allowedStatuses = [
                    "DRAFT",
                    "SUBMITTED",
                    "MORE_INFO_REQUIRED",
                ];

                if (!allowedStatuses.includes(application.status)) {
                    throw new DocumentServiceError(
                        "Documents cannot be uploaded at this application stage.",
                        400
                    );
                }


                let previousDocument = null;

                if (replacesDocumentId) {
                    previousDocument = await LoanDocument.findOne({
                        _id: replacesDocumentId,
                        applicationId: application._id,
                        applicantId,
                        documentType,
                    }).session(session);

                    if (!previousDocument) {
                        throw new DocumentServiceError(
                            "The document being replaced was not found.",
                            404
                        );
                    }

                    if (
                        previousDocument.verificationStatus !== "REJECTED" &&
                        previousDocument.verificationStatus !== "RESUBMISSION_REQUIRED"
                    ) {
                        throw new DocumentServiceError(
                            "Only rejected documents can be replaced.",
                            400
                        );
                    }

                    // Prevent multiple replacement uploads for the same rejected version.
                    const existingReplacement = await LoanDocument.exists({
                        replacesDocumentId: previousDocument._id,
                    }).session(session);

                    if (existingReplacement) {
                        throw new DocumentServiceError(
                            "A replacement has already been uploaded for this document.",
                            409
                        );
                    }
                }


                const documents = await LoanDocument.create(
                    [
                        {
                            applicationId: application._id,
                            applicantId: application.applicantId,
                            documentType,
                            fileName: file.originalname,
                            storageKey: file.filename,
                            mimeType: actualMimeType,
                            fileSize: file.size,
                            checksum,
                            verificationStatus: "PENDING",
                            uploadedBy: applicantId,
                            replacesDocumentId:
                                previousDocument?._id ?? null,
                        },
                    ],
                    { session }
                );

                const doc = documents[0];

                if (!doc) {
                    throw new Error("Document creation failed.");
                }

                await createAuditLog({
                    action: "DOCUMENT_UPLOADED",
                    performedBy: applicantId,
                    targetType: "DOCUMENT",
                    targetId: createdDocument._id.toString(),
                    newValue: {
                        applicationId: application._id.toString(),
                        documentType,
                        fileName: file.originalname,
                        verificationStatus: "PENDING",
                        replacesDocumentId:
                            previousDocument?._id.toString() ?? null,
                    },
                    request,
                    session,
                });

                return doc;
            });

            if (!createdDocument) {
                throw new Error("Document upload could not be completed.");
            }

            const isReplacement = Boolean(replacesDocumentId);

            await notifyDocumentEvent({
                recipientId: applicantId,
                title: isReplacement
                    ? "Replacement document uploaded"
                    : "Document uploaded",
                message: isReplacement
                    ? `Your replacement ${documentType.replaceAll("_", " ").toLowerCase()} has been uploaded successfully and is awaiting verification.`
                    : `Your ${documentType.replaceAll("_", " ").toLowerCase()} has been uploaded successfully and is awaiting verification.`,
                type: isReplacement
                    ? "DOCUMENT_REPLACEMENT_UPLOADED"
                    : "DOCUMENT_UPLOADED",
                targetId: createdDocument._id.toString(),
            });

            return createdDocument;
        } finally {
            await session.endSession();
        }
    } catch (error) {
        // MongoDB transaction failures must not leave orphaned files.
        await unlink(file.path).catch(() => undefined);
        throw error;
    }
};


export const listApplicationDocuments = async (
    applicationId: string,
    page: number,
    limit: number,
    filters: {
        applicantId?: string;
        documentType?: DocumentType;
        verificationStatus?: string;
    } = {}
) => {
    // Confirm that the application exists and apply customer ownership
    // when applicantId is provided.
    const applicationFilter: Record<string, unknown> = {
        _id: applicationId,
    };

    if (filters.applicantId) {
        applicationFilter.applicantId = filters.applicantId;
    }

    const application = await LoanApplication.findOne(
        applicationFilter
    ).select("_id applicantId");

    if (!application) {
        throw new DocumentServiceError(
            "Loan application not found.",
            404
        );
    }

    const documentFilter: Record<string, unknown> = {
        applicationId: application._id,
    };

    if (filters.documentType) {
        documentFilter.documentType = filters.documentType;
    }

    if (filters.verificationStatus) {
        documentFilter.verificationStatus =
            filters.verificationStatus;
    }

    const skip = (page - 1) * limit;

    const [documents, total] = await Promise.all([
        LoanDocument.find(documentFilter)
            .select("-storageKey -checksum")
            .populate("verifiedBy", "firstName lastName email")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),

        LoanDocument.countDocuments(documentFilter),
    ]);

    return {
        documents,
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        },
    };
};

export const getLoanDocumentById = async (
    documentId: string,
    applicantId?: string
) => {
    const filter: Record<string, unknown> = {
        _id: documentId,
    };

    if (applicantId) {
        filter.applicantId = applicantId;
    }

    const document = await LoanDocument.findOne(filter)
        .select("-storageKey -checksum")
        .populate("verifiedBy", "firstName lastName email")
        .populate("uploadedBy", "firstName lastName email")
        .lean();

    if (!document) {
        throw new DocumentServiceError(
            "Document not found.",
            404
        );
    }

    return document;
};

export const verifyLoanDocument = async (
    documentId: string,
    reviewerId: string,
    input: VerifyDocumentInput,
    request?: Request
) => {
    const session = await mongoose.startSession();

    try {
        const updatedDocument = await session.withTransaction(async () => {
            const document = await LoanDocument.findById(documentId)
                .session(session);

            if (!document) {
                throw new DocumentServiceError("Document not found.", 404);
            }

            if (document.verificationStatus !== "PENDING") {
                throw new DocumentServiceError(
                    "Only pending documents can be verified.",
                    400
                );
            }

            const previousValue = {
                verificationStatus: document.verificationStatus,
            };

            document.verificationStatus = "VERIFIED";
            document.verifiedBy = new mongoose.Types.ObjectId(reviewerId);
            document.verifiedAt = new Date();
            document.rejectionReason = null;

            await document.save({ session });

            await createAuditLog({
                action: "DOCUMENT_VERIFIED",
                performedBy: reviewerId,
                targetType: "DOCUMENT",
                targetId: document._id.toString(),
                previousValue,
                newValue: {
                    verificationStatus: "VERIFIED",
                    remarks: input.remarks ?? null,
                },
                request,
                session,
            });

            return document;
        });

        if (!updatedDocument) {
            throw new Error("Document verification could not be completed.");
        }

        await notifyDocumentEvent({
            recipientId: updatedDocument.applicantId.toString(),
            title: "Document verified",
            message: `Your ${updatedDocument.documentType.replaceAll("_", " ").toLowerCase()} has been successfully verified.`,
            type: "DOCUMENT_VERIFIED",
            targetId: updatedDocument._id.toString(),
        });

        return updatedDocument;
    } finally {
        await session.endSession();
    }
};


export const rejectLoanDocument = async (
    documentId: string,
    reviewerId: string,
    input: RejectDocumentInput,
    request?: Request
) => {
    const session = await mongoose.startSession();

    try {
        const updatedDocument = await session.withTransaction(async () => {
            const document = await LoanDocument.findById(documentId)
                .session(session);

            if (!document) {
                throw new DocumentServiceError("Document not found.", 404);
            }

            if (document.verificationStatus !== "PENDING") {
                throw new DocumentServiceError(
                    "Only pending documents can be rejected.",
                    400
                );
            }

            const previousValue = {
                verificationStatus: document.verificationStatus,
            };

            document.verificationStatus = "REJECTED";
            document.verifiedBy = new mongoose.Types.ObjectId(reviewerId);
            document.verifiedAt = new Date();
            document.rejectionReason = input.rejectionReason;

            await document.save({ session });

            await createAuditLog({
                action: "DOCUMENT_REJECTED",
                performedBy: reviewerId,
                targetType: "DOCUMENT",
                targetId: document._id.toString(),
                reason: input.rejectionReason,
                previousValue,
                newValue: {
                    verificationStatus: "REJECTED",
                    rejectionReason: input.rejectionReason,
                },
                request,
                session,
            });

            return document;
        });

        if (!updatedDocument) {
            throw new Error("Document rejection could not be completed.");
        }

        await notifyDocumentEvent({
            recipientId: updatedDocument.applicantId.toString(),
            title: "Document rejected",
            message: `Your ${updatedDocument.documentType.replaceAll("_", " ").toLowerCase()} has been rejected. Reason: ${updatedDocument.rejectionReason}`,
            type: "DOCUMENT_REJECTED",
            targetId: updatedDocument._id.toString(),
        });

        return updatedDocument;
    } finally {
        await session.endSession();
    }
};


export const getLoanDocumentFile = async (
    documentId: string,
    applicantId?: string
) => {
    const filter: Record<string, unknown> = {
        _id: documentId,
    };

    // Customers can access only their own documents.
    if (applicantId) {
        filter.applicantId = applicantId;
    }

    const document = await LoanDocument.findOne(filter)
        .select("fileName storageKey mimeType")
        .lean();

    if (!document) {
        throw new DocumentServiceError(
            "Document not found.",
            404
        );
    }

    // Never trust a storage key supplied by the client.
    // Only accept the UUID-based filenames generated by Multer.
    const validStorageKey =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|jpeg|png)$/i;

    if (!validStorageKey.test(document.storageKey)) {
        throw new DocumentServiceError(
            "Invalid document storage reference.",
            500
        );
    }

    const storageDirectory = path.resolve(
        process.cwd(),
        "uploads",
        "documents"
    );

    const filePath = path.resolve(
        storageDirectory,
        document.storageKey
    );

    // Additional protection against path traversal.
    if (path.dirname(filePath) !== storageDirectory) {
        throw new DocumentServiceError(
            "Invalid document storage location.",
            500
        );
    }

    try {
        await access(filePath);
    } catch {
        throw new DocumentServiceError(
            "Document file is no longer available.",
            404
        );
    }

    return {
        filePath,
        fileName: document.fileName,
        mimeType: document.mimeType,
    };
};
