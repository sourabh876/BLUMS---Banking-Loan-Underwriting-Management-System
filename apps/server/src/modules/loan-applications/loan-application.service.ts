
import mongoose from "mongoose";
import type { Request } from "express";
import type { LoanApplicationStatus } from "@blums/shared";

import { User } from "../users/user.model.js";
import type {
    AssignLoanApplicationInput,
    ReviewLoanApplicationInput,
} from "./loan-application.validation.js";

import { LoanApplication } from "./loan-application.model.js";
import { ApplicationCounter } from "./application-counter.model.js";
import { LoanProduct } from "../loan-products/loan-product.model.js";
import { createAuditLog } from "../audit/audit-log.service.js";

import type {
    CreateLoanApplicationInput,
    UpdateLoanApplicationInput,
} from "./loan-application.validation.js";

export class LoanApplicationServiceError extends Error {
    constructor(
        message: string,
        public statusCode: number
    ) {
        super(message);
        this.name = "LoanApplicationServiceError";
    }
}

const getProductSnapshot = (product: any) => ({
    name: product.name,
    code: product.code,
    category: product.category,
    minAmount: product.minAmount,
    maxAmount: product.maxAmount,
    minTenureMonths: product.minTenureMonths,
    maxTenureMonths: product.maxTenureMonths,
    interestType: product.interestType,
    minInterestRate: product.minInterestRate,
    maxInterestRate: product.maxInterestRate,
    processingFeeType: product.processingFeeType,
    processingFeeValue: product.processingFeeValue,
});

const validateProductLimits = (
    product: any,
    amount: number,
    tenure: number
) => {
    if (amount < product.minAmount || amount > product.maxAmount) {
        throw new LoanApplicationServiceError(
            "Requested amount is outside the loan product limits.",
            400
        );
    }

    if (
        tenure < product.minTenureMonths ||
        tenure > product.maxTenureMonths
    ) {
        throw new LoanApplicationServiceError(
            "Requested tenure is outside the loan product limits.",
            400
        );
    }
};

const getActiveProduct = async (
    productId: string,
    session: mongoose.ClientSession
) => {
    const product = await LoanProduct.findOne({
        _id: productId,
        status: "ACTIVE",
    }).session(session);

    if (!product) {
        throw new LoanApplicationServiceError(
            "Active loan product not found.",
            404
        );
    }

    return product;
};

const generateApplicationNumber = async (
    session: mongoose.ClientSession
): Promise<string> => {
    const year = new Date().getFullYear();

    const counter = await ApplicationCounter.findOneAndUpdate(
        { _id: String(year) },
        { $inc: { sequence: 1 } },
        {
            upsert: true,
            returnDocument: "after",
            session,
            setDefaultsOnInsert: true,
        }
    );

    if (!counter) {
        throw new Error("Unable to generate application number.");
    }

    return `BLUMS-${year}-${String(counter.sequence).padStart(6, "0")}`;
};

// CREATE DRAFT APPLICATION
export const createLoanApplication = async (
    input: CreateLoanApplicationInput,
    applicantId: string,
    request?: Request
) => {
    const session = await mongoose.startSession();

    try {
        let createdApplication: any;

        await session.withTransaction(async () => {
            const product = await getActiveProduct(
                input.loanProductId,
                session
            );

            validateProductLimits(
                product,
                input.requestedAmount,
                input.loanTenureMonths
            );

            const applicationNumber =
                await generateApplicationNumber(session);

            const [application] = await LoanApplication.create(
                [
                    {
                        applicationNumber,
                        applicantId,
                        loanProductId: product._id,
                        productSnapshot: getProductSnapshot(product),
                        requestedAmount: input.requestedAmount,
                        loanTenureMonths: input.loanTenureMonths,
                        purpose: input.purpose,
                        status: "DRAFT",
                    },
                ],
                { session }
            );

            await createAuditLog({
                action: "LOAN_APPLICATION_CREATED",
                performedBy: applicantId,
                targetType: "LOAN_APPLICATION",
                targetId: application._id.toString(),
                newValue: {
                    applicationNumber,
                    status: "DRAFT",
                    requestedAmount: input.requestedAmount,
                    loanTenureMonths: input.loanTenureMonths,
                    loanProductId: product._id.toString(),
                },
                request,
                session,
            });

            createdApplication = application;
        });

        return createdApplication;
    } finally {
        await session.endSession();
    }
};

