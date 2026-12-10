"use client";

import { FileText, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, StatusBadge } from "@/components/ui";
import { UploadDropzone } from "@/components/UploadDropzone";
import { useDocumentStats } from "@/features/hooks";
import { errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";

export default function DashboardPage() {
  const stats = useDocumentStats();
  const tiles = [
    { label: "Total documents", value: stats.data?.total, icon: FileText, tone: "text-neutral-500" },
    { label: "Ready", value: stats.data?.ready, icon: CheckCircle2, tone: "text-emerald-600" },
    { label: "Processing", value: stats.data?.processing, icon: Loader2, tone: "text-amber-600" },
    { label: "Failed", value: stats.data?.failed, icon: AlertTriangle, tone: "text-red-600" },
  ];

  return (
    <div className="mx-auto max-w-5xl p-6">
      <PageHeader title="Dashboard" description="An overview of your document library." />
      {stats.isError ? (
        <Card><ErrorState message={errorMessage(stats.error)} onRetry={() => void stats.refetch()} /></Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {tiles.map(({ label, value, icon: Icon, tone }) => (
              <Card key={label} className="p-4">
                <div className="flex items-center justify-between text-sm text-neutral-500">{label}<Icon className={`h-4 w-4 ${tone}`} aria-hidden /></div>
                {value === undefined ? <Skeleton className="mt-3 h-8 w-12" /> : <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>}
              </Card>
            ))}
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <div className="border-b border-neutral-200 px-4 py-3 text-sm font-semibold">Recent uploads</div>
              {stats.isPending ? (
                <div className="space-y-3 p-4"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
              ) : stats.data.recent.length === 0 ? (
                <EmptyState icon={<FileText className="h-8 w-8" />} title="No documents yet" description="Upload your first PDF to start asking questions." />
              ) : (
                <ul className="divide-y divide-neutral-100">
                  {stats.data.recent.map((d) => (
                    <li key={d.id}>
                      <Link href={`/documents/${d.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-neutral-50">
                        <div className="min-w-0"><p className="truncate text-sm font-medium">{d.title}</p><p className="text-xs text-neutral-500">{formatDate(d.createdAt)}</p></div>
                        <StatusBadge status={d.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <div className="lg:col-span-2"><UploadDropzone /></div>
          </div>
        </>
      )}
    </div>
  );
}
