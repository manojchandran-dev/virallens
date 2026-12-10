"use client";

import { ChevronLeft, ChevronRight, FileText, MessageSquare, Search } from "lucide-react";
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

  return (
    <div className="mx-auto max-w-5xl p-6 lg:p-8">
      <PageHeader title="Documents" description="Upload, manage and chat with your PDFs." />
      <UploadDropzone />

      <div className="mb-3 mt-8 flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-neutral-400" aria-hidden />
          <input aria-label="Search documents" placeholder="Search by name" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="rounded-lg border border-neutral-300 bg-surface py-2 pl-8 pr-3 text-sm" />
        </div>
        <div role="group" aria-label="Filter by status" className="flex gap-1">
          {FILTERS.map(([value, label]) => (
            <button key={label} aria-pressed={status === value} onClick={() => { setStatus(value); setPage(1); }} className={`rounded-full px-3 py-1 text-xs font-medium ${status === value ? "bg-brand-600 text-white" : "bg-surface text-neutral-600 ring-1 ring-neutral-300 hover:bg-neutral-50"}`}>{label}</button>
          ))}
        </div>
      </div>

      <Card>
        {docs.isPending ? (
          <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : docs.isError ? (
          <ErrorState message={errorMessage(docs.error)} onRetry={() => void docs.refetch()} />
        ) : docs.data.data.length === 0 ? (
          <EmptyState icon={<FileText className="h-8 w-8" />} title={search || status ? "No matching documents" : "No documents yet"} description={search || status ? "Try a different search or filter." : "Upload a PDF above to get started."} />
        ) : (
          <ul className="divide-y divide-neutral-100">
            {docs.data.data.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-neutral-50">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-500"><FileText className="h-4 w-4" aria-hidden /></span>
                <Link href={`/documents/${d.id}`} className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium hover:underline">{d.title}</p>
                  <p className="text-xs text-neutral-500">
                    {d.latestVersion ? `v${d.latestVersion.versionNumber} · ${formatBytes(d.latestVersion.sizeBytes)} · ` : ""}{formatDate(d.createdAt)}
                    {d.pendingVersion && <span className="ml-2 text-amber-700">New version: {d.pendingVersion.status.toLowerCase()}</span>}
                  </p>
                </Link>
                <StatusBadge status={d.status} />
                {d.status === "READY" && (
                  <Link href={`/chat?doc=${d.id}`} className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100" aria-label={`Chat with ${d.title}`}><MessageSquare className="h-4 w-4" /></Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {docs.data && docs.data.pagination.totalPages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm text-neutral-600">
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
