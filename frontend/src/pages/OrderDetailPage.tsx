import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type {
  Customer,
  Order,
  OrderStatusHistory,
  Paginated,
  Payment,
  Service,
  StatusChangeResponse,
} from "../api/types";
import { toErrorMessage } from "../hooks/useApiQuery";
import { StatusStepper } from "../components/StatusStepper";
import { Timeline } from "../components/Timeline";
import { StatusBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Alert, EmptyState, Loading } from "../components/ui/Feedback";
import { Field, Input, Select, Textarea } from "../components/ui/Field";
import { ConfirmDialog, Modal } from "../components/ui/Modal";
import { SearchSelect } from "../components/ui/SearchSelect";
import { fmtDate, fmtDateTime, money, weight } from "../utils/format";

const NEXT_STATUS: Record<string, string | null> = {
  Received: "Processing",
  Processing: "Ready",
  Ready: "Claimed",
  Claimed: null,
};

const PAYMENT_METHODS: { value: string; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "gcash", label: "GCash" },
  { value: "paymaya", label: "PayMaya" },
  { value: "bank", label: "Bank Transfer" },
  { value: "other", label: "Other" },
];

function EditOrderModal({
  open,
  order,
  onClose,
  onSaved,
}: {
  open: boolean;
  order: Order;
  onClose: () => void;
  onSaved: (order: Order) => void;
}) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [service, setService] = useState<Service | null>(null);
  const [weightKg, setWeightKg] = useState("1.00");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setCustomer({ id: order.customer, name: order.customer_name, phone: order.customer_phone, address: null, created_at: "" });
      setService(
        order.service && order.service_name
          ? { id: order.service, name: order.service_name, price: "", description: null }
          : null
      );
      setWeightKg(order.weight_kg);
      setError(null);
      setFieldErrors({});
    }
  }, [open, order]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      const updated = await api<Order>(`/orders/${order.id}/`, {
        method: "PATCH",
        body: {
          customer: customer?.id,
          service: service?.id ?? null,
          weight_kg: weightKg,
        },
      });
      onSaved(updated);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError(toErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Edit order"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="edit-order-form" loading={submitting}>
            Save changes
          </Button>
        </>
      }
    >
      {error ? (
        <div style={{ marginBottom: 14 }}>
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}
      <form id="edit-order-form" onSubmit={onSubmit}>
        <Field label="Customer">
          <SearchSelect
            value={customer}
            onChange={setCustomer}
            placeholder="Search customers…"
            fetchPage={(search) =>
              api<Paginated<Customer>>("/customers/", { query: { search, page: 1 } })
            }
            getLabel={(item) => `${item.name} (${item.phone})`}
          />
        </Field>
        <Field label="Service" hint="Clearing the service keeps the current total unchanged.">
          <SearchSelect
            value={service}
            onChange={setService}
            placeholder="Search services…"
            fetchPage={(search) =>
              api<Paginated<Service>>("/services/", { query: { search, page: 1 } })
            }
            getLabel={(item) => `${item.name}`}
          />
        </Field>
        <Field label="Weight (kg)" error={fieldErrors.weight_kg}>
          <Input
            type="number"
            step="0.01"
            min="0.01"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
            required
          />
        </Field>
      </form>
    </Modal>
  );
}

