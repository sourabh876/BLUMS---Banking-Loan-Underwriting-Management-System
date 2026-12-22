import mongoose from "mongoose";
import type { Request } from "express";
import type { LoanProductStatus } from "@blums/shared";
import { createAuditLog } from "../audit/audit-log.service.js";
import { Types } from "mongoose";
import { LoanProduct } from "./loan-product.model.js";
import {
  createLoanProductSchema,
  type CreateLoanProductInput,
  type UpdateLoanProductInput,
} from "./loan-product.validation.js";

// Service error for communicating business errors to controllers.
export class LoanProductServiceError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
    this.name = "LoanProductServiceError";
  }
}

// Escape special regex characters in search input.
const escapeRegex = (value: string): string => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

// CREATE LOAN PRODUCT

export const createLoanProduct = async (
  input: CreateLoanProductInput,
  performedBy: string,
  request?: Request
) => {
  const session = await mongoose.startSession();

  let createdProduct: InstanceType<typeof LoanProduct> | null = null;

  try {
    await session.withTransaction(async () => {
      const normalizedCode = input.code.toUpperCase();

      const existingProduct = await LoanProduct.findOne({
        code: normalizedCode,
      }).session(session);

      if (existingProduct) {
        throw new LoanProductServiceError(
          409,
          "A loan product with this code already exists."
        );
      }

      const [product] = await LoanProduct.create(
        [
          {
            ...input,
            code: normalizedCode,
            createdBy: performedBy,
          },
        ],
        { session }
      );

      await createAuditLog({
        action: "LOAN_PRODUCT_CREATED",
        performedBy,
        targetType: "LOAN_PRODUCT",
        targetId: product._id.toString(),

        newValue: {
          name: product.name,
          code: product.code,
          category: product.category,
          minAmount: product.minAmount,
          maxAmount: product.maxAmount,
          status: product.status,
        },

        request,
        session,
      });

      createdProduct = product;
    });

    if (!createdProduct) {
      throw new Error("Loan product creation failed.");
    }

    return createdProduct;
  } finally {
    await session.endSession();
  }
};


