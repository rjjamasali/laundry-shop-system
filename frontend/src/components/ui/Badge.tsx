const BADGE_CLASS: Record<string, string> = {
  Received: "badge-blue",
  Processing: "badge-amber",
  Ready: "badge-green",
  Claimed: "badge-gray",
  Unpaid: "badge-red",
  Partial: "badge-amber",
  Paid: "badge-green",
  completed: "badge-green",
  voided: "badge-gray",
  admin: "badge-indigo",
  staff: "badge-blue",
  customer: "badge-gray",
};

export function StatusBadge({
  value,
  display,
}: {
  value: string;
  display?: string;
}) {
  return (
    <span className={`badge ${BADGE_CLASS[value] ?? "badge-gray"}`}>
      {display ?? value}
    </span>
  );
}

export function Money({ value, muted }: { value: string; muted?: boolean }) {
  const n = Number(value ?? 0);
  return (
    <span
      className={muted ? "cell-sub" : "cell-strong"}
      style={{ fontVariantNumeric: "tabular-nums" }}
    >
      ₱{(Number.isFinite(n) ? n : 0).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}
    </span>
  );
}
