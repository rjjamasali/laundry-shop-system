import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Notification, Paginated } from "../api/types";
import { useApiQuery, toErrorMessage } from "../hooks/useApiQuery";
import { Icon } from "../components/Icon";
import { Button } from "../components/ui/Button";
import { Alert, EmptyState, Loading } from "../components/ui/Feedback";
import { Select } from "../components/ui/Field";
import { Pagination } from "../components/ui/Pagination";
import { fmtDateTime } from "../utils/format";

const PAGE_SIZE = 20;

const TYPE_OPTIONS = [
  { value: "ready_for_pickup", label: "Ready for pickup" },
  { value: "order_created", label: "Order created" },
  { value: "payment_received", label: "Payment received" },
  { value: "general", label: "General" },
];

export default function NotificationsPage() {
  const [readFilter, setReadFilter] = useState<"all" | "unread" | "read">("all");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const isReadParam =
    readFilter === "unread" ? "false" : readFilter === "read" ? "true" : "";

  useEffect(() => {
    setPage(1);
  }, [readFilter, type]);

  const { data, loading, error, reload } = useApiQuery(
    () =>
      api<Paginated<Notification>>("/notifications/", {
        query: { is_read: isReadParam, type, page },
      }),
    [isReadParam, type, page]
  );

  async function markRead(notification: Notification) {
    setBusyId(notification.id);
    setActionError(null);
    try {
      await api(`/notifications/${notification.id}/read/`, { method: "POST" });
      reload();
    } catch (err) {
      setActionError(toErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    setMarkingAll(true);
    setActionError(null);
    try {
      await api("/notifications/read-all/", { method: "POST" });
      reload();
    } catch (err) {
      setActionError(toErrorMessage(err));
    } finally {
      setMarkingAll(false);
    }
  }

  const unreadCount = data ? data.results.filter((n) => !n.is_read).length : 0;

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="page-title">Notifications</div>
          <div className="page-sub">
            Shop-wide notifications, e.g. orders that became ready for pickup.
          </div>
        </div>
        <Button variant="outline" onClick={markAllRead} loading={markingAll}>
          <Icon name="check" size={15} />
          Mark all as read
        </Button>
      </div>

      <div className="toolbar">
        <div className="tabs" style={{ marginBottom: 0, borderBottom: "none" }}>
          {(["all", "unread", "read"] as const).map((option) => (
            <button
              key={option}
              className={`tab${readFilter === option ? " active" : ""}`}
              onClick={() => setReadFilter(option)}
            >
              {option === "all" ? "All" : option === "unread" ? "Unread" : "Read"}
              {option === "unread" && data && unreadCount > 0 ? ` (${unreadCount})` : ""}
            </button>
          ))}
        </div>
        <div className="toolbar-spacer" />
        <Select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>
          {TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </div>

      {actionError ? <Alert variant="error">{actionError}</Alert> : null}

      {loading ? (
        <div className="card">
          <Loading />
        </div>
      ) : error ? (
        <div className="card" style={{ padding: 16 }}>
          <Alert variant="error">{error}</Alert>
        </div>
      ) : !data || data.results.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="notifications"
            title="No notifications"
            sub="Notifications appear when an order is marked ready for pickup."
          />
        </div>
      ) : (
        <div className="stack" style={{ gap: 0 }}>
          <div className="notif-list">
            {data.results.map((notification) => (
              <div
                key={notification.id}
                className={`notif-item${notification.is_read ? "" : " unread"}`}
              >
                <div className="notif-icon">
                  <Icon name={notification.type === "ready_for_pickup" ? "wash" : "info"} size={18} />
                </div>
                <div className="notif-content">
                  <div className="notif-title">{notification.title}</div>
                  <div className="notif-message">{notification.message}</div>
                  <div className="notif-meta">
                    <span>{notification.type_display}</span>
                    {notification.order ? (
                      <span>
                        · Order{" "}
                        <Link to={`/orders/${notification.order}`}>
                          {notification.order_number}
                        </Link>
                      </span>
                    ) : null}
                    {notification.customer_name ? (
                      <span>· {notification.customer_name}</span>
                    ) : null}
                    <span>· {fmtDateTime(notification.created_at)}</span>
                  </div>
                </div>
                {!notification.is_read ? (
                  <div className="notif-actions">
                    <Button
                      variant="outline"
                      size="sm"
                      loading={busyId === notification.id}
                      onClick={() => markRead(notification)}
                    >
                      Mark read
                    </Button>
                  </div>
                ) : (
                  <div className="notif-actions">
                    <span className="badge badge-gray">Read</span>
                  </div>
                )}
              </div>
            ))}
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} count={data.count} onPage={setPage} />
        </div>
      )}
    </div>
  );
}
