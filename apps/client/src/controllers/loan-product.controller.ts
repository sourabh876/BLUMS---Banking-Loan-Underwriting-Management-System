import { apiRequest } from "./api.client.js";
import type {
  CreateLoanProductPayload,
  LoanProduct,
  LoanProductStatus,
} from "../models/loan-product.model.js";

export const loanProductController = {
  list: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    status?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.search) query.set("search", params.search);
    if (params?.category) query.set("category", params.category);
    if (params?.status) query.set("status", params.status);

    const suffix = query.toString() ? `?${query.toString()}` : "";
    const res = await apiRequest<{
      products: LoanProduct[];
      pagination: {
        currentPage: number;
        totalPages: number;
        totalRecords: number;
      };
    }>(`/loan-products${suffix}`);
    return res.data;
  },

  getById: async (productId: string): Promise<LoanProduct> => {
    const res = await apiRequest<LoanProduct>(`/loan-products/${productId}`);
    return res.data;
  },

  create: async (payload: CreateLoanProductPayload): Promise<LoanProduct> => {
    const res = await apiRequest<LoanProduct>("/admin/loan-products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  update: async (
    productId: string,
    payload: Partial<CreateLoanProductPayload>
  ): Promise<LoanProduct> => {
    const res = await apiRequest<LoanProduct>(
      `/admin/loan-products/${productId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  updateStatus: async (
    productId: string,
    status: Exclude<LoanProductStatus, "ARCHIVED">
  ): Promise<LoanProduct> => {
    const res = await apiRequest<LoanProduct>(
      `/admin/loan-products/${productId}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }
    );
    return res.data;
  },

  archive: async (productId: string): Promise<LoanProduct> => {
    const res = await apiRequest<LoanProduct>(
      `/admin/loan-products/${productId}/archive`,
      { method: "PATCH" }
    );
    return res.data;
  },
};
