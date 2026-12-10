"use client";

import { ExternalLink, MessageSquare } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, ErrorState, PageHeader, Skeleton, StatusBadge } from "@/components/ui";
import { UploadDropzone } from "@/components/UploadDropzone";
import { useDeleteDocument, useDocument, useRetryVersion } from "@/features/hooks";
import { ApiError, errorMessage, fileUrl } from "@/lib/api";
import { formatBytes, formatDate } from "@/lib/format";

export default function DocumentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const doc = useDocument(id);
  const del = useDeleteDocument();
  const retry = useRetryVersion(id);
  const [confirming, setConfirming] = useState(false);

  if (doc.isPending) return <div className="mx-auto max-w-4xl space-y-4 p-6"><Skeleton className="h-8 w-64" /><Skeleton className="h-40" /></div>;
  if (doc.isError) {
    const notFound = doc.error instanceof ApiError && doc.error.status === 404;
    return <div className="mx-auto max-w-4xl p-6"><Card><ErrorState message={notFound ? "This document doesn't exist or was deleted." : errorMessage(doc.error)} onRetry={notFound ? () => router.push("/documents") : () => void doc.refetch()} /></Card></div>;
  }

  const d = doc.data;
  const replaceBlocked = d.versions.some((v) => v.status === "UPLOADED" || v.status === "PROCESSING");

  return (
    <div className="mx-auto max-w-4xl p-6">
      <Link href="/documents" className="text-sm text-neutral-500 hover:text-neutral-900">← Documents</Link>
      <div className="mt-2">
        <PageHeader
          title={d.title}
          description={`Added ${formatDate(d.createdAt)}`}
          actions={
            <div className="flex items-center gap-2">
              <StatusBadge status={d.status} />
              {d.status === "READY" && <Link href={`/chat?doc=${d.id}`}><Button><MessageSquare className="h-4 w-4" aria-hidden />Chat</Button></Link>}
            </div>
          }
        />
      </div>

      <Card>
        <div className="border-b border-neutral-200 px-4 py-3 text-sm font-semibold">Versions</div>
        <ul className="divide-y divide-neutral-100">
          {d.versions.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">v{v.versionNumber} <span className="font-normal text-neutral-500">· {v.originalFilename}</span>{v.id === d.activeVersionId && <span className="ml-2 rounded bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">Active</span>}</p>
                <p className="text-xs text-neutral-500">{formatBytes(v.sizeBytes)}{v.pageCount ? ` · ${v.pageCount} pages` : ""} · {formatDate(v.createdAt)}</p>
                {v.errorMessage && <p role="alert" className="mt-1 text-xs text-red-600">{v.errorMessage}</p>}
              </div>
              <StatusBadge status={v.status} />
              {v.status === "FAILED" && <Button variant="secondary" loading={retry.isPending} onClick={() => retry.mutate(v.id)}>Retry</Button>}
              <a href={fileUrl(d.id, v.versionNumber)} target="_blank" rel="noopener noreferrer" className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100" aria-label={`Open v${v.versionNumber} PDF`}><ExternalLink className="h-4 w-4" /></a>
            </li>
          ))}
        </ul>
      </Card>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="mb-2 text-sm font-semibold">Upload a new version</h2>
          {replaceBlocked ? <Card className="p-4 text-sm text-neutral-500">A version is still processing. You can upload another once it finishes. The current active version keeps answering questions meanwhile.</Card> : <UploadDropzone documentId={d.id} label="Drop the updated PDF here, or" />}
        </div>
        <div>
          <h2 className="mb-2 text-sm font-semibold">Danger zone</h2>
          <Card className="p-4">
            <p className="mb-3 text-sm text-neutral-600">Deleting removes the file, extracted text and embeddings for every version. Chat history keeps messages but loses the quoted excerpts.</p>
            {confirming ? (
              <div className="flex gap-2">
                <Button variant="danger" loading={del.isPending} onClick={() => del.mutate(d.id, { onSuccess: () => router.replace("/documents") })}>Yes, delete permanently</Button>
                <Button variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button>
              </div>
            ) : <Button variant="secondary" onClick={() => setConfirming(true)}>Delete document</Button>}
            {del.isError && <p role="alert" className="mt-2 text-sm text-red-600">{errorMessage(del.error)}</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
