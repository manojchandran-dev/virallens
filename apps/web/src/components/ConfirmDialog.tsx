"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui";

/** Small accessible confirmation modal (Esc / backdrop click cancels, focus starts on Cancel). */
export function ConfirmDialog({
  open, title, description, confirmLabel, busyLabel = "Working…", destructive, busy, onConfirm, onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  busyLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc" className="animate-fade-up w-full max-w-sm rounded-2xl border border-neutral-200 bg-surface p-6 shadow-xl">
        <h2 id="confirm-title" className="text-base font-semibold">{title}</h2>
        <p id="confirm-desc" className="mt-1.5 text-sm text-neutral-600">{description}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-medium hover:bg-neutral-100">Cancel</button>
          <Button variant={destructive ? "danger" : "primary"} onClick={onConfirm} loading={busy}>{busy ? busyLabel : confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}
