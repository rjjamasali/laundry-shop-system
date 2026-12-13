import type { ReactNode } from "react";
import { Icon } from "../Icon";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  variant,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  variant?: string;
}) {
  return (
    <div className={`auth-page${variant ? " " + variant : ""}`}>
      <div className="auth-brand">
        <div className="auth-brand-head">
          <div className="auth-brand-mark">
            <Icon name="wash" size={24} />
          </div>
          Laundry Shop
        </div>
        <div>
          <div className="auth-brand-tagline">
            Run your laundry shop with confidence.
          </div>
          <div className="auth-brand-sub">
            Laundries, payments, tracking, and reports — all in one place.
          </div>
        </div>
        <div className="auth-brand-foot">
          Laundry Shop Management &amp; Service Tracking System
        </div>
      </div>
      <div className="auth-form-col">
        <div className="auth-card">
          <div className="auth-card-title">{title}</div>
          <div className="auth-card-sub">{subtitle}</div>
          {children}
          {footer ? <div className="auth-alt">{footer}</div> : null}
        </div>
      </div>
    </div>
  );
}
