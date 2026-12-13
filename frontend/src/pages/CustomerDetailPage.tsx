import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { Customer, Order, Paginated } from "../api/types";
import { toErrorMessage, useApiQuery } from "../hooks/useApiQuery";
import { Button } from "../components/ui/Button";
import { StatusBadge } from "../components/ui/Badge";
import { Alert, EmptyState, Loading } from "../components/ui/Feedback";
import { Field, Input, Textarea } from "../components/ui/Field";
import { ConfirmDialog, Modal } from "../components/ui/Modal";
import { Pagination } from "../components/ui/Pagination";
import { fmtDate, money, weight } from "../utils/format";

const PAGE_SIZE = 20;

export default function CustomerDetailPage() {
  const { id } = useParams();
  const customerId = Number(id);
  const navigate = useNavigate();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const { data: orders, loading: ordersLoading } = useApiQuery(
    () => api<Paginated<Order>>(`/customers/${customerId}/orders/`, { query: { page } }),
    [customerId, page]
  );

  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setCustomer(await api<Customer>(`/customers/${customerId}/`));
    } catch (err) {
      setLoadError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (customer) {
      setName(customer.name);
      setPhone(customer.phone);
      setAddress(customer.address ?? "");
    }
  }, [customer]);

  if (loading) return <Loading />;
  if (loadError)
    return (
      <div className="stack">
        <Alert variant="error">{loadError}</Alert>
        <Button variant="outline" onClick={() => navigate("/customers")}>
          Back to customers
        </Button>
      </div>
    );
  if (!customer) return null;

  async function onSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFieldErrors({});
    setActionError(null);
    try {
      const saved = await api<Customer>(`/customers/${customer!.id}/`, {
        method: "PATCH",
        body: { name, phone, address },
      });
      setCustomer(saved);
      setEditOpen(false);
    } catch (err) {
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors);
      setActionError(toErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    setDeleting(true);
    setActionError(null);
    try {
      await api(`/customers/${customer!.id}/`, { method: "DELETE" });
      navigate("/customers");
    } catch (err) {
      setActionError(toErrorMessage(err));
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="page-title">{customer.name}</div>
          <div className="page-sub">Added {fmtDate(customer.created_at)}</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            Edit customer
          </Button>
          <Button variant="danger-soft" onClick={() => setDeleteOpen(true)}>
            Delete
          </Button>
        </div>
      </div>

      {actionError ? <Alert variant="error">{actionError}</Alert> : null}

      <div className="card">
        <div className="card-header">
          <div className="card-title">Customer information</div>
        </div>
        <div className="card-body">
          <div className="detail-grid">
            <div>
              <div className="detail-item-label">Name</div>
              <div className="detail-item-value">{customer.name}</div>
            </div>
            <div>
              <div className="detail-item-label">Phone</div>
              <div className="detail-item-value">{customer.phone}</div>
            </div>
            <div>
              <div className="detail-item-label">Address</div>
              <div className="detail-item-value">{customer.address || "—"}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">Order history</div>
          {orders ? (
            <span className="chip">
              <b>{orders.count}</b> order{orders.count === 1 ? "" : "s"}
            </span>
          ) : null}
        </div>
        {ordersLoading ? (
          <Loading />
        ) : !orders || orders.results.length === 0 ? (
          <EmptyState
            icon="orders"
            title="No orders yet"
            sub="This customer has not placed any orders."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Laundry #</th>
                    <th>Service</th>
                    <th className="cell-num">Weight</th>
                    <th>Status</th>
                    <th>Payment</th>
                    <th className="cell-num">Total</th>
                    <th className="cell-num">Balance</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.results.map((order) => (
                    <tr
                      key={order.id}
                      className="clickable"
                      onClick={() => navigate(`/orders/${order.id}`)}
                    >
                      <td className="cell-strong">{order.order_number}</td>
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ padding: "0 14px" }}>
              <Pagination page={page} pageSize={PAGE_SIZE} count={orders.count} onPage={setPage} />
            </div>
          </>
        )}
      </div>

      <Modal
        open={editOpen}
        title="Edit customer"
        onClose={() => setEditOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="edit-customer-form" loading={saving}>
              Save changes
            </Button>
          </>
        }
      >
        <form id="edit-customer-form" onSubmit={onSave}>
          <Field label="Name" error={fieldErrors.name}>
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="Phone number" error={fieldErrors.phone}>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </Field>
          <Field label="Address (optional)" error={fieldErrors.address}>
            <Textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete customer"
        message={`Delete ${customer.name}? Their unpaid orders will also be deleted. Customers with recorded payments cannot be deleted.`}
        confirmLabel="Delete customer"
        busy={deleting}
        onConfirm={onDelete}
        onClose={() => setDeleteOpen(false)}
      />

      <div style={{ textAlign: "center" }}>
        <Link to="/customers">Back to all customers</Link>
      </div>
    </div>
  );
}
