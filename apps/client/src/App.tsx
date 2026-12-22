import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.js";
import { ProtectedRoute } from "./components/ProtectedRoute.js";
import { STAFF_ROLES } from "./models/auth.model.js";

// Lazy-loaded Views for smaller initial bundle & faster Web Vitals
const HomeView = lazy(() => import("./views/public/HomeView.js"));
const ProductsView = lazy(() => import("./views/public/ProductsView.js"));
const AboutView = lazy(() => import("./views/public/AboutView.js"));

const LoginView = lazy(() => import("./views/auth/LoginView.js"));
const RegisterView = lazy(() => import("./views/auth/RegisterView.js"));
const VerifyEmailView = lazy(() => import("./views/auth/VerifyEmailView.js"));
const ForgotPasswordView = lazy(() => import("./views/auth/ForgotPasswordView.js"));

const CustomerDashboardView = lazy(
  () => import("./views/customer/CustomerDashboardView.js")
);
const ApplyLoanView = lazy(() => import("./views/customer/ApplyLoanView.js"));
const CustomerApplicationDetailView = lazy(
  () => import("./views/customer/CustomerApplicationDetailView.js")
);

const StaffDashboardView = lazy(
  () => import("./views/staff/StaffDashboardView.js")
);
const ManageProductsView = lazy(
  () => import("./views/staff/ManageProductsView.js")
);
const UnderwritingView = lazy(
  () => import("./views/staff/UnderwritingView.js")
);
const ManageUsersView = lazy(() => import("./views/staff/ManageUsersView.js"));
const AuditLogsView = lazy(() => import("./views/staff/AuditLogsView.js"));
const ProfileView = lazy(() => import("./views/shared/ProfileView.js"));

const PageLoader = () => (
  <div className="flex min-h-screen items-center justify-center bg-slate-50">
    <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-600" />
  </div>
);

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Public Banking Website */}
            <Route path="/" element={<HomeView />} />
            <Route path="/products" element={<ProductsView />} />
            <Route path="/about" element={<AboutView />} />

            {/* Auth */}
            <Route path="/login" element={<LoginView />} />
            <Route path="/register" element={<RegisterView />} />
            <Route path="/verify-email" element={<VerifyEmailView />} />
            <Route path="/forgot-password" element={<ForgotPasswordView />} />

            {/* Customer Portal */}
            <Route element={<ProtectedRoute allowedRoles={["CUSTOMER"]} />}>
              <Route path="/customer" element={<CustomerDashboardView />} />
              <Route path="/customer/apply" element={<ApplyLoanView />} />
              <Route
                path="/customer/applications/:applicationId"
                element={<CustomerApplicationDetailView />}
              />
            </Route>

            {/* Staff & Admin Underwriting Dashboard */}
            <Route element={<ProtectedRoute allowedRoles={STAFF_ROLES} />}>
              <Route path="/dashboard" element={<StaffDashboardView />} />
              <Route
                path="/dashboard/products"
                element={<ManageProductsView />}
              />
              <Route
                path="/dashboard/applications/:applicationId"
                element={<UnderwritingView />}
              />
              <Route path="/dashboard/users" element={<ManageUsersView />} />
              <Route
                path="/dashboard/audit-logs"
                element={<AuditLogsView />}
              />
            </Route>

            {/* Shared Authenticated Profile */}
            <Route element={<ProtectedRoute />}>
              <Route path="/profile" element={<ProfileView />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
