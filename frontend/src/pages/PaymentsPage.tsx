import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Paginated, Payment } from "../api/types";
import { useApiQuery, useDebounced, toErrorMessage } from "../hooks/useApiQuery";
import { Icon } from "../components/Icon";
import { StatusBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Alert, EmptyState, Loading } from "../components/ui/Feedback";
import { Input, Select } from "../components/ui/Field";
import { ConfirmDialog } from "../components/ui/Modal";
import { Pagination } from "../components/ui/Pagination";
import { fmtDate, fmtDateTime, money } from "../utils/format";

const PAGE_SIZE = 20;

const METHOD_OPTIONS = [
  { value: "cash", label: "Cash" },
  { value: "gcash", label: "GCash" },
  { value: "paymaya", label: "PayMaya" },
  { value: "bank", label: "Bank Transfer" },
  { value: "other", label: "Other" },
];

export default function PaymentsPage() {
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput);
  const [method, setMethod] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [voidTarget, setVoidTarget] = useState<Payment | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [search, method, status]);

  const { data, loading, error, reload } = useApiQuery(
    () =>
      api<Paginated<Payment>>("/payments/", {
        query: { search, method, status, page },
      }),
    [search, method, status, page]
  );

  async function onVoid() {
    if (!voidTarget) return;
    setVoiding(true);
    setActionError(null);
    try {
      await api(`/payments/${voidTarget.id}/void/`, { method: "POST" });
      setVoidTarget(null);
      reload();
    } catch (err) {
      setActionError(toErrorMessage(err));
    } finally {
      setVoiding(false);
    }
  }

  const totalShown = data
    ? data.results
        .filter((p) => p.status === "completed")
        .reduce((sum, p) => sum + Number(p.amount), 0)
    : 0;

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="page-title">Payments</div>
          <div className="page-sub">All recorded payments across orders. Payments are voided, never deleted.</div>
        </div>
        <Link className="btn btn-primary" to="/orders">
          <Icon name="plus" size={16} />
          Record payment on an order
        </Link>
      </div>

      <div className="toolbar">
        <div style={{ position: "relative", minWidth: 260, flex: 1 }}>
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search order # or reference…"
            style={{ paddingLeft: 34 }}
          />
          <span
            style={{
              position: "absolute",
              left: 10,
              top: 9,
              color: "var(--text-3)",
              display: "inline-flex",
            }}
          >
            <Icon name="search" size={16} />
          </span>
        </div>
        <Select value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="">All methods</option>
          {METHOD_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="completed">Completed</option>
          <option value="voided">Voided</option>
        </Select>
        {data ? (
          <span className="chip">
            Page total: <b>{money(totalShown.toFixed(2))}</b>
          </span>
        ) : null}
      </div>

      {actionError ? <Alert variant="error">{actionError}</Alert> : null}

      <div className="card">
        {loading ? (
          <Loading />
        ) : error ? (
          <div style={{ padding: 16 }}>
            <Alert variant="error">{error}</Alert>
          </div>
        ) : !data || data.results.length === 0 ? (
          <EmptyState
            icon="payments"
            title="No payments found"
            sub="Try adjusting the filters above."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Paid at</th>
                    <th>Order</th>
                    <th className="cell-num">Amount</th>
                    <th>Method</th>
                    <th>Status</th>
                    <th>Reference</th>
                    <th>Received by</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((payment) => (
                    <tr key={payment.id} className={payment.status === "voided" ? "row-muted" : ""}>
                      <td>{fmtDateTime(payment.paid_at)}</td>
                      <td className="cell-strong">
                        <Link to={`/orders/${payment.order}`}>{payment.order_number}</Link>
                      </td>
                      <td className="cell-num">{money(payment.amount)}</td>
                      <td>{payment.method_display}</td>
                      <td>
                        <StatusBadge value={payment.status} display={payment.status_display} />
                        {payment.voided_at ? (
                          <span className="cell-sub">
                            voided {fmtDate(payment.voided_at)} by {payment.voided_by_name ?? "—"}
                          </span>
                        ) : null}
                      </td>
                      <td>{payment.reference || "—"}</td>
                      <td>{payment.received_by_name ?? "—"}</td>
                      <td>
                        {payment.status === "completed" ? (
                          <Button
                            variant="danger-soft"
                            size="sm"
                            onClick={() => setVoidTarget(payment)}
                          >
                            Void
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ padding: "0 14px" }}>
              <Pagination page={page} pageSize={PAGE_SIZE} count={data.count} onPage={setPage} />
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={voidTarget !== null}
        title="Void payment"
        message={
          voidTarget
            ? `Void the ${money(voidTarget.amount)} ${voidTarget.method_display} payment on order ${voidTarget.order_number}? Voiding cannot be undone.`
            : ""
        }
        confirmLabel="Void payment"
        busy={voiding}
        onConfirm={onVoid}
        onClose={() => setVoidTarget(null)}
      />

      <div style={{ textAlign: "center" }}>
        <Link to="/orders">Go to orders</Link>
      </div>
    </div>
  );
}
