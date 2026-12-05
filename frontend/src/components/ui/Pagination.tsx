import { Icon } from "../Icon";

function pageNumbers(current: number, total: number): (number | "…")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const out: (number | "…")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) out.push("…");
  for (let i = start; i <= end; i++) out.push(i);
  if (end < total - 1) out.push("…");
  out.push(total);
  return out;
}

export function Pagination({
  page,
  pageSize,
  count,
  onPage,
}: {
  page: number;
  pageSize: number;
  count: number;
  onPage: (page: number) => void;
}) {
  if (count === 0) return null;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  return (
    <div className="pagination">
      <div className="pagination-info">
        Showing {from}–{to} of {count} {count === 1 ? "item" : "items"}
      </div>
      <div className="pagination-controls">
        <button
          className="page-btn"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          aria-label="Previous page"
        >
          <Icon name="chevron-left" size={15} />
        </button>
        {pageNumbers(page, totalPages).map((entry, i) =>
          entry === "…" ? (
            <span key={`gap-${i}`} className="pagination-info">
              …
            </span>
          ) : (
            <button
              key={entry}
              className={`page-btn${entry === page ? " active" : ""}`}
              onClick={() => onPage(entry)}
            >
              {entry}
            </button>
          )
        )}
        <button
          className="page-btn"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
          aria-label="Next page"
        >
          <Icon name="chevron-right" size={15} />
        </button>
      </div>
    </div>
  );
}
