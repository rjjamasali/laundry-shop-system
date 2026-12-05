import { Link, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { isStaffUser, useAuth } from "./auth/AuthContext";
import { Loading } from "./components/ui/Feedback";
import ConsoleLayout from "./components/layout/ConsoleLayout";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import TrackPage from "./pages/TrackPage";
import AccountPage from "./pages/AccountPage";
import DashboardPage from "./pages/DashboardPage";
import OrdersPage from "./pages/OrdersPage";
import OrderDetailPage from "./pages/OrderDetailPage";
import CustomersPage from "./pages/CustomersPage";
import CustomerDetailPage from "./pages/CustomerDetailPage";
import ServicesPage from "./pages/ServicesPage";
import PaymentsPage from "./pages/PaymentsPage";
import NotificationsPage from "./pages/NotificationsPage";
import ReportsPage from "./pages/ReportsPage";

function RequireAuth() {
  const { user, booting } = useAuth();
  if (booting) return <Loading label="Starting up..." />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function StaffOnly() {
  const { user, booting } = useAuth();
  if (booting) return <Loading label="Starting up..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (!isStaffUser(user)) return <Navigate to="/account" replace />;
  return <Outlet />;
}

function NotFound() {
  return (
    <div className="public-page">
      <div className="public-body">
        <div className="card" style={{ maxWidth: 430, padding: 42, textAlign: "center" }}>
          <div className="page-title">Page not found</div>
          <p style={{ color: "var(--text-2)", margin: "8px 0 20px", fontSize: 13.5 }}>
            The page you are looking for does not exist.
          </p>
          <Link className="btn btn-primary" to="/">
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/track" element={<TrackPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<StaffOnly />}>
          <Route element={<ConsoleLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="orders/:id" element={<OrderDetailPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="customers/:id" element={<CustomerDetailPage />} />
            <Route path="services" element={<ServicesPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="reports" element={<ReportsPage />} />
          </Route>
        </Route>
        <Route path="/account" element={<AccountPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