// LIST APPLICATIONS
export const listLoanApplications = async (
    filters: Record<string, unknown>,
    page: number,
    limit: number
) => {
    const skip = (page - 1) * limit;

    const [applications, total] = await Promise.all([
        LoanApplication.find(filters)
            .populate("applicantId", "firstName lastName email")
            .populate("loanProductId", "name code category")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),

        LoanApplication.countDocuments(filters),
    ]);

    return {
        applications,
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        },
    };
};

// GET APPLICATION BY ID

export const getLoanApplicationById = async (
    applicationId: string,
    applicantId?: string
) => {
    const filters: Record<string, unknown> = {
        _id: applicationId,
    };

    if (applicantId) {
        filters.applicantId = applicantId;
    }

    const application = await LoanApplication.findOne(filters)
        .populate("applicantId", "firstName lastName email")
        .populate("loanProductId", "name code category")
        .populate("reviewedBy", "firstName lastName email")
        .lean();

    if (!application) {
        throw new LoanApplicationServiceError(
            "Loan application not found.",
            404
        );
    }

    return application;
};


// UPDATE DRAFT APPLICATION
export const updateLoanApplication = async (
    applicationId: string,
    applicantId: string,
    input: UpdateLoanApplicationInput,
    request?: Request
) => {
    const session = await mongoose.startSession();

    try {
        let updatedApplication: any;

        await session.withTransaction(async () => {
            const application = await LoanApplication.findOne({
                _id: applicationId,
                applicantId,
            }).session(session);

            if (!application) {
                throw new LoanApplicationServiceError(
                    "Loan application not found.",
                    404
                );
            }

            if (
                !["DRAFT", "MORE_INFO_REQUIRED"].includes(application.status)
            ) {
                throw new LoanApplicationServiceError(
                    "Only draft applications or applications requiring more information can be updated.",
                    409
                );
            }

            const productId =
                input.loanProductId ?? application.loanProductId.toString();

            const product = await getActiveProduct(productId, session);

            const amount =
                input.requestedAmount ?? application.requestedAmount;

            const tenure =
                input.loanTenureMonths ?? application.loanTenureMonths;

            validateProductLimits(product, amount, tenure);

            const previousValue = {
                loanProductId: application.loanProductId.toString(),
                requestedAmount: application.requestedAmount,
                loanTenureMonths: application.loanTenureMonths,
                purpose: application.purpose,
                status: application.status,
            };

            application.loanProductId = product._id;
            application.productSnapshot = getProductSnapshot(product);
            application.requestedAmount = amount;
            application.loanTenureMonths = tenure;

            if (input.purpose !== undefined) {
                application.purpose = input.purpose;
            }

            if (application.status === "MORE_INFO_REQUIRED") {
                application.status = "SUBMITTED";
            }

            await application.save({ session });

            await createAuditLog({
                action: "LOAN_APPLICATION_UPDATED",
                performedBy: applicantId,
                targetType: "LOAN_APPLICATION",
                targetId: application._id.toString(),
                previousValue,
                newValue: {
                    loanProductId: product._id.toString(),
                    requestedAmount: amount,
                    loanTenureMonths: tenure,
                    purpose: application.purpose,
                    status: application.status,
                },
                request,
                session,
            });

            updatedApplication = application;
        });

        return updatedApplication;
    } finally {
        await session.endSession();
    }
};

// SUBMIT DRAFT APPLICATION
export const submitLoanApplication = async (
    applicationId: string,
    applicantId: string,
    request?: Request
) => {
    const session = await mongoose.startSession();

    try {
        let submittedApplication: any;

        await session.withTransaction(async () => {
            const application = await LoanApplication.findOne({
                _id: applicationId,
                applicantId,
            }).session(session);

            if (!application) {
                throw new LoanApplicationServiceError(
                    "Loan application not found.",
                    404
                );
            }

            if (application.status !== "DRAFT") {
                throw new LoanApplicationServiceError(
                    "Only draft applications can be submitted.",
                    409
                );
            }

            const product = await getActiveProduct(
                application.loanProductId.toString(),
                session
            );

            validateProductLimits(
                product,
                application.requestedAmount,
                application.loanTenureMonths
            );

            const previousValue = {
                status: application.status,
            };

            application.productSnapshot = getProductSnapshot(product);
            application.status = "SUBMITTED";
            application.submittedAt = new Date();

            await application.save({ session });

            await createAuditLog({
                action: "LOAN_APPLICATION_SUBMITTED",
                performedBy: applicantId,
                targetType: "LOAN_APPLICATION",
                targetId: application._id.toString(),
                previousValue,
                newValue: {
                    status: "SUBMITTED",
                    submittedAt: application.submittedAt,
                },
                request,
                session,
            });

            submittedApplication = application;
        });

        return submittedApplication;
    } finally {
        await session.endSession();
    }
};



