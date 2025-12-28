import { Navigate } from "react-router-dom";

function getToken() {
  return localStorage.getItem("token");
}

function getUser() {
  const raw = localStorage.getItem("user");
  return raw ? JSON.parse(raw) : null;
}

export default function ProtectedRoute({ children, adminOnly = false }) {
  const token = getToken();
  const user = getUser();

  // Not logged in → go to login
  if (!token) return <Navigate to="/login" replace />;

  // Admin page protection
  if (adminOnly && user?.role !== "gymadmin") {
    return <Navigate to="/book" replace />;
  }

  return children;
}
