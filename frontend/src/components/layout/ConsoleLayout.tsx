import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { Icon, type IconName } from "../Icon";
import { initials } from "../../utils/format";

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { to: "/orders", label: "Orders", icon: "orders" },
  { to: "/customers", label: "Customers", icon: "customers" },
  { to: "/services", label: "Services", icon: "services" },
  { to: "/payments", label: "Payments", icon: "payments" },
  { to: "/notifications", label: "Notifications", icon: "notifications" },
  { to: "/reports", label: "Reports", icon: "reports" },
];

function pageTitle(pathname: string): string {
  if (pathname.startsWith("/orders/")) return "Order Details";
  if (pathname.startsWith("/orders")) return "Orders";
  if (pathname.startsWith("/customers/")) return "Customer Details";
  if (pathname.startsWith("/customers")) return "Customers";
  if (pathname.startsWith("/services")) return "Services";
  if (pathname.startsWith("/payments")) return "Payments";
  if (pathname.startsWith("/notifications")) return "Notifications";
  if (pathname.startsWith("/reports")) return "Reports";
  if (pathname.startsWith("/account")) return "My Account";
  return "Dashboard";
}

export default function ConsoleLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [unread, setUnread] = useState<number | null>(null);

  const loadUnread = useCallback(async () => {
    try {
      const response = await api<{ unread_count: number }>("/notifications/unread-count/");
      setUnread(response.unread_count);
    } catch {
      setUnread(null);
    }
  }, []);

  useEffect(() => {
    loadUnread();
  }, [loadUnread, location.pathname]);

  useEffect(() => {
    const timer = setInterval(loadUnread, 60000);
    return () => clearInterval(timer);
  }, [loadUnread]);

  async function onLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  const title = pageTitle(location.pathname);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Icon name="wash" size={20} />
          </div>
          <div>
            <div className="brand-name">Laundry Shop</div>
            <div className="brand-sub">Management Console</div>
          </div>
        </div>
        <nav className="sidebar-nav">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
            >
              <Icon name={item.icon} size={19} />
              <span className="nav-text">{item.label}</span>
              {item.to === "/notifications" && unread !== null && unread > 0 ? (
                <span className="nav-badge">{unread > 99 ? "99+" : unread}</span>
              ) : null}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">{title}</div>
          <div className="topbar-actions">
            <a
              className="btn btn-ghost btn-sm"
              href="/track"
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="pin" size={15} />
              Public tracking page
            </a>
            <a className="user-chip" href="/account">
              <span className="avatar">{initials(user?.full_name || user?.username || "?")}</span>
              <span>
                <span className="user-name">{user?.full_name || user?.username}</span>
                <br />
                <span className="user-role">{user?.role}</span>
              </span>
            </a>
            <button className="icon-btn" onClick={onLogout} title="Sign out" aria-label="Sign out">
              <Icon name="logout" size={19} />
            </button>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