// ASSIGN APPLICATION TO LOAN OFFICER
export const assignLoanApplication = async (
    applicationId: string,
    assignedTo: string,
    performedBy: string,
    request?: Request
) => {
    const session = await mongoose.startSession();

    try {
        let assignedApplication: any;

        await session.withTransaction(async () => {
            const application = await LoanApplication.findById(
                applicationId
            ).session(session);

            if (!application) {
                throw new LoanApplicationServiceError(
                    "Loan application not found.",
                    404
                );
            }

            if (
                !["SUBMITTED", "MORE_INFO_REQUIRED"].includes(
                    application.status
                )
            ) {
                throw new LoanApplicationServiceError(
                    "Only submitted or information-pending applications can be assigned.",
                    409
                );
            }

            const loanOfficer = await User.findOne({
                _id: assignedTo,
                role: "LOAN_OFFICER",
                status: "ACTIVE",
                isEmailVerified: true,
            }).session(session);

            if (!loanOfficer) {
                throw new LoanApplicationServiceError(
                    "An active, verified Loan Officer was not found.",
                    404
                );
            }

            const previousValue = {
                assignedTo: application.assignedTo?.toString() ?? null,
            };

            application.assignedTo = loanOfficer._id;
            application.assignedAt = new Date();

            await application.save({ session });

            await createAuditLog({
                action: "LOAN_APPLICATION_ASSIGNED",
                performedBy,
                targetType: "LOAN_APPLICATION",
                targetId: application._id.toString(),
                previousValue,
                newValue: {
                    assignedTo: loanOfficer._id.toString(),
                    assignedAt: application.assignedAt,
                },
                request,
                session,
            });

            assignedApplication = application;
        });

        return assignedApplication;
    } finally {
        await session.endSession();
    }
};

// INITIAL APPLICATION REVIEW
export const reviewLoanApplication = async (
    applicationId: string,
    reviewerId: string,
    input: ReviewLoanApplicationInput,
    request?: Request
) => {
    const session = await mongoose.startSession();

    try {
        let reviewedApplication: any;

        await session.withTransaction(async () => {
            const application = await LoanApplication.findOne({
                _id: applicationId,
                assignedTo: reviewerId,
            }).session(session);

            if (!application) {
                throw new LoanApplicationServiceError(
                    "Application not found or not assigned to you.",
                    404
                );
            }

            if (
                !["SUBMITTED", "UNDER_REVIEW", "MORE_INFO_REQUIRED"].includes(
                    application.status
                )
            ) {
                throw new LoanApplicationServiceError(
                    "This application cannot undergo initial review in its current status.",
                    409
                );
            }

            const previousValue = {
                status: application.status,
                reviewRemarks: application.reviewRemarks,
                reviewedBy: application.reviewedBy?.toString() ?? null,
            };

            application.status = input.status;
            application.reviewedBy = new mongoose.Types.ObjectId(
                reviewerId
            );
            application.reviewedAt = new Date();
            application.reviewRemarks = input.remarks;

            await application.save({ session });

            await createAuditLog({
                action:
                    input.status === "MORE_INFO_REQUIRED"
                        ? "LOAN_APPLICATION_MORE_INFO_REQUESTED"
                        : "LOAN_APPLICATION_REVIEWED",
                performedBy: reviewerId,
                targetType: "LOAN_APPLICATION",
                targetId: application._id.toString(),
                previousValue,
                newValue: {
                    status: application.status,
                    reviewRemarks: application.reviewRemarks,
                    reviewedBy: reviewerId,
                    reviewedAt: application.reviewedAt,
                },
                reason: input.remarks,
                request,
                session,
            });

            reviewedApplication = application;
        });

        return reviewedApplication;
    } finally {
        await session.endSession();
    }
};
