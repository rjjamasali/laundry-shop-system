import type { ReactNode } from "react";
import { Icon, type IconName } from "../Icon";

export function Alert({
  variant = "info",
  children,
}: {
  variant?: "error" | "success" | "info";
  children: ReactNode;
}) {
  const icon: IconName = variant === "error" ? "alert" : variant === "success" ? "check" : "info";
  return (
    <div className={`alert alert-${variant}`}>
      <Icon name={icon} size={16} />
      <span>{children}</span>
    </div>
  );
}

export function Loading({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="loading-center">
      <span className="spinner" />
      {label}
    </div>
  );
}

export function EmptyState({
  icon = "inbox",
  title,
  sub,
}: {
  icon?: IconName;
  title: string;
  sub?: string;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={34} />
      </span>
      <div className="empty-title">{title}</div>
      {sub ? <div className="empty-sub">{sub}</div> : null}
    </div>
  );
}
