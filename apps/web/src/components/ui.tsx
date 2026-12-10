import clsx from "clsx";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { forwardRef, useState } from "react";

export function Button({
  variant = "primary",
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      data-loading={loading ? "true" : undefined}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "btn-shine bg-brand-600 text-white shadow-sm hover:bg-brand-700 hover:shadow-md active:scale-[0.98]",
        variant === "secondary" && "border border-neutral-300 bg-surface text-neutral-800 shadow-sm hover:bg-neutral-50",
        variant === "danger" && "bg-red-600 text-white hover:bg-red-700",
        variant === "ghost" && "text-neutral-600 hover:bg-neutral-100",
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export const Field = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }>(
  function Field({ label, error, hint, id, className, type, ...props }, ref) {
    const inputId = id ?? props.name;
    const isPassword = type === "password";
    const [shown, setShown] = useState(false);
    return (
      <div>
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-neutral-700">
          {label}
        </label>
        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            type={isPassword && shown ? "text" : type}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined}
            className={clsx(
              "w-full rounded-lg border bg-surface px-3 py-2.5 text-sm shadow-sm transition-colors placeholder:text-neutral-400 focus:border-brand-500",
              isPassword && "pr-10",
              error ? "border-red-500" : "border-neutral-300",
              className,
            )}
            {...props}
          />
          {isPassword && (
            <button type="button" onClick={() => setShown((v) => !v)} aria-label={shown ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-neutral-400 hover:text-neutral-700">
              {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}
        </div>
        {error ? (
          <p id={`${inputId}-err`} role="alert" className="mt-1 flex items-center gap-1 text-xs text-red-600"><AlertCircle className="h-3 w-3 shrink-0" aria-hidden />{error}</p>
        ) : hint ? (
          <p id={`${inputId}-hint`} className="mt-1 text-xs text-neutral-500">{hint}</p>
        ) : null}
      </div>
    );
  },
);

export const Card = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={clsx("rounded-xl border border-neutral-200 bg-surface shadow-sm", className)}>{children}</div>
);

const STATUS_STYLES: Record<string, string> = {
  READY: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  PROCESSING: "bg-amber-50 text-amber-700 ring-amber-600/20",
  UPLOADED: "bg-sky-50 text-sky-700 ring-sky-600/20",
  FAILED: "bg-red-50 text-red-700 ring-red-600/20",
  SUPERSEDED: "bg-neutral-100 text-neutral-600 ring-neutral-500/20",
  DELETING: "bg-neutral-100 text-neutral-600 ring-neutral-500/20",
};
const STATUS_LABEL: Record<string, string> = { UPLOADED: "Queued", PROCESSING: "Processing", READY: "Ready", FAILED: "Failed", SUPERSEDED: "Superseded", DELETING: "Deleting" };

export const StatusBadge = ({ status }: { status: string }) => (
  <span className={clsx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", STATUS_STYLES[status] ?? STATUS_STYLES.SUPERSEDED)}>
    {(status === "PROCESSING" || status === "UPLOADED") && <Loader2 className="mr-1 h-3 w-3 animate-spin" aria-hidden />}
    {STATUS_LABEL[status] ?? status}
  </span>
);

export const Spinner = ({ label = "Loading" }: { label?: string }) => (
  <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-neutral-500">
    <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> {label}…
  </div>
);

export const Skeleton = ({ className }: { className?: string }) => <div className={clsx("animate-pulse rounded-lg bg-neutral-200/70", className)} />;

export const EmptyState = ({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
    {icon && <div className="mb-3 text-neutral-400">{icon}</div>}
    <h3 className="text-sm font-semibold text-neutral-900">{title}</h3>
    {description && <p className="mt-1 max-w-sm text-sm text-neutral-500">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorState = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div role="alert" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
    <AlertCircle className="h-6 w-6 text-red-500" aria-hidden />
    <p className="text-sm text-neutral-700">{message}</p>
    {onRetry && (
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    )}
  </div>
);

export const PageHeader = ({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="mt-1 text-sm text-neutral-500">{description}</p>}
    </div>
    {actions}
  </div>
);
