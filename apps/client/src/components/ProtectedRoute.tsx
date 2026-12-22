import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext.js";
import { isStaffRole, type UserRole } from "../models/auth.model.js";

export const ProtectedRoute = ({
  allowedRoles,
}: {
  allowedRoles?: UserRole[];
}) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-600" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <Navigate to={isStaffRole(user.role) ? "/dashboard" : "/customer"} replace />
    );
  }

  return <Outlet />;
};
