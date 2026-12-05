import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { Customer, Paginated } from "../api/types";
import { useApiQuery, useDebounced, toErrorMessage } from "../hooks/useApiQuery";
import { Icon } from "../components/Icon";
import { Button } from "../components/ui/Button";
import { Alert, EmptyState, Loading } from "../components/ui/Feedback";
import { Field, Input, Textarea } from "../components/ui/Field";
import { Modal, ConfirmDialog } from "../components/ui/Modal";
import { Pagination } from "../components/ui/Pagination";
import { fmtDate } from "../utils/format";

const PAGE_SIZE = 20;

function CustomerFormModal({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: Customer | null;
  onClose: () => void;
  onSaved: (customer: Customer) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initial?.name ?? "");
      setPhone(initial?.phone ?? "");
      setAddress(initial?.address ?? "");
      setError(null);
      setFieldErrors({});
    }
  }, [open, initial]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      const saved = initial
        ? await api<Customer>(`/customers/${initial.id}/`, {
            method: "PATCH",
            body: { name, phone, address },
          })
        : await api<Customer>("/customers/", {
            method: "POST",
            body: { name, phone, address },
          });
      onSaved(saved);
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
      title={initial ? "Edit customer" : "New customer"}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="customer-form" loading={submitting}>
            {initial ? "Save changes" : "Create customer"}
          </Button>
        </>
      }
    >
      {error ? (
        <div style={{ marginBottom: 14 }}>
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}
      <form id="customer-form" onSubmit={onSubmit}>
        <Field label="Name" error={fieldErrors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        </Field>
        <Field label="Phone number" error={fieldErrors.phone}>
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="09XXXXXXXXX"
            required
          />
        </Field>
        <Field label="Address (optional)" error={fieldErrors.address}>
          <Textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} />
        </Field>
      </form>
    </Modal>
  );
}

export default function CustomersPage() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput);
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const { data, loading, error, reload } = useApiQuery(
    () => api<Paginated<Customer>>("/customers/", { query: { search, page } }),
    [search, page]
  );

  async function onDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api(`/customers/${deleteTarget.id}/`, { method: "DELETE" });
      setDeleteTarget(null);
      reload();
    } catch (err) {
      setDeleteError(toErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="page-title">Customers</div>
          <div className="page-sub">Walk-in and registered customers with their order history.</div>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Icon name="plus" size={16} />
          New customer
        </Button>
      </div>

      <div className="toolbar">
        <div style={{ position: "relative", minWidth: 260, flex: 1 }}>
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search name, phone, or address…"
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
      </div>

      {deleteError ? <Alert variant="error">{deleteError}</Alert> : null}

      <div className="card">
        {loading ? (
          <Loading />
        ) : error ? (
          <div style={{ padding: 16 }}>
            <Alert variant="error">{error}</Alert>
          </div>
        ) : !data || data.results.length === 0 ? (
          <EmptyState
            icon="customers"
            title="No customers found"
            sub="Try a different search, or add a new customer."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Address</th>
                    <th>Added</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((customer) => (
                    <tr
                      key={customer.id}
                      className="clickable"
                      onClick={() => navigate(`/customers/${customer.id}`)}
                    >
                      <td className="cell-strong">{customer.name}</td>
                      <td>{customer.phone}</td>
                      <td>{customer.address || "—"}</td>
                      <td>{fmtDate(customer.created_at)}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            className="icon-btn"
                            title="Edit"
                            onClick={() => {
                              setEditing(customer);
                              setFormOpen(true);
                            }}
                          >
                            <Icon name="pencil" size={16} />
                          </button>
                          <button
                            className="icon-btn"
                            title="Delete"
                            onClick={() => setDeleteTarget(customer)}
                          >
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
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

      <CustomerFormModal
        open={formOpen}
        initial={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          reload();
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete customer"
        message={
          deleteTarget
            ? `Delete ${deleteTarget.name}? Their unpaid orders will also be deleted. Customers with recorded payments cannot be deleted.`
            : ""
        }
        confirmLabel="Delete customer"
        busy={deleting}
        onConfirm={onDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
