"use client";

import clsx from "clsx";
import { FileUp, Loader2, UploadCloud } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { useUploadDocument } from "@/features/hooks";
import { errorMessage } from "@/lib/api";

const MAX_MB = 50;
const STEPS = ["Upload", "Process & index", "Chat with citations"];

/** Used for new documents (no documentId) and for uploading a new version of an existing one. */
export function UploadDropzone({ documentId, label, compact }: { documentId?: string; label?: string; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [drag, setDrag] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const upload = useUploadDocument(documentId);

  const submit = (file: File | undefined) => {
    setLocalError(null);
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf")) return setLocalError("Only PDF files are supported.");
    if (file.size > MAX_MB * 1024 * 1024) return setLocalError(`File is larger than ${MAX_MB} MB.`);
    upload.mutate(file, {
      onSuccess: () => toast.success(documentId ? "New version uploaded. Processing has started." : "Uploaded. Processing has started."),
      onError: (e) => toast.error(errorMessage(e)),
    });
  };

  // Ctrl/Cmd+V with a copied PDF file (e.g. copied in Explorer/Finder) uploads it, anywhere on the page except text fields.
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const file = Array.from(e.clipboardData?.files ?? [])[0];
      if (!file) return;
      e.preventDefault();
      submitRef.current(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  return (
    <div>
      <div
        onClick={(e) => { if (!(e.target as HTMLElement).closest("button") && !upload.isPending) input.current?.click(); }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); submit(e.dataTransfer.files[0]); }}
        className={clsx(
          "group relative flex cursor-pointer flex-col items-center overflow-hidden rounded-2xl border-2 border-dashed text-center transition-all duration-200",
          compact ? "px-6 py-6" : "px-6 py-10",
          drag ? "scale-[1.01] border-brand-500 bg-brand-50 shadow-lg shadow-brand-500/20" : "border-neutral-300 bg-surface hover:border-brand-500/70",
        )}
      >
        <div className="pattern-dots pointer-events-none absolute inset-0 opacity-60" aria-hidden />
        <span className={clsx("relative mb-3 flex items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-indigo-700 text-white shadow-lg shadow-brand-500/30 transition-transform duration-200 group-hover:scale-105", compact ? "h-11 w-11" : "h-14 w-14", !upload.isPending && "auth-float")}>
          {upload.isPending ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : drag ? <FileUp className="h-6 w-6" aria-hidden /> : <UploadCloud className="h-6 w-6" aria-hidden />}
        </span>
        <p className="relative text-base font-semibold">{upload.isPending ? "Uploading…" : drag ? "Drop to upload" : (label ?? <><span className="sm:hidden">Tap to upload a PDF</span><span className="hidden sm:inline">Drag &amp; drop a PDF here</span></>)}</p>
        <p className="relative mt-1 text-sm text-neutral-500">
          or{" "}
          <button type="button" onClick={() => input.current?.click()} disabled={upload.isPending} className="font-medium text-brand-700 hover:underline disabled:opacity-50">browse files</button>
          <span className="hidden sm:inline">{" "}· or paste with <kbd className="rounded border border-neutral-300 bg-neutral-50 px-1.5 py-0.5 font-sans text-[11px] font-medium text-neutral-600">Ctrl</kbd> + <kbd className="rounded border border-neutral-300 bg-neutral-50 px-1.5 py-0.5 font-sans text-[11px] font-medium text-neutral-600">V</kbd></span> · PDF only, up to {MAX_MB} MB
        </p>
        {!compact && (
          <ol className="relative mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-neutral-500">
            {STEPS.map((s, i) => (
              <li key={s} className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-50 text-[11px] font-semibold text-brand-700">{i + 1}</span>{s}
                {i < STEPS.length - 1 && <span className="mx-1 text-neutral-300" aria-hidden>→</span>}
              </li>
            ))}
          </ol>
        )}
        {upload.isPending && <div className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-brand-100" aria-hidden><div className="auth-progress h-full w-1/3 bg-gradient-to-r from-brand-500 to-cyan-400" /></div>}
        <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="Choose PDF file" onChange={(e) => { submit(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <div aria-live="polite" className="mt-2 text-sm">
        {(localError || upload.isError) && <p role="alert" className="text-red-600">{localError ?? errorMessage(upload.error)}</p>}
      </div>
    </div>
  );
}
