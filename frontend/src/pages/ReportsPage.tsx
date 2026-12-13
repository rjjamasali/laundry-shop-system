import { useState } from "react";
import { api, apiDownload } from "../api/client";
import type {
  CustomersReport,
  LaundriesReport,
  PaymentsReport,
  SalesReport,
  ServicesReport,
} from "../api/types";
import { useApiQuery, toErrorMessage } from "../hooks/useApiQuery";
import { Icon } from "../components/Icon";
import { Button } from "../components/ui/Button";
import { Alert, EmptyState, Loading } from "../components/ui/Feedback";
import { Field, Input } from "../components/ui/Field";
import { StatusBadge } from "../components/ui/Badge";
import { money, toInputDate } from "../utils/format";

type ReportTab = "sales" | "orders" | "payments" | "customers" | "services";

const TABS: { key: ReportTab; label: string }[] = [
  { key: "sales", label: "Sales" },
  { key: "orders", label: "Laundries" },
  { key: "payments", label: "Payments" },
  { key: "customers", label: "Top Customers" },
  { key: "services", label: "Services" },
];

function defaultRange() {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - 29);
  return { start: toInputDate(start), end: toInputDate(end) };
}

export default function ReportsPage() {
  const initial = defaultRange();
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [tab, setTab] = useState<ReportTab>("sales");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const query = { start_date: start, end_date: end };

  const sales = useApiQuery(
    () => (tab === "sales" ? api<SalesReport>("/reports/sales/", { query }) : Promise.resolve(null)),
    [tab, start, end]
  );
  const orders = useApiQuery(
    () =>
      tab === "orders" ? api<LaundriesReport>("/reports/orders/", { query }) : Promise.resolve(null),
    [tab, start, end]
  );
  const payments = useApiQuery(
    () =>
      tab === "payments"
        ? api<PaymentsReport>("/reports/payments/", { query })
        : Promise.resolve(null),
    [tab, start, end]
  );
  const customers = useApiQuery(
    () =>
      tab === "customers"
        ? api<CustomersReport>("/reports/customers/", { query })
        : Promise.resolve(null),
    [tab, start, end]
  );
  const services = useApiQuery(
    () =>
      tab === "services"
        ? api<ServicesReport>("/reports/services/", { query })
        : Promise.resolve(null),
    [tab, start, end]
  );

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      const { blob, filename } = await apiDownload("/reports/sales/export/", query);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(toErrorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  const rangeInvalid = start > end;

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="page-title">Reports</div>
          <div className="page-sub">Business reports over a custom date range.</div>
        </div>
        {tab === "sales" ? (
          <Button onClick={exportCsv} loading={exporting} disabled={rangeInvalid}>
            <Icon name="download" size={16} />
            Export CSV
          </Button>
        ) : null}
      </div>

      <div className="card">
        <div className="card-body">
          <div className="inline-form">
            <Field label="Start date" error={rangeInvalid ? "Start must be on or before end." : undefined}>
              <Input
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                max={end}
              />
            </Field>
            <Field label="End date">
              <Input
                type="date"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                min={start}
              />
            </Field>
          </div>
        </div>
      </div>

      <div className="tabs">
        {TABS.map((entry) => (
          <button
            key={entry.key}
            className={`tab${tab === entry.key ? " active" : ""}`}
            onClick={() => setTab(entry.key)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {exportError ? <Alert variant="error">{exportError}</Alert> : null}

      {rangeInvalid ? (
        <Alert variant="error">Start date must be on or before the end date.</Alert>
      ) : tab === "sales" ? (
        sales.loading ? (
          <Loading />
        ) : sales.error ? (
          <Alert variant="error">{sales.error}</Alert>
        ) : sales.data ? (
          <div className="stack">
            <div className="stat-grid">
              <div className="stat-card stat-accent">
                <div className="stat-label">Collected Revenue</div>
                <div className="stat-value money">{money(sales.data.total_revenue)}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Payments</div>
                <div className="stat-value">{sales.data.total_payments}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Laundries Placed</div>
                <div className="stat-value">{sales.data.total_orders}</div>
              </div>
            </div>
            <div className="card">
              <div className="card-header">
                <div className="card-title">Daily sales</div>
                <span className="chip">
                  {sales.data.start_date} → {sales.data.end_date}
                </span>
              </div>
              {sales.data.results.length === 0 ? (
                <EmptyState icon="reports" title="No payments in this range" />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th className="cell-num">Revenue</th>
                        <th className="cell-num">Payments</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sales.data.results.map((row) => (
                        <tr key={row.date}>
                          <td className="cell-strong">{row.date}</td>
                          <td className="cell-num">{money(row.revenue)}</td>
                          <td className="cell-num">{row.payments}</td>
                        </tr>
                      ))}
                      <tr className="report-total-row">
                        <td>TOTAL</td>
                        <td className="cell-num">{money(sales.data.total_revenue)}</td>
                        <td className="cell-num">{sales.data.total_payments}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null
      ) : tab === "orders" ? (
        orders.loading ? (
          <Loading />
        ) : orders.error ? (
          <Alert variant="error">{orders.error}</Alert>
        ) : orders.data ? (
          <div className="stack">
            <div className="card">
              <div className="card-header">
                <div className="card-title">Laundries by status</div>
                <span className="chip">
                  <b>{orders.data.total_orders}</b> total orders
                </span>
              </div>
              <div className="card-body-tight">
                <div className="chips" style={{ padding: "6px 4px" }}>
                  {Object.entries(orders.data.by_status).map(([status, count]) => (
                    <span key={status} className="chip">
                      <StatusBadge value={status} />
                      <b>{count}</b>
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="card">
              <div className="card-header">
                <div className="card-title">Laundries by service</div>
              </div>
              {orders.data.by_service.length === 0 ? (
                <EmptyState icon="orders" title="No orders in this range" />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Service</th>
                        <th className="cell-num">Laundries</th>
                        <th className="cell-num">Weight</th>
                        <th className="cell-num">Gross Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.data.by_service.map((row) => (
                        <tr key={row.service}>
                          <td className="cell-strong">{row.service}</td>
                          <td className="cell-num">{row.orders}</td>
                          <td className="cell-num">{row.weight_kg} kg</td>
                          <td className="cell-num">{money(row.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null
      ) : tab === "payments" ? (
        payments.loading ? (
          <Loading />
        ) : payments.error ? (
          <Alert variant="error">{payments.error}</Alert>
        ) : payments.data ? (
          <div className="card">
            <div className="card-header">
              <div className="card-title">Payments collected</div>
              <span className="chip">
                Grand total: <b>{money(payments.data.grand_total)}</b>
              </span>
            </div>
            {payments.data.results.length === 0 ? (
              <EmptyState icon="payments" title="No payments in this range" />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Period</th>
                      <th className="cell-num">Payments</th>
                      <th className="cell-num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.data.results.map((row) => (
                      <tr key={row.method}>
                        <td className="cell-strong">{row.method_display ?? "Paid"}</td>
                        <td className="cell-num">{row.count}</td>
                        <td className="cell-num">{money(row.total)}</td>
                      </tr>
                    ))}
                    <tr className="report-total-row">
                      <td>TOTAL</td>
                      <td className="cell-num">
                        {payments.data.results.reduce((sum, row) => sum + row.count, 0)}
                      </td>
                      <td className="cell-num">{money(payments.data.grand_total)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null
      ) : tab === "customers" ? (
        customers.loading ? (
          <Loading />
        ) : customers.error ? (
          <Alert variant="error">{customers.error}</Alert>
        ) : customers.data ? (
          <div className="card">
            <div className="card-header">
              <div className="card-title">Top customers</div>
              <span className="chip">Top 20 by amount spent</span>
            </div>
            {customers.data.results.length === 0 ? (
              <EmptyState icon="customers" title="No paying customers in this range" />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Phone</th>
                      <th className="cell-num">Laundries Paid</th>
                      <th className="cell-num">Total Spent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.data.results.map((row) => (
                      <tr key={row.customer_id}>
                        <td className="cell-strong">{row.customer_name}</td>
                        <td>{row.phone}</td>
                        <td className="cell-num">{row.orders}</td>
                        <td className="cell-num">{money(row.total_spent)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null
      ) : services.loading ? (
        <Loading />
      ) : services.error ? (
        <Alert variant="error">{services.error}</Alert>
      ) : services.data ? (
        <div className="card">
          <div className="card-header">
            <div className="card-title">Service performance</div>
          </div>
          {services.data.results.length === 0 ? (
            <EmptyState icon="services" title="No orders in this range" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Service</th>
                    <th className="cell-num">Laundries</th>
                    <th className="cell-num">Weight</th>
                    <th className="cell-num">Gross Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {services.data.results.map((row) => (
                    <tr key={row.service_id}>
                      <td className="cell-strong">{row.service}</td>
                      <td className="cell-num">{row.orders}</td>
                      <td className="cell-num">{row.weight_kg} kg</td>
                      <td className="cell-num">{money(row.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
