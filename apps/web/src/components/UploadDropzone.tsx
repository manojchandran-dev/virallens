"use client";

import clsx from "clsx";
import { UploadCloud } from "lucide-react";
import { useRef, useState } from "react";
import { useUploadDocument } from "@/features/hooks";
import { errorMessage } from "@/lib/api";

const MAX_MB = 25;

/** Used for new documents (no documentId) and for uploading a new version of an existing one. */
export function UploadDropzone({ documentId, label }: { documentId?: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const upload = useUploadDocument(documentId);

  const submit = (file: File | undefined) => {
    setLocalError(null);
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf")) return setLocalError("Only PDF files are supported.");
    if (file.size > MAX_MB * 1024 * 1024) return setLocalError(`File is larger than ${MAX_MB} MB.`);
    upload.mutate(file);
  };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); submit(e.dataTransfer.files[0]); }}
        className={clsx("flex flex-col items-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors", drag ? "border-brand-500 bg-brand-50" : "border-neutral-300 bg-surface")}
      >
        <UploadCloud className="mb-2 h-7 w-7 text-neutral-400" aria-hidden />
        <p className="text-sm font-medium">{upload.isPending ? "Uploading…" : (label ?? "Drag a PDF here, or")}</p>
        <button type="button" onClick={() => input.current?.click()} disabled={upload.isPending} className="mt-1 text-sm font-medium text-brand-700 hover:underline disabled:opacity-50">
          browse files
        </button>
        <p className="mt-1 text-xs text-neutral-500">PDF only, up to {MAX_MB} MB</p>
        <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="Choose PDF file" onChange={(e) => { submit(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <div aria-live="polite" className="mt-2 text-sm">
        {(localError || upload.isError) && <p role="alert" className="text-red-600">{localError ?? errorMessage(upload.error)}</p>}
        {upload.isSuccess && <p className="text-emerald-700">Uploaded. Processing has started.</p>}
      </div>
    </div>
  );
}