// LIST LOAN PRODUCTS
export const listLoanProducts = async (
  page: number,
  limit: number,
  search?: string,
  category?: string,
  status?: string
) => {
  const skip = (page - 1) * limit;

  const filters: Record<string, unknown> = {};

  // Exclude archived products unless explicitly requested.
  filters.status = status ?? { $ne: "ARCHIVED" };

  if (category) {
    filters.category = category;
  }

  if (search) {
    const searchRegex = new RegExp(escapeRegex(search), "i");

    filters.$or = [
      { name: searchRegex },
      { code: searchRegex },
      { description: searchRegex },
    ];
  }

  const [products, totalRecords] = await Promise.all([
    LoanProduct.find(filters)
      .populate("createdBy", "firstName lastName email")
      .populate("updatedBy", "firstName lastName email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    LoanProduct.countDocuments(filters),
  ]);

  return {
    products,
    pagination: {
      currentPage: page,
      limit,
      totalRecords,
      totalPages: Math.ceil(totalRecords / limit),
      hasNextPage: page * limit < totalRecords,
      hasPreviousPage: page > 1,
    },
  };
};

// GET LOAN PRODUCT BY ID
export const getLoanProductById = async (productId: string) => {
  const product = await LoanProduct.findById(productId)
    .populate("createdBy", "firstName lastName email")
    .populate("updatedBy", "firstName lastName email")
    .populate("archivedBy", "firstName lastName email")
    .lean();

  if (!product) {
    throw new LoanProductServiceError(
      404,
      "Loan product not found."
    );
  }

  return product;
};

// UPDATE LOAN PRODUCT

export const updateLoanProduct = async (
  productId: string,
  input: UpdateLoanProductInput,
  performedBy: string,
  request?: Request
) => {
  const session = await mongoose.startSession();

  let updatedProduct: InstanceType<typeof LoanProduct> | null = null;

  try {
    await session.withTransaction(async () => {
      const product = await LoanProduct.findById(productId).session(
        session
      );

      if (!product) {
        throw new LoanProductServiceError(
          404,
          "Loan product not found."
        );
      }

      if (product.status === "ARCHIVED") {
        throw new LoanProductServiceError(
          400,
          "Archived loan products cannot be updated."
        );
      }

      // Capture the product values before making changes.
      const previousValue = {
        name: product.name,
        code: product.code,
        category: product.category,
        description: product.description,
        minAmount: product.minAmount,
        maxAmount: product.maxAmount,
        minTenureMonths: product.minTenureMonths,
        maxTenureMonths: product.maxTenureMonths,
        interestType: product.interestType,
        minInterestRate: product.minInterestRate,
        maxInterestRate: product.maxInterestRate,
        processingFeeType: product.processingFeeType,
        processingFeeValue: product.processingFeeValue,
      };

      const normalizedCode = input.code
        ? input.code.toUpperCase()
        : product.code;

      // Check whether another product already uses this code.
      const existingProduct = await LoanProduct.findOne({
        code: normalizedCode,
        _id: { $ne: product._id },
      }).session(session);

      if (existingProduct) {
        throw new LoanProductServiceError(
          409,
          "A loan product with this code already exists."
        );
      }

      // Merge existing values with the requested changes.
      const mergedData = {
        ...previousValue,
        ...input,
        code: normalizedCode,
      };

      // Validate the complete product configuration.
      const validation = createLoanProductSchema.safeParse(
        mergedData
      );

      if (!validation.success) {
        throw new LoanProductServiceError(
          400,
          validation.error.issues
            .map((issue) => issue.message)
            .join(", ")
        );
      }

      Object.assign(product, validation.data);
      product.updatedBy = new mongoose.Types.ObjectId(
        performedBy
      );

      await product.save({ session });

      const newValue = {
        name: product.name,
        code: product.code,
        category: product.category,
        description: product.description,
        minAmount: product.minAmount,
        maxAmount: product.maxAmount,
        minTenureMonths: product.minTenureMonths,
        maxTenureMonths: product.maxTenureMonths,
        interestType: product.interestType,
        minInterestRate: product.minInterestRate,
        maxInterestRate: product.maxInterestRate,
        processingFeeType: product.processingFeeType,
        processingFeeValue: product.processingFeeValue,
      };

      await createAuditLog({
        action: "LOAN_PRODUCT_UPDATED",
        performedBy,
        targetType: "LOAN_PRODUCT",
        targetId: product._id.toString(),
        previousValue,
        newValue,
        request,
        session,
      });

      updatedProduct = product;
    });

    if (!updatedProduct) {
      throw new Error("Loan product update failed.");
    }

    return updatedProduct;
  } finally {
    await session.endSession();
  }
};


// ACTIVATE / DEACTIVATE LOAN PRODUCT

export const updateLoanProductStatus = async (
  productId: string,
  status: LoanProductStatus,
  performedBy: string,
  request?: Request
) => {
  const session = await mongoose.startSession();

  let updatedProduct: InstanceType<typeof LoanProduct> | null = null;

  try {
    await session.withTransaction(async () => {
      const product = await LoanProduct.findById(productId).session(
        session
      );

      if (!product) {
        throw new LoanProductServiceError(
          404,
          "Loan product not found."
        );
      }

      if (product.status === "ARCHIVED") {
        throw new LoanProductServiceError(
          400,
          "Archived loan products cannot be modified."
        );
      }

      if (status === "ARCHIVED") {
        throw new LoanProductServiceError(
          400,
          "Use the archive endpoint to archive a loan product."
        );
      }

      if (product.status === status) {
        throw new LoanProductServiceError(
          400,
          `Loan product is already ${status}.`
        );
      }

      const previousStatus = product.status;

      product.status = status;
      product.updatedBy = new mongoose.Types.ObjectId(
        performedBy
      );

      await product.save({ session });

      await createAuditLog({
        action: "LOAN_PRODUCT_STATUS_UPDATED",
        performedBy,
        targetType: "LOAN_PRODUCT",
        targetId: product._id.toString(),

        previousValue: {
          status: previousStatus,
        },

        newValue: {
          status: product.status,
        },

        request,
        session,
      });

      updatedProduct = product;
    });

    if (!updatedProduct) {
      throw new Error("Loan product status update failed.");
    }

    return updatedProduct;
  } finally {
    await session.endSession();
  }
};


// ARCHIVE LOAN PRODUCT

export const archiveLoanProduct = async (
  productId: string,
  performedBy: string,
  reason:string,
  request?: Request
) => {
  const session = await mongoose.startSession();

  let archivedProduct: InstanceType<typeof LoanProduct> | null = null;

  try {
    await session.withTransaction(async () => {
      const product = await LoanProduct.findById(productId).session(
        session
      );

      if (!product) {
        throw new LoanProductServiceError(
          404,
          "Loan product not found."
        );
      }

      if (product.status === "ARCHIVED") {
        throw new LoanProductServiceError(
          400,
          "Loan product is already archived."
        );
      }

      const previousValue = {
        status: product.status,
        archivedAt: product.archivedAt,
        archivedBy: product.archivedBy,
      };

      const archivedAt = new Date();

      product.status = "ARCHIVED";
      product.archivedAt = archivedAt;
      product.archivedBy = new mongoose.Types.ObjectId(
        performedBy
      );
      product.updatedBy = new mongoose.Types.ObjectId(
        performedBy
      );

      await product.save({ session });

      await createAuditLog({
        action: "LOAN_PRODUCT_ARCHIVED",
        performedBy,
        targetType: "LOAN_PRODUCT",
        targetId: product._id.toString(),

        previousValue,

        newValue: {
          status: product.status,
          archivedAt: product.archivedAt,
          archivedBy: product.archivedBy.toString(),
        },

        reason,
        request,
        session,
      });

      archivedProduct = product;
    });

    if (!archivedProduct) {
      throw new Error("Loan product archiving failed.");
    }

    return archivedProduct;
  } finally {
    await session.endSession();
  }
};

