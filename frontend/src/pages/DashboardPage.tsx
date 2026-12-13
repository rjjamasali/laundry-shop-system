import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { DashboardSummary, RevenueResponse } from "../api/types";
import { useApiQuery } from "../hooks/useApiQuery";
import { StatusBadge } from "../components/ui/Badge";
import { Loading, Alert, EmptyState } from "../components/ui/Feedback";
import { fmtDate, money } from "../utils/format";

const ORDER_STATUSES = ["Received", "Processing", "Ready", "Claimed"] as const;

function chartLabel(periodType: string, iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  if (periodType === "monthly") {
    return date.toLocaleDateString("en-PH", { month: "short", year: "2-digit" });
  }
  if (periodType === "weekly") {
    return date.toLocaleDateString("en-PH", { month: "short", day: "numeric" });
  }
  return date.toLocaleDateString("en-PH", { month: "short", day: "numeric" });
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { data: summary, loading, error } = useApiQuery(
    () => api<DashboardSummary>("/dashboard/summary/"),
    []
  );
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const { data: revenue, loading: revenueLoading } = useApiQuery(
    () => api<RevenueResponse>("/dashboard/revenue/", { query: { period } }),
    [period]
  );

  if (loading) return <Loading />;
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!summary) return null;

  const maxRevenue = revenue
    ? Math.max(...revenue.results.map((row) => Number(row.total)), 0)
    : 0;

  return (
    <div className="stack">
      <div className="stat-grid">
        <div className="stat-card stat-accent">
          <div className="stat-label">Today's Revenue</div>
          <div className="stat-value money">{money(summary.today_revenue)}</div>
          <div className="stat-sub">{summary.today_orders} orders today</div>
        </div>
        <div className="stat-card stat-accent">
          <div className="stat-label">Total Revenue</div>
          <div className="stat-value money">{money(summary.total_revenue)}</div>
          <div className="stat-sub">All completed payments</div>
        </div>
        <div className="stat-card stat-accent success">
          <div className="stat-label">Ready for Pickup</div>
          <div className="stat-value">{summary.ready_for_pickup}</div>
          <div className="stat-sub">Awaiting claim</div>
        </div>
        <div className="stat-card stat-accent warning">
          <div className="stat-label">Unpaid Laundries</div>
          <div className="stat-value">{summary.unpaid_orders}</div>
          <div className="stat-sub">{summary.partial_orders} partially paid</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Laundries</div>
          <div className="stat-value">{summary.active_orders}</div>
          <div className="stat-sub">of {summary.total_orders} total</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Customers</div>
          <div className="stat-value">{summary.total_customers}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Services</div>
          <div className="stat-value">{summary.total_services}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Fully Paid</div>
          <div className="stat-value">{summary.paid_orders}</div>
          <div className="stat-sub">orders settled</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Laundries by status</div>
            <Link className="btn btn-outline btn-sm" to="/orders">
              View all orders
            </Link>
          </div>
          <div className="card-body-tight">
            <div className="chips" style={{ padding: "6px 4px" }}>
              {ORDER_STATUSES.map((status) => (
                <span key={status} className="chip">
                  <StatusBadge value={status} />
                  <b>{summary.orders_by_status[status] ?? 0}</b>
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-header">
            <div className="card-title">Payment status</div>
          </div>
          <div className="card-body-tight">
            <div className="chips" style={{ padding: "6px 4px" }}>
              <span className="chip">
                <StatusBadge value="Unpaid" />
                <b>{summary.unpaid_orders}</b>
              </span>
              <span className="chip">
                <StatusBadge value="Partial" />
                <b>{summary.partial_orders}</b>
              </span>
              <span className="chip">
                <StatusBadge value="Paid" />
                <b>{summary.paid_orders}</b>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">Revenue</div>
          <div className="tabs" style={{ marginBottom: 0, borderBottom: "none" }}>
            {(["daily", "weekly", "monthly"] as const).map((option) => (
              <button
                key={option}
                className={`tab${period === option ? " active" : ""}`}
                onClick={() => setPeriod(option)}
              >
                {option === "daily" ? "Last 7 days" : option === "weekly" ? "Last 8 weeks" : "Last 6 months"}
              </button>
            ))}
          </div>
        </div>
        <div className="card-body">
          {revenueLoading ? (
            <Loading />
          ) : !revenue || revenue.results.length === 0 ? (
            <EmptyState
              icon="reports"
              title="No payments recorded yet"
              sub="Revenue charts appear once payments start coming in."
            />
          ) : (
            <>
              <div className="chart">
                {revenue.results.map((row) => {
                  const height = maxRevenue > 0 ? (Number(row.total) / maxRevenue) * 100 : 0;
                  return (
                    <div
                      key={row.period}
                      className="chart-col"
                      title={`${chartLabel(revenue.period_type, row.period)} — ${money(row.total)} (${row.count} payments)`}
                    >
                      <div className="chart-bar" style={{ height: `${Math.max(height, 1.5)}%` }} />
                    </div>
                  );
                })}
              </div>
              <div className="chart-labels">
                {revenue.results.map((row) => (
                  <div key={row.period} className="chart-label">
                    {chartLabel(revenue.period_type, row.period)}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">Recent orders</div>
          <Link className="btn btn-outline btn-sm" to="/orders">
            View all
          </Link>
        </div>
        {summary.recent_orders.length === 0 ? (
          <EmptyState
            icon="orders"
            title="No orders yet"
            sub="New laundrys will show up here as they come in."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Service</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th className="cell-num">Total</th>
                  <th className="cell-num">Balance</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {summary.recent_orders.map((order) => (
                  <tr
                    key={order.id}
                    className="clickable"
                    onClick={() => navigate(`/orders/${order.id}`)}
                  >
                    <td className="cell-strong">{order.order_number}</td>
                    <td>{order.customer_name}</td>
                    <td>{order.service_name ?? "—"}</td>
                    <td>
                      <StatusBadge value={order.status} display={order.status_display} />
                    </td>
                    <td>
                      <StatusBadge
                        value={order.payment_status}
                        display={order.payment_status_display}
                      />
                    </td>
                    <td className="cell-num">{money(order.total_amount)}</td>
                    <td className="cell-num">{money(order.balance_due)}</td>
                    <td>{fmtDate(order.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
