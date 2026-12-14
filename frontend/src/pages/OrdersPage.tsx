import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { Customer, Order, Paginated, Service } from "../api/types";
import { useApiQuery, useDebounced } from "../hooks/useApiQuery";
import { Icon } from "../components/Icon";
import { StatusBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Alert, EmptyState, Loading } from "../components/ui/Feedback";
import { Field, Input, Select } from "../components/ui/Field";
import { Modal } from "../components/ui/Modal";
import { Pagination } from "../components/ui/Pagination";
import { SearchSelect } from "../components/ui/SearchSelect";
import { QRCodeSVG } from "qrcode.react";
import { fmtDate, money, weight } from "../utils/format";

const PAGE_SIZE = 20;

const STATUS_OPTIONS = ["Received", "Processing", "Ready", "Claimed"];
const PAYMENT_OPTIONS = ["Unpaid", "Paid"];

function CreateOrderModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (order: Order) => void;
}) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [service, setService] = useState<Service | null>(null);
  const [weightKg, setWeightKg] = useState("1.00");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setCustomer(null);
      setService(null);
      setWeightKg("1.00");
      setError(null);
      setFieldErrors({});
    }
  }, [open]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    if (!customer || !service) {
      setError("Please select a customer and a service.");
      return;
    }
    setSubmitting(true);
    try {
      const order = await api<Order>("/orders/", {
        method: "POST",
        body: {
          customer: customer.id,
          service: service.id,
          weight_kg: weightKg,
        },
      });
      onCreated(order);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      title="New laundry"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="create-order-form" loading={submitting}>
            Create order
          </Button>
        </>
      }
    >
      {error ? (
        <div style={{ marginBottom: 14 }}>
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}
      <form id="create-order-form" onSubmit={onSubmit}>
        <Field label="Customer">
          <SearchSelect
            value={customer}
            onChange={setCustomer}
            placeholder="Search customers by name or phone…"
            fetchPage={(search) =>
              api<Paginated<Customer>>("/customers/", { query: { search, page: 1 } })
            }
            getLabel={(item) => `${item.name} (${item.phone})`}
          />
        </Field>
        <Field label="Service">
          <SearchSelect
            value={service}
            onChange={setService}
            placeholder="Search services…"
            fetchPage={(search) =>
              api<Paginated<Service>>("/services/", { query: { search, page: 1 } })
            }
            getLabel={(item) => `${item.name} — ${money(item.price)}/kg`}
          />
        </Field>
        <Field label="Weight (kg)" error={fieldErrors.weight_kg} hint="Total = service price × weight">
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

export default function LaundriesPage() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput);
  const [status, setStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [qrOrder, setQrOrder] = useState<Order | null>(null);

  useEffect(() => {
    setPage(1);
  }, [search, status, paymentStatus]);

  const { data, loading, error } = useApiQuery(
    () =>
      api<Paginated<Order>>("/orders/", {
        query: { search, status, payment_status: paymentStatus, page },
      }),
    [search, status, paymentStatus, page]
  );

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="page-title">Laundries</div>
          <div className="page-sub">Create orders, move them through the workflow, and record payments.</div>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Icon name="plus" size={16} />
          New laundry
        </Button>
      </div>

      <div className="toolbar">
        <div style={{ position: "relative", minWidth: 260, flex: 1 }}>
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search order #, customer name, or phone…"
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
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
        <Select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
          <option value="">All payment states</option>
          {PAYMENT_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      </div>

      <div className="card">
        {loading ? (
          <Loading />
        ) : error ? (
          <div style={{ padding: 16 }}>
            <Alert variant="error">{error}</Alert>
          </div>
        ) : !data || data.results.length === 0 ? (
          <EmptyState
            icon="orders"
            title="No orders found"
            sub="Try adjusting the filters, or create a new order."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Laundry #</th>
                    <th>Customer</th>
                    <th>Service</th>
                    <th className="cell-num">Weight</th>
                    <th>Status</th>
                    <th>Payment</th>
                    <th className="cell-num">Total</th>
                    <th className="cell-num">Balance</th>
                    <th>Created</th>
                    <th>QR</th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((order) => (
                    <tr key={order.id} className="clickable" onClick={() => navigate(`/orders/${order.id}`)}>
                      <td className="cell-strong">{order.order_number}</td>
                      <td>
                        {order.customer_name}
                        <span className="cell-sub">{order.customer_phone}</span>
                      </td>
                      <td>{order.service_name ?? "—"}</td>
                      <td className="cell-num">{weight(order.weight_kg)}</td>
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
                      <td>
                        <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); setQrOrder(order); }}>
                          Laundry QR
                        </button>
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

      <CreateOrderModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(order) => {
          setCreateOpen(false);
          navigate(`/orders/${order.id}`);
        }}
      />
      <Modal open={!!qrOrder} title="Laundry QR" onClose={() => setQrOrder(null)}>
        {qrOrder ? (
          <div className="qr-print-area" style={{ textAlign: "center" }}>
            <QRCodeSVG value={`${(import.meta.env.VITE_PUBLIC_URL || window.location.origin).replace(/\/$/, "")}/track?order=${qrOrder.order_number}&phone=${qrOrder.customer_phone}`} size={220} />
            <p style={{ marginTop: 12, fontSize: 13 }}>Scan to track laundry {qrOrder.order_number}</p>
            <Button onClick={() => window.print()}>Print / Download QR</Button>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

