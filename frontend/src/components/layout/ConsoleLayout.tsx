import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { Icon, type IconName } from "../Icon";
import { Modal } from "../ui/Modal";
import { initials } from "../../utils/format";

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { to: "/orders", label: "Laundry", icon: "orders" },
  { to: "/customers", label: "Customers", icon: "customers" },
  { to: "/services", label: "Services", icon: "services" },
  { to: "/payments", label: "Payments", icon: "payments" },
  { to: "/notifications", label: "Notifications", icon: "notifications" },
  { to: "/reports", label: "Reports", icon: "reports" },
];

function pageTitle(pathname: string): string {
  if (pathname.startsWith("/orders/")) return "Laundry Details";
  if (pathname.startsWith("/orders")) return "Laundry";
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
  const [qrOpen, setQrOpen] = useState(false);
  const trackUrl = `${(import.meta.env.VITE_PUBLIC_URL || window.location.origin).replace(/\/$/, "")}/track`;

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
            <button className="btn btn-outline btn-sm" onClick={() => setQrOpen(true)}>
              <Icon name="qr" size={15} />
              Shop QR
            </button>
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

      <Modal open={qrOpen} title="Shop QR Code" onClose={() => setQrOpen(false)}>
        <div className="qr-panel">
          <div className="qr-frame">
            <QRCodeSVG value={trackUrl} size={232} level="M" bgColor="#ffffff" fgColor="#111827" />
          </div>
          <p className="qr-caption">
            Customers can scan this at the counter to open the tracking page and install the app
            on their phone.
          </p>
          <code className="qr-url">{trackUrl}</code>
        </div>
      </Modal>
    </div>
  );
}

