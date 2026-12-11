"use client";

import clsx from "clsx";
import { CheckCircle2, Clock, FileUp, Loader2, UploadCloud, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { useUploadDocument } from "@/features/hooks";
import { errorMessage } from "@/lib/api";

const MAX_MB = 50;
const MAX_FILES = 50;
const CONCURRENCY = 3;
const STEPS = ["Upload", "Process & index", "Chat with citations"];

type Item = { id: number; name: string; size: number; state: "waiting" | "uploading" | "done" | "error"; error?: string };
let nextId = 1;

const fmtSize = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Used for new documents (several at once, uploaded 3 at a time) and for a new version of an existing one (single file). */
export function UploadDropzone({ documentId, label, compact }: { documentId?: string; label?: string; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [drag, setDrag] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const upload = useUploadDocument(documentId);
  const multi = !documentId;
  const running = items.some((i) => i.state === "waiting" || i.state === "uploading");
  const patch = (id: number, p: Partial<Item>) => setItems((l) => l.map((i) => (i.id === id ? { ...i, ...p } : i)));

  const submit = (list: File[]) => {
    setLocalError(null);
    if (list.length === 0) return;
    let files = multi ? list : list.slice(0, 1);
    if (files.length > MAX_FILES) {
      setLocalError(`Only the first ${MAX_FILES} files were added.`);
      files = files.slice(0, MAX_FILES);
    }
    const queue: { item: Item; file: File }[] = [];
    const rejected: Item[] = [];
    for (const f of files) {
      const item: Item = { id: nextId++, name: f.name, size: f.size, state: "waiting" };
      if (!/\.pdf$/i.test(f.name) || (f.type && f.type !== "application/pdf")) rejected.push({ ...item, state: "error", error: "Only PDF files are supported." });
      else if (f.size > MAX_MB * 1024 * 1024) rejected.push({ ...item, state: "error", error: `Larger than ${MAX_MB} MB.` });
      else queue.push({ item, file: f });
    }
    const added = [...queue.map((q) => q.item), ...rejected]; // snapshot: workers drain `queue` before React runs the updater
    setItems((l) => [...l.filter((i) => i.state === "waiting" || i.state === "uploading"), ...added]);
    const total = queue.length;
    if (total === 0) return;

    let ok = 0;
    let failed = 0;
    const worker = async () => {
      for (let q = queue.shift(); q; q = queue.shift()) {
        patch(q.item.id, { state: "uploading" });
        try {
          await upload.mutateAsync(q.file);
          ok++;
          patch(q.item.id, { state: "done" });
        } catch (e) {
          failed++;
          patch(q.item.id, { state: "error", error: errorMessage(e) });
        }
      }
    };
    void Promise.all(Array.from({ length: Math.min(CONCURRENCY, total) }, worker)).then(() => {
      if (failed === 0) toast.success(documentId ? "New version uploaded. Processing has started." : total === 1 ? "Uploaded. Processing has started." : `${ok} documents uploaded. Processing has started.`);
      else toast.error(`${ok} uploaded, ${failed} failed. See the list for details.`);
    });
  };

  // Ctrl/Cmd+V with copied PDF files (e.g. copied in Explorer/Finder) uploads them, anywhere on the page except text fields.
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length === 0) return;
      e.preventDefault();
      submitRef.current(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const done = items.filter((i) => i.state === "done").length;
  const failedCount = items.filter((i) => i.state === "error").length;
  const pct = items.length ? Math.round(((done + failedCount) / items.length) * 100) : 0;
  const kbd = "rounded border border-neutral-300 bg-neutral-50 px-1.5 py-0.5 font-sans text-[11px] font-medium text-neutral-600";

  return (
    <div>
      <div
        onClick={(e) => { if (!(e.target as HTMLElement).closest("button") && !running) input.current?.click(); }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); submit(Array.from(e.dataTransfer.files)); }}
        className={clsx(
          "group relative flex cursor-pointer flex-col items-center overflow-hidden rounded-2xl border-2 border-dashed text-center transition-all duration-200",
          compact ? "px-6 py-6" : "px-6 py-10",
          drag ? "scale-[1.01] border-brand-500 bg-brand-50 shadow-lg shadow-brand-500/20" : "border-neutral-300 bg-surface hover:border-brand-500/70",
        )}
      >
        <div className="pattern-dots pointer-events-none absolute inset-0 opacity-60" aria-hidden />
        <span className={clsx("relative mb-3 flex items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-500/30 transition-transform duration-200 group-hover:scale-105", compact ? "h-11 w-11" : "h-14 w-14", !running && "auth-float")}>
          {running ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : drag ? <FileUp className="h-6 w-6" aria-hidden /> : <UploadCloud className="h-6 w-6" aria-hidden />}
        </span>
        <p className="relative text-base font-semibold">
          {running ? `Uploading ${done + failedCount} of ${items.length}…` : drag ? "Drop to upload" : (label ?? (multi
            ? <><span className="sm:hidden">Tap to upload PDFs</span><span className="hidden sm:inline">Drag &amp; drop PDFs here</span></>
            : <><span className="sm:hidden">Tap to upload a PDF</span><span className="hidden sm:inline">Drag &amp; drop a PDF here</span></>))}
        </p>
        <p className="relative mt-1 text-sm text-neutral-500">
          or{" "}
          <button type="button" onClick={() => input.current?.click()} disabled={running} className="font-medium text-brand-700 hover:underline disabled:opacity-50">browse files</button>
          <span className="hidden sm:inline">{" "}· or paste with <kbd className={kbd}>Ctrl</kbd> + <kbd className={kbd}>V</kbd></span> · PDF only · up to {MAX_MB} MB each{multi ? ` · ${MAX_FILES} files at once` : ""}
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
        {running && <div className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-brand-100" aria-hidden><div className="auth-progress h-full w-1/3 bg-gradient-to-r from-brand-500 to-brand-700" /></div>}
        <input ref={input} type="file" multiple={multi} accept="application/pdf,.pdf" className="sr-only" aria-label="Choose PDF files" onChange={(e) => { submit(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      </div>
      <div aria-live="polite" className="mt-2 text-sm">
        {localError && <p role="alert" className="text-red-600">{localError}</p>}
      </div>
      {items.length > 0 && (
        <div className="animate-fade-up mt-3 overflow-hidden rounded-2xl border border-neutral-200 bg-surface shadow-sm">
          <div className="flex items-center gap-3 border-b border-neutral-100 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {running ? "Uploading…" : failedCount ? "Finished with errors" : "All uploaded"}
                <span className="ml-2 font-normal text-neutral-500">{done} of {items.length} done{failedCount ? ` · ${failedCount} failed` : ""}</span>
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-100"><div className="h-full rounded-full bg-brand-600 transition-all duration-300" style={{ width: `${pct}%` }} /></div>
            </div>
            {!running && <button onClick={() => setItems([])} className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100">Clear</button>}
          </div>
          <ul className="thin-scroll max-h-60 divide-y divide-neutral-100 overflow-y-auto">
            {items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="shrink-0">
                  {i.state === "done" ? <CheckCircle2 className="h-4 w-4 text-brand-600" aria-hidden /> : i.state === "error" ? <XCircle className="h-4 w-4 text-red-600" aria-hidden /> : i.state === "uploading" ? <Loader2 className="h-4 w-4 animate-spin text-brand-600" aria-hidden /> : <Clock className="h-4 w-4 text-neutral-400" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{i.name}</span>
                  {i.error && <span className="block truncate text-xs text-red-600">{i.error}</span>}
                </span>
                <span className="shrink-0 text-xs text-neutral-500">{i.state === "waiting" ? "Waiting" : fmtSize(i.size)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
