import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import type { Paginated, Service } from "../api/types";
import { useApiQuery, useDebounced, toErrorMessage } from "../hooks/useApiQuery";
import { Icon } from "../components/Icon";
import { Button } from "../components/ui/Button";
import { Alert, EmptyState, Loading } from "../components/ui/Feedback";
import { Field, Input, Textarea } from "../components/ui/Field";
import { ConfirmDialog, Modal } from "../components/ui/Modal";
import { Pagination } from "../components/ui/Pagination";
import { money } from "../utils/format";

const PAGE_SIZE = 20;

function ServiceFormModal({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: Service | null;
  onClose: () => void;
  onSaved: (service: Service) => void;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initial?.name ?? "");
      setPrice(initial?.price ?? "");
      setDescription(initial?.description ?? "");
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
        ? await api<Service>(`/services/${initial.id}/`, {
            method: "PATCH",
            body: { name, price, description },
          })
        : await api<Service>("/services/", {
            method: "POST",
            body: { name, price, description },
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
      title={initial ? "Edit service" : "New service"}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="service-form" loading={submitting}>
            {initial ? "Save changes" : "Create service"}
          </Button>
        </>
      }
    >
      {error ? (
        <div style={{ marginBottom: 14 }}>
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}
      <form id="service-form" onSubmit={onSubmit}>
        <Field label="Service name" error={fieldErrors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        </Field>
        <Field label="Price per kg" error={fieldErrors.price}>
          <Input
            type="number"
            step="0.01"
            min="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="0.00"
            required
          />
        </Field>
        <Field label="Description (optional)" error={fieldErrors.description}>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </Field>
      </form>
    </Modal>
  );
}

export default function ServicesPage() {
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput);
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Service | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const { data, loading, error, reload } = useApiQuery(
    () => api<Paginated<Service>>("/services/", { query: { search, page } }),
    [search, page]
  );

  async function onDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api(`/services/${deleteTarget.id}/`, { method: "DELETE" });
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
          <div className="page-title">Services</div>
          <div className="page-sub">Your laundry service catalog and per-kilogram pricing.</div>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Icon name="plus" size={16} />
          New service
        </Button>
      </div>

      <div className="toolbar">
        <div style={{ position: "relative", minWidth: 260, flex: 1 }}>
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search services…"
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
            icon="services"
            title="No services found"
            sub="Add your first laundry service to start taking orders."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Service</th>
                    <th className="cell-num">Price / kg</th>
                    <th>Description</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((service) => (
                    <tr key={service.id}>
                      <td className="cell-strong">{service.name}</td>
                      <td className="cell-num">{money(service.price)}</td>
                      <td style={{ color: "var(--text-2)" }}>{service.description || "—"}</td>
                      <td>
                        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          <button
                            className="icon-btn"
                            title="Edit"
                            onClick={() => {
                              setEditing(service);
                              setFormOpen(true);
                            }}
                          >
                            <Icon name="pencil" size={16} />
                          </button>
                          <button
                            className="icon-btn"
                            title="Delete"
                            onClick={() => setDeleteTarget(service)}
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

      <ServiceFormModal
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
        title="Delete service"
        message={
          deleteTarget
            ? `Delete ${deleteTarget.name}? Laundries that used it keep their recorded totals.`
            : ""
        }
        confirmLabel="Delete service"
        busy={deleting}
        onConfirm={onDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
