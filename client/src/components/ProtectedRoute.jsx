import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { Loading } from "./UI";

export default function ProtectedRoute({ children, admin = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading label="Restoring your session..." />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (admin && user.role !== "admin") return <Navigate to="/app" replace />;
  return children;
}