export default function OrderDetailPage() {
  const { id } = useParams();
  const orderId = Number(id);
  const navigate = useNavigate();

  const [order, setOrder] = useState<Order | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [history, setHistory] = useState<OrderStatusHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [transitioning, setTransitioning] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentErrors, setPaymentErrors] = useState<Record<string, string>>({});
  const [paying, setPaying] = useState(false);

  const [voidTarget, setVoidTarget] = useState<Payment | null>(null);
  const [voiding, setVoiding] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [orderData, paymentData, historyData] = await Promise.all([
        api<Order>(`/orders/${orderId}/`),
        api<Payment[]>(`/orders/${orderId}/payments/`),
        api<OrderStatusHistory[]>(`/orders/${orderId}/history/`),
      ]);
      setOrder(orderData);
      setPayments(paymentData);
      setHistory(historyData);
      setAmount(orderData.balance_due);
    } catch (err) {
      setLoadError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (loading) return <Loading />;
  if (loadError)
    return (
      <div className="stack">
        <Alert variant="error">{loadError}</Alert>
        <Button variant="outline" onClick={() => navigate("/orders")}>
          Back to orders
        </Button>
      </div>
    );
  if (!order) return null;

  const nextStatus = NEXT_STATUS[order.status] ?? null;

  async function onTransition() {
    if (!nextStatus) return;
    setTransitioning(true);
    setActionError(null);
    setActionMessage(null);
    try {
      const response = await api<StatusChangeResponse>(`/orders/${order!.id}/status/`, {
        method: "POST",
        body: { status: nextStatus, note },
      });
      setOrder(response.order);
      setHistory((prev) => [...prev, response.history]);
      setNote("");
      setActionMessage(response.message);
    } catch (err) {
      setActionError(toErrorMessage(err));
    } finally {
      setTransitioning(false);
    }
  }

  async function onDelete() {
    setDeleting(true);
    setActionError(null);
    try {
      await api(`/orders/${order!.id}/`, { method: "DELETE" });
      navigate("/orders");
    } catch (err) {
      setActionError(toErrorMessage(err));
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  async function onPay(event: FormEvent) {
    event.preventDefault();
    setPaying(true);
    setPaymentErrors({});
    setActionError(null);
    setActionMessage(null);
    try {
      await api<Payment>("/payments/", {
        method: "POST",
        body: {
          order: order!.id,
          amount,
          method,
          reference,
          notes,
        },
      });
      setReference("");
      setNotes("");
      setActionMessage("Payment recorded.");
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError) setPaymentErrors(err.fieldErrors);
      setActionError(toErrorMessage(err));
    } finally {
      setPaying(false);
    }
  }

  async function onVoid() {
    if (!voidTarget) return;
    setVoiding(true);
    setActionError(null);
    try {
      await api(`/payments/${voidTarget.id}/void/`, { method: "POST" });
      setVoidTarget(null);
      setActionMessage("Payment voided.");
      await loadAll();
    } catch (err) {
      setActionError(toErrorMessage(err));
    } finally {
      setVoiding(false);
    }
  }

  const completedTotal = payments
    .filter((p) => p.status === "completed")
    .reduce((sum, p) => sum + Number(p.amount), 0);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="page-title" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {order.order_number}
            <StatusBadge value={order.status} display={order.status_display} />
            <StatusBadge value={order.payment_status} display={order.payment_status_display} />
          </div>
          <div className="page-sub">
            Created {fmtDateTime(order.created_at)} · Updated {fmtDateTime(order.updated_at)}
          </div>
        </div>
        <div className="row" style={{ display: "flex", gap: 8 }}>
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            Edit order
          </Button>
          {order.status === "Received" ? (
            <Button variant="danger-soft" onClick={() => setDeleteOpen(true)}>
              Delete
            </Button>
          ) : null}
        </div>
      </div>

      {actionError ? <Alert variant="error">{actionError}</Alert> : null}
      {actionMessage ? <Alert variant="success">{actionMessage}</Alert> : null}

      <div className="card">
        <div className="card-header">
          <div className="card-title">Order progress</div>
        </div>
        <div className="card-body" style={{ paddingBottom: 26 }}>
          <StatusStepper status={order.status} />
          {nextStatus ? (
            <div style={{ marginTop: 22, maxWidth: 480 }}>
              {order.status === "Ready" && Number(order.balance_due) > 0 ? (
                <div style={{ marginBottom: 10 }}>
                  <Alert variant="error">
                    This order still has a balance of {money(order.balance_due)}. Claiming requires
                    full payment.
                  </Alert>
                </div>
              ) : null}
              <Field label={`Note (optional, saved to history)`}>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={`e.g. Loaded into washer #3`}
                  maxLength={255}
                />
              </Field>
              <Button onClick={onTransition} loading={transitioning}>
                Mark as {nextStatus}
              </Button>
            </div>
          ) : (
            <div className="chips" style={{ justifyContent: "center" }}>
              <span className="chip">Order has been claimed — workflow complete</span>
            </div>
          )}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Details</div>
          </div>
          <div className="card-body">
            <div className="detail-grid">
              <div>
                <div className="detail-item-label">Customer</div>
                <div className="detail-item-value">
                  <Link to={`/customers/${order.customer}`}>{order.customer_name}</Link>
                </div>
                <div className="detail-item-sub">{order.customer_phone}</div>
              </div>
              <div>
                <div className="detail-item-label">Service</div>
                <div className="detail-item-value">{order.service_name ?? "—"}</div>
              </div>
              <div>
                <div className="detail-item-label">Weight</div>
                <div className="detail-item-value">{weight(order.weight_kg)}</div>
              </div>
              <div>
                <div className="detail-item-label">Total amount</div>
                <div className="detail-item-value">{money(order.total_amount)}</div>
              </div>
              <div>
                <div className="detail-item-label">Amount paid</div>
                <div className="detail-item-value">{money(order.amount_paid)}</div>
              </div>
              <div>
                <div className="detail-item-label">Balance due</div>
                <div className="detail-item-value">{money(order.balance_due)}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">Payments</div>
            <span className="chip">
              Completed: <b>{money(String(completedTotal.toFixed(2)))}</b>
            </span>
          </div>
          <div className="card-body">
            {payments.length === 0 ? (
              <EmptyState
                icon="payments"
                title="No payments yet"
                sub="Record the first payment using the form below."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Paid at</th>
                      <th>Method</th>
                      <th className="cell-num">Amount</th>
                      <th>Status</th>
                      <th>Received by</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => (
                      <tr key={payment.id} className={payment.status === "voided" ? "row-muted" : ""}>
                        <td>{fmtDateTime(payment.paid_at)}</td>
                        <td>
                          {payment.method_display}
                          {payment.reference ? (
                            <span className="cell-sub">Ref: {payment.reference}</span>
                          ) : null}
                        </td>
                        <td className="cell-num">{money(payment.amount)}</td>
                        <td>
                          <StatusBadge value={payment.status} display={payment.status_display} />
                          {payment.voided_at ? (
                            <span className="cell-sub">by {payment.voided_by_name ?? "—"}</span>
                          ) : null}
                        </td>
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
            )}
          </div>
          {Number(order.balance_due) > 0 ? (
            <div className="card-body" style={{ borderTop: "1px solid var(--border)" }}>
              <form onSubmit={onPay} className="inline-form">
                <Field label={`Amount (balance: ${money(order.balance_due)})`} error={paymentErrors.amount}>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    style={{ width: 140 }}
                    required
                  />
                </Field>
                <Field label="Method">
                  <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                    {PAYMENT_METHODS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Reference (optional)">
                  <Input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="e.g. GCash ref #"
                    maxLength={100}
                  />
                </Field>
                <Field label="Notes (optional)">
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    style={{ minWidth: 180 }}
                  />
                </Field>
                <Button type="submit" loading={paying}>
                  Record payment
                </Button>
              </form>
            </div>
          ) : (
            <div className="card-body-tight">
              <Alert variant="success">This order is fully paid.</Alert>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">Status history</div>
        </div>
        <div className="card-body">
          <Timeline entries={history} />
        </div>
      </div>

      <EditOrderModal
        open={editOpen}
        order={order}
        onClose={() => setEditOpen(false)}
        onSaved={(updated) => {
          setEditOpen(false);
          setOrder(updated);
          setActionMessage("Order updated.");
          loadAll();
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete order"
        message={`Delete ${order.order_number}? This is only possible while the order is Received and has no payments.`}
        confirmLabel="Delete order"
        busy={deleting}
        onConfirm={onDelete}
        onClose={() => setDeleteOpen(false)}
      />

      <ConfirmDialog
        open={voidTarget !== null}
        title="Void payment"
        message={
          voidTarget
            ? `Void the ${money(voidTarget.amount)} ${voidTarget.method_display} payment recorded on ${fmtDate(
                voidTarget.paid_at
              )}? Voiding cannot be undone.`
            : ""
        }
        confirmLabel="Void payment"
        busy={voiding}
        onConfirm={onVoid}
        onClose={() => setVoidTarget(null)}
      />
    </div>
  );
}
