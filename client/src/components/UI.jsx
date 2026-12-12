import { useEffect } from "react";
import { AlertCircle, AlertTriangle, ChevronLeft, ChevronRight, LoaderCircle, RefreshCcw, X } from "lucide-react";

export function Button({ children, variant = "primary", size = "md", loading, className = "", ...props }) {
  return (
    <button
      className={`btn btn-${variant} btn-${size} ${className}`.trim()}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading && <LoaderCircle className="spin" size={16} />}
      {children}
    </button>
  );
}

export function Input({ label, error, hint, className = "", ...props }) {
  return (
    <label className={`field ${className}`.trim()}>
      {label && <span className="field-label">{label}</span>}
      <input {...props} className={`input ${error ? "input-error" : ""}`} />
      {error && <span className="field-error">{error}</span>}
      {!error && hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Textarea({ label, error, hint, rows = 3, className = "", ...props }) {
  return (
    <label className={`field ${className}`.trim()}>
      {label && <span className="field-label">{label}</span>}
      <textarea rows={rows} {...props} className={`input textarea ${error ? "input-error" : ""}`} />
      {error && <span className="field-error">{error}</span>}
      {!error && hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Select({ label, error, children, className = "", ...props }) {
  return (
    <label className={`field ${className}`.trim()}>
      {label && <span className="field-label">{label}</span>}
      <select {...props} className={`input ${error ? "input-error" : ""}`}>
        {children}
      </select>
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function Card({ children, className = "" }) {
  return <section className={`card ${className}`.trim()}>{children}</section>;
}

export function StatusBadge({ status }) {
  const normalized = String(status || "unknown").toLowerCase();
  return <span className={`badge badge-${normalized}`}>{normalized.replaceAll("_", " ")}</span>;
}

export function Loading({ label = "Loading..." }) {
  return (
    <div className="loading-state" role="status">
      <LoaderCircle className="spin" size={22} />
      <span>{label}</span>
    </div>
  );
}

export function CardSkeletonGrid({ count = 6 }) {
  return (
    <div className="record-grid" aria-busy="true" aria-label="Loading records">
      {Array.from({ length: count }).map((_, index) => (
        <div className="card record-card skeleton-card" key={index}>
          <div className="skeleton skeleton-pill" />
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line short" />
          <div className="skeleton skeleton-link" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }) {
  return (
    <div className="admin-table-wrap skeleton-table" aria-busy="true" aria-label="Loading table">
      {Array.from({ length: rows }).map((_, index) => (
        <div className="skeleton-row" key={index}>
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-pill" />
          <div className="skeleton skeleton-line short" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  const fieldErrors = Array.isArray(error?.errors) ? error.errors : [];
  return (
    <div className="error-state" role="alert">
      <AlertCircle size={22} />
      <div>
        <strong>Could not complete the request</strong>
        <p>{error?.message || "An unexpected error occurred."}</p>
        {fieldErrors.length > 0 && (
          <ul className="error-list">
            {fieldErrors.map((item, index) => (
              <li key={index}>
                {item.field ? `${item.field}: ` : ""}
                {item.message}
              </li>
            ))}
          </ul>
        )}
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          <RefreshCcw size={16} /> Retry
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="empty-state">
      {Icon && (
        <div className="empty-icon">
          <Icon size={22} />
        </div>
      )}
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function Pagination({ page, pages, total, onPageChange }) {
  if (!pages || pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        <ChevronLeft size={15} /> Previous
      </Button>
      <span>
        Page {page} of {pages}
        {typeof total === "number" ? ` (${total} records)` : ""}
      </span>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
        Next <ChevronRight size={15} />
      </Button>
    </nav>
  );
}

export function Modal({ title, subtitle, onClose, wide = false, children }) {
  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className={`modal ${wide ? "admin-modal" : ""}`} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-head">
          <div>
            <h2 id="modal-title">{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          {onClose && (
            <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}>
              <X size={18} />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  confirmVariant = "danger",
  loading = false,
  onCancel,
  onConfirm,
}) {
  return (
    <Modal title={title} onClose={onCancel}>
      <p>{message}</p>
      <div className="button-row modal-actions">
        <Button variant="secondary" type="button" onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button variant={confirmVariant} type="button" loading={loading} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function MedicalDisclaimer({
  title = "Educational information only",
  text = "This platform organizes reviewed medical knowledge for educational exploration. It does not diagnose conditions, calculate disease probability, prescribe treatments, or replace professional medical advice. Seek urgent or emergency care immediately for severe or life-threatening symptoms.",
}) {
  return (
    <div className="medical-notice" role="note">
      <AlertTriangle size={18} />
      <div>
        <strong>{title}.</strong> {text}
      </div>
    </div>
  );
}
