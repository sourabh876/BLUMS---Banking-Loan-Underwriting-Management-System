
import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import {
    createLoanProductSchema,
    updateLoanProductSchema,
    loanProductParamsSchema,
    listLoanProductsSchema,
    updateLoanProductStatusSchema,
    archiveLoanProductSchema,
} from "./loan-product.validation.js";

import {
    createLoanProduct,
    listLoanProducts,
    getLoanProductById,
    updateLoanProduct,
    updateLoanProductStatus,
    archiveLoanProduct,
    LoanProductServiceError,
} from "./loan-product.service.js";


const handleLoanProductServiceError = (
    error: unknown,
    res: Response
): boolean => {
    if (!(error instanceof LoanProductServiceError)) {
        return false;
    }

    res.status(error.statusCode).json({
        success: false,
        message: error.message,
    });

    return true;
};


// CREATE LOAN PRODUCT
// POST /api/v1/admin/loan-products
export const createLoanProductHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const validation = createLoanProductSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid loan product details.",
                errors: validation.error.flatten(),
            });
            return;
        }

        const product = await createLoanProduct(
            validation.data,
            req.authUser.id,
            req
        );

        res.status(201).json({
            success: true,
            message: "Loan product created successfully.",
            data: product,
        });
    } catch (error) {
        if (
            error instanceof mongoose.mongo.MongoServerError &&
            error.code === 11000
        ) {
            res.status(409).json({
                success: false,
                message: "A loan product with this code already exists.",
            });
            return;
        }

        if (handleLoanProductServiceError(error, res)) {
            return;
        }

        next(error);
    }
};

// LIST LOAN PRODUCTS
// GET /api/v1/loan-products
export const listLoanProductsHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const validation = listLoanProductsSchema.safeParse(req.query);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid loan product filters.",
                errors: validation.error.flatten(),
            });
            return;
        }

        const {
            page,
            limit,
            search,
            category,
        } = validation.data;

        const status =
            req.authUser.role === "CUSTOMER"
                ? "ACTIVE"
                : validation.data.status;

        const result = await listLoanProducts(
            page,
            limit,
            search,
            category,
            status
        );

        res.status(200).json({
            success: true,
            message: "Loan products retrieved successfully.",
            data: result,
        });
    } catch (error) {
    if (handleLoanProductServiceError(error, res)) {
        return;
    }

    next(error);
}
};

// GET LOAN PRODUCT BY ID
// GET /api/v1/loan-products/:productId
export const getLoanProductByIdHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const validation = loanProductParamsSchema.safeParse(req.params);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid loan product ID.",
                errors: validation.error.flatten(),
            });
            return;
        }

        const product = await getLoanProductById(
            validation.data.productId
        );


        if (
            req.authUser.role === "CUSTOMER" &&
            product.status !== "ACTIVE"
        ) {
            res.status(404).json({
                success: false,
                message: "Loan product not found.",
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Loan product retrieved successfully.",
            data: product,
        });
    } catch (error) {
    if (handleLoanProductServiceError(error, res)) {
        return;
    }

    next(error);
}
};

// UPDATE LOAN PRODUCT
// PATCH /api/v1/admin/loan-products/:productId
export const updateLoanProductHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const paramsValidation = loanProductParamsSchema.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid loan product ID.",
                errors: paramsValidation.error.flatten(),
            });
            return;
        }

        const bodyValidation = updateLoanProductSchema.safeParse(
            req.body
        );

        if (!bodyValidation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid loan product details.",
                errors: bodyValidation.error.flatten(),
            });
            return;
        }

        const product = await updateLoanProduct(
            paramsValidation.data.productId,
            bodyValidation.data,
            req.authUser.id,
            req
        );

        res.status(200).json({
            success: true,
            message: "Loan product updated successfully.",
            data: product,
        });
    } catch (error) {
        if (
            error instanceof mongoose.mongo.MongoServerError &&
            error.code === 11000
        ) {
            res.status(409).json({
                success: false,
                message: "A loan product with this code already exists.",
            });
            return;
        }

        if (handleLoanProductServiceError(error, res)) {
            return;
        }

        next(error);
    }
};

// UPDATE LOAN PRODUCT STATUS
// PATCH /api/v1/admin/loan-products/:productId/status
export const updateLoanProductStatusHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const paramsValidation = loanProductParamsSchema.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid loan product ID.",
                errors: paramsValidation.error.flatten(),
            });
            return;
        }

        const bodyValidation = updateLoanProductStatusSchema.safeParse(
            req.body
        );

        if (!bodyValidation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid loan product status.",
                errors: bodyValidation.error.flatten(),
            });
            return;
        }

        const product = await updateLoanProductStatus(
            paramsValidation.data.productId,
            bodyValidation.data.status,
            req.authUser.id,
            req
        );

        res.status(200).json({
            success: true,
            message: "Loan product status updated successfully.",
            data: product,
        });
    } catch (error) {
    if (handleLoanProductServiceError(error, res)) {
        return;
    }

    next(error);
}
};

// ARCHIVE LOAN PRODUCT
// PATCH /api/v1/admin/loan-products/:productId/archive
export const archiveLoanProductHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {

        const archiveValidation = archiveLoanProductSchema.safeParse(
            req.body
        );

        if (!archiveValidation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid archive reason.",
                errors: archiveValidation.error.flatten(),
            });
            return;
        }

        const loanValidation = loanProductParamsSchema.safeParse(req.params);

        if (!loanValidation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid loan product ID.",
                errors: loanValidation.error.flatten(),
            });
            return;
        }

        const product = await archiveLoanProduct(
            loanValidation.data.productId,
            req.authUser.id,
            archiveValidation.data.reason,
            req
        );

        res.status(200).json({
            success: true,
            message: "Loan product archived successfully.",
            data: product,
        });
    } catch (error) {
    if (handleLoanProductServiceError(error, res)) {
        return;
    }

    next(error);
}
};
