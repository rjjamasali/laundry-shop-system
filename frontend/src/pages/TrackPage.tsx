import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Scanner } from "@yudiel/react-qr-scanner";
import { api, ApiError } from "../api/client";
import type { TrackingResult } from "../api/types";
import { Icon } from "../components/Icon";
import { StatusStepper } from "../components/StatusStepper";
import { Timeline } from "../components/Timeline";
import { Button } from "../components/ui/Button";
import { Alert, EmptyState } from "../components/ui/Feedback";
import { StatusBadge } from "../components/ui/Badge";
import { fmtDate, money, weight } from "../utils/format";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function isIosSafari() {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua);
}

function isStandaloneMode() {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
}

function parseScanPayload(raw: string): { order: string; phone: string } | null {
  const trimmed = raw.trim();
  try {
    const url = new URL(trimmed);
    const order = url.searchParams.get("order") || url.searchParams.get("number") || "";
    const phone = url.searchParams.get("phone") || "";
    if (order && phone) return { order, phone };
  } catch {
    // not a url
  }
  try {
    const data = JSON.parse(trimmed);
    const order = data.order || data.order_number || data.number || "";
    const phone = data.phone || "";
    if (order && phone) return { order: String(order), phone: String(phone) };
  } catch {
    // not json
  }
  const parts = trimmed.split(/[,\s]+/);
  if (parts.length >= 2 && parts[0] && parts[1]) return { order: parts[0], phone: parts[1] };
  return null;
}

export default function TrackPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() => isStandaloneMode());
  const [dismissedInstall, setDismissedInstall] = useState(false);
  const isIos = isIosSafari();

  const lookup = useCallback(async (orderValue: string, phoneValue: string) => {
    setError(null);
    setResult(null);
    setSubmitting(true);
    try {
      const data = await api<TrackingResult>("/tracking/", {
        method: "POST",
        body: { order_number: orderValue.trim(), phone: phoneValue.trim() },
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }, []);

  useEffect(() => {
    function onBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    }
    function onAppInstalled() {
      setInstalled(true);
      setInstallPrompt(null);
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const queryOrder = searchParams.get("order") || searchParams.get("number") || "";
  const queryPhone = searchParams.get("phone") || "";
  const lastAutoLookup = useRef("");

  useEffect(() => {
    if (!queryOrder || !queryPhone) return;
    const signature = `${queryOrder}|${queryPhone}`;
    if (lastAutoLookup.current === signature) return;
    lastAutoLookup.current = signature;
    lookup(queryOrder, queryPhone);
  }, [queryOrder, queryPhone, lookup]);

  async function onInstallClick() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstalled(true);
    }
    setInstallPrompt(null);
  }

  function reset() {
    setResult(null);
    setError(null);
    setScanning(false);
    setSearchParams({}, { replace: true });
  }

  function handleScan(raw: string) {
    const parsed = parseScanPayload(raw);
    if (!parsed) {
      setError("QR code does not contain valid order and phone data.");
      return;
    }
    setScanning(false);
    setSearchParams({ order: parsed.order, phone: parsed.phone }, { replace: true });
    lookup(parsed.order, parsed.phone);
  }

  const showInstallBanner =
    !installed && !dismissedInstall && (installPrompt !== null || isIos);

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
          {showInstallBanner ? (
            <div className="install-banner">
              <div className="install-banner-icon">
                <Icon name="download" size={20} />
              </div>
              <div className="install-banner-body">
                <div className="install-banner-title">Install App on Phone</div>
                <div className="install-banner-sub">
                  {installPrompt
                    ? "Add Laundry Shop Tracker to your Home Screen for quick access to your laundry status."
                    : "Tap Share → Add to Home Screen to install this app on your iPhone."}
                </div>
              </div>
              <div className="install-banner-actions">
                {installPrompt ? (
                  <Button size="sm" onClick={onInstallClick}>
                    Install
                  </Button>
                ) : null}
                <button
                  className="icon-btn"
                  onClick={() => setDismissedInstall(true)}
                  aria-label="Dismiss install banner"
                >
                  <Icon name="x" size={16} />
                </button>
              </div>
            </div>
          ) : null}

          {result ? (
            <div className="stack">
              {result.is_ready_for_pickup ? (
                <div className="result-banner ready">
                  <Icon name="check" size={19} />
                  Your laundry is ready for pickup!
                </div>
              ) : (
                <div className="result-banner info">
                  <Icon name="info" size={18} />
                  Current status: {result.status_display}
                </div>
              )}

              <div className="card">
                <div className="card-header">
                  <div className="card-title">Laundry {result.order_number}</div>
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
                  <div className="card-title">Laundry timeline</div>
                </div>
                <div className="card-body">
                  <Timeline entries={result.timeline} />
                </div>
              </div>

              <div style={{ textAlign: "center" }}>
                <Button variant="outline" onClick={reset}>
                  Scan Another QR
                </Button>
              </div>
            </div>
          ) : (
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Track your laundry</div>
                  <div className="card-sub">Scan the QR code on your receipt to view live status.</div>
                </div>
              </div>
              <div className="card-body">
                {error ? (
                  <div style={{ marginBottom: 16 }}>
                    <Alert variant="error">{error}</Alert>
                  </div>
                ) : null}
                {submitting ? <EmptyState icon="search" title="Loading tracking info…" sub="Please wait." /> : null}
                {!scanning ? (
                  <div style={{ textAlign: "center", padding: "16px 0" }}>
                    <Button onClick={() => { setCameraError(null); setScanning(true); }}>
                      <Icon name="qr" size={16} />
                      Start Camera / Scan QR Code
                    </Button>
                    <p style={{ color: "var(--text-3)", fontSize: 13, marginTop: 12 }}>
                      Allow camera access when prompted. If blocked, enable it in your browser settings.
                    </p>
                  </div>
                ) : (
                  <div>
                    {cameraError ? (
                      <Alert variant="error">{cameraError}</Alert>
                    ) : (
                      <div style={{ maxWidth: 360, margin: "0 auto" }}>
                        <Scanner
                          onScan={(detected) => {
                            const value = detected?.[0]?.rawValue;
                            if (value) handleScan(value);
                          }}
                          onError={(err: unknown) => {
                            setCameraError(err instanceof Error ? err.message : "Camera unavailable.");
                          }}
                          constraints={{ facingMode: "environment" }}
                        />
                      </div>
                    )}
                    <div style={{ textAlign: "center", marginTop: 12 }}>
                      <Button variant="ghost" onClick={() => setScanning(false)}>
                        Stop Camera
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          {!result && !error && !submitting ? (
            <div style={{ marginTop: 14 }}>
              <EmptyState
                icon="pin"
                title="Check your laundry status anytime"
                sub="Scan the QR code on your receipt to see live progress, balance, and pickup readiness."
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
