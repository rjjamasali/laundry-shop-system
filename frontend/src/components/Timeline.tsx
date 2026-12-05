import { fmtDateTime } from "../utils/format";
import { EmptyState } from "./ui/Feedback";

export interface TimelineEntry {
  from_status: string;
  from_status_display: string;
  to_status_display: string;
  note: string;
  created_at: string;
  changed_by_name?: string | null;
}

export function Timeline({ entries }: { entries: TimelineEntry[] }) {
  if (entries.length === 0) {
    return <EmptyState icon="clock" title="No activity recorded yet" />;
  }
  return (
    <div className="timeline">
      {entries.map((entry, index) => {
        const created = entry.from_status === "";
        return (
          <div key={index} className={`timeline-item${created ? " muted" : ""}`}>
            <div className="timeline-dot" />
            <div className="timeline-title">
              {created
                ? "Order created"
                : `${entry.from_status_display} → ${entry.to_status_display}`}
            </div>
            {entry.changed_by_name ? (
              <div className="timeline-meta">by {entry.changed_by_name}</div>
            ) : null}
            <div className="timeline-meta">{fmtDateTime(entry.created_at)}</div>
            {!created && entry.note ? (
              <div className="timeline-note">{entry.note}</div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
