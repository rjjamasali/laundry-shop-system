import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { TrackingResult } from "../api/types";
import { Icon } from "../components/Icon";
import { StatusStepper } from "../components/StatusStepper";
import { Timeline } from "../components/Timeline";
import { Button } from "../components/ui/Button";
import { Alert, EmptyState } from "../components/ui/Feedback";
import { Field, Input } from "../components/ui/Field";
import { StatusBadge } from "../components/ui/Badge";
import { fmtDate, money, weight } from "../utils/format";

export default function TrackPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setResult(null);
    setSubmitting(true);
    try {
      const data = await api<TrackingResult>("/tracking/", {
        method: "POST",
        body: { order_number: orderNumber.trim(), phone: phone.trim() },
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setResult(null);
    setError(null);
    setOrderNumber("");
    setPhone("");
  }

  return (
    <div className="public-page">
      <header className="public-header">
        <Link to="/track" className="public-header-brand">
          <span className="brand-mark">
            <Icon name="wash" size={19} />
          </span>
          Laundry Shop
        </Link>
        <Link className="btn btn-outline btn-sm" to="/login">
          Sign in
        </Link>
      </header>
      <div className="public-body">
        <div className="public-panel">
          {result ? (
            <div className="stack">
              {result.is_ready_for_pickup ? (
                <div className="result-banner ready">
                  <Icon name="check" size={19} />
                  Your order is ready for pickup!
                </div>
              ) : (
                <div className="result-banner info">
                  <Icon name="info" size={18} />
                  Current status: {result.status_display}
                </div>
              )}

              <div className="card">
                <div className="card-header">
                  <div className="card-title">Order {result.order_number}</div>
                  <div className="chips">
                    <StatusBadge value={result.status} display={result.status_display} />
                    <StatusBadge
                      value={result.payment_status}
                      display={result.payment_status_display}
                    />
                  </div>
                </div>
                <div className="card-body" style={{ paddingBottom: 8 }}>
                  <StatusStepper status={result.status} />
                </div>
                <div className="card-body" style={{ borderTop: "1px solid var(--border)" }}>
                  <div className="detail-grid">
                    <div>
                      <div className="detail-item-label">Customer</div>
                      <div className="detail-item-value">{result.customer_name}</div>
                    </div>
                    <div>
                      <div className="detail-item-label">Service</div>
                      <div className="detail-item-value">
                        {result.service_name ?? "—"}
                      </div>
                    </div>
                    <div>
                      <div className="detail-item-label">Weight</div>
                      <div className="detail-item-value">{weight(result.weight_kg)}</div>
                    </div>
                    <div>
                      <div className="detail-item-label">Total</div>
                      <div className="detail-item-value">{money(result.total_amount)}</div>
                    </div>
                    <div>
                      <div className="detail-item-label">Paid</div>
                      <div className="detail-item-value">{money(result.amount_paid)}</div>
                    </div>
                    <div>
                      <div className="detail-item-label">Balance</div>
                      <div className="detail-item-value">{money(result.balance_due)}</div>
                    </div>
                    <div>
                      <div className="detail-item-label">Placed on</div>
                      <div className="detail-item-value">{fmtDate(result.created_at)}</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <div className="card-title">Order timeline</div>
                </div>
                <div className="card-body">
                  <Timeline entries={result.timeline} />
                </div>
              </div>

              <div style={{ textAlign: "center" }}>
                <Button variant="outline" onClick={reset}>
                  Track another order
                </Button>
              </div>
            </div>
          ) : (
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Track your order</div>
                </div>
              </div>
              <div className="card-body">
                {error ? (
                  <div style={{ marginBottom: 16 }}>
                    <Alert variant="error">{error}</Alert>
                  </div>
                ) : null}
                <form onSubmit={onSubmit}>
                  <Field label="Order number" hint="Example: LND-20260101-0001">
                    <Input
                      value={orderNumber}
                      onChange={(e) => setOrderNumber(e.target.value)}
                      placeholder="LND-YYYYMMDD-0001"
                      autoFocus
                      required
                    />
                  </Field>
                  <Field
                    label="Phone number"
                    hint="The phone number you provided when the order was placed."
                  >
                    <Input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="09XXXXXXXXX"
                      required
                    />
                  </Field>
                  <Button type="submit" loading={submitting} className="btn-block">
                    <Icon name="search" size={16} />
                    Track order
                  </Button>
                </form>
              </div>
            </div>
          )}
          {!result && !error ? (
            <div style={{ marginTop: 14 }}>
              <EmptyState
                icon="pin"
                title="Check your order status anytime"
                sub="Enter your order number and phone number to see live progress, balance, and pickup readiness."
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
