"use client";

import clsx from "clsx";
import { ChevronLeft, ChevronRight, FileText, MessageSquare, Search, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, StatusBadge } from "@/components/ui";
import { UploadDropzone } from "@/components/UploadDropzone";
import { useDocuments } from "@/features/hooks";
import { errorMessage } from "@/lib/api";
import { formatBytes, formatDate } from "@/lib/format";

const PAGE_SIZE = 10;
const FILTERS = [["", "All"], ["READY", "Ready"], ["PROCESSING", "Processing"], ["FAILED", "Failed"]] as const;

export default function DocumentsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const docs = useDocuments({ page, pageSize: PAGE_SIZE, search: search || undefined, status: status || undefined });
  const total = docs.data?.pagination.total;

  return (
    <div className="mx-auto max-w-5xl p-6 lg:p-8">
      <PageHeader
        title="Documents"
        description="Upload, manage and chat with your PDFs. Only you can see them."
        actions={typeof total === "number" && !search && !status ? <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">{total} document{total === 1 ? "" : "s"}</span> : undefined}
      />
      <UploadDropzone />

      <div className="mb-4 mt-9 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Your library</h2>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" aria-hidden />
            <input aria-label="Search documents" placeholder="Search by name" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-52 rounded-xl border border-neutral-300 bg-surface py-2 pl-9 pr-8 text-sm shadow-sm transition-all focus:w-64 focus:border-brand-500" />
            {search && <button aria-label="Clear search" onClick={() => { setSearch(""); setPage(1); }} className="absolute right-2 top-2 rounded p-0.5 text-neutral-400 hover:text-neutral-700"><X className="h-4 w-4" /></button>}
          </div>
          <div role="group" aria-label="Filter by status" className="flex rounded-xl bg-neutral-100 p-1">
            {FILTERS.map(([value, label]) => (
              <button key={label} aria-pressed={status === value} onClick={() => { setStatus(value); setPage(1); }} className={clsx("rounded-lg px-3 py-1 text-xs font-medium transition-all", status === value ? "bg-surface text-brand-700 shadow-sm" : "text-neutral-600 hover:text-neutral-900")}>{label}</button>
            ))}
          </div>
        </div>
      </div>

      {docs.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : docs.isError ? (
        <Card><ErrorState message={errorMessage(docs.error)} onRetry={() => void docs.refetch()} /></Card>
      ) : docs.data.data.length === 0 ? (
        <Card><EmptyState icon={<FileText className="h-10 w-10" />} title={search || status ? "No matching documents" : "No documents yet"} description={search || status ? "Try a different search or filter." : "Drop a PDF in the box above to get started. It stays private to your account."} /></Card>
      ) : (
        <ul className="stagger grid gap-3 sm:grid-cols-2">
          {docs.data.data.map((d) => (
            <li key={d.id} className="analyze-card group flex flex-col rounded-2xl border border-neutral-200 bg-surface p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-700"><FileText className="h-5 w-5" aria-hidden /></span>
                <Link href={`/documents/${d.id}`} className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold group-hover:text-brand-700">{d.title}</p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {d.latestVersion ? `v${d.latestVersion.versionNumber} · ${formatBytes(d.latestVersion.sizeBytes)} · ` : ""}{formatDate(d.createdAt)}
                  </p>
                </Link>
                <StatusBadge status={d.status} />
              </div>
              {d.pendingVersion && <p className="mt-2 rounded-lg bg-brand-50 px-2.5 py-1 text-xs text-brand-700">New version: {d.pendingVersion.status.toLowerCase()}</p>}
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-neutral-100 pt-3">
                <Link href={`/documents/${d.id}`} className="text-xs font-medium text-neutral-500 hover:text-neutral-900">Details &amp; versions</Link>
                {d.status === "READY" ? (
                  <Link href={`/chat?doc=${d.id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-brand-700" aria-label={`Chat with ${d.title}`}><MessageSquare className="h-3.5 w-3.5" aria-hidden />Chat</Link>
                ) : (
                  <span className="text-xs text-neutral-400">{d.status === "FAILED" ? "Processing failed" : "Preparing…"}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {docs.data && docs.data.pagination.totalPages > 1 && (
        <nav aria-label="Pagination" className="mt-5 flex items-center justify-between text-sm text-neutral-600">
          <span>Page {docs.data.pagination.page} of {docs.data.pagination.totalPages} · {docs.data.pagination.total} documents</span>
          <div className="flex gap-2">
            <button aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-neutral-300 bg-surface p-2 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
            <button aria-label="Next page" disabled={page >= docs.data.pagination.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-neutral-300 bg-surface p-2 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </nav>
      )}
    </div>
  );
}
