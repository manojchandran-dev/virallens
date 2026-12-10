"use client";

import clsx from "clsx";
import { AlertTriangle, ArrowRight, CheckCircle2, FileText, Loader2, MessageSquare } from "lucide-react";
import Link from "next/link";
import { Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatusBadge } from "@/components/ui";
import { UploadDropzone } from "@/components/UploadDropzone";
import { useDocumentStats, useMe } from "@/features/hooks";
import { errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";

export default function DashboardPage() {
  const stats = useDocumentStats();
  const me = useMe();
  const tiles = [
    { label: "Total documents", value: stats.data?.total, icon: FileText, chip: "bg-brand-50 text-brand-700" },
    { label: "Ready to chat", value: stats.data?.ready, icon: CheckCircle2, chip: "bg-emerald-50 text-emerald-700" },
    { label: "Processing", value: stats.data?.processing, icon: Loader2, chip: "bg-amber-50 text-amber-700" },
    { label: "Failed", value: stats.data?.failed, icon: AlertTriangle, chip: "bg-red-50 text-red-600" },
  ];

  return (
    <div className="mx-auto max-w-5xl p-6 lg:p-8">
      <PageHeader
        title={`Welcome${me.data ? `, ${me.data.name.split(" ")[0]}` : ""}`}
        description="An overview of your private document library."
        actions={stats.data && stats.data.ready > 0 ? <Link href="/chat"><Button><MessageSquare className="h-4 w-4" aria-hidden />Start chatting</Button></Link> : undefined}
      />
      {stats.isError ? (
        <Card><ErrorState message={errorMessage(stats.error)} onRetry={() => void stats.refetch()} /></Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {tiles.map(({ label, value, icon: Icon, chip }) => (
              <Card key={label} className="animate-fade-up p-4 transition-shadow hover:shadow-md">
                <span className={clsx("flex h-9 w-9 items-center justify-center rounded-lg", chip)}><Icon className="h-4.5 w-4.5" aria-hidden /></span>
                {value === undefined ? <Skeleton className="mt-3 h-8 w-12" /> : <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight">{value}</p>}
                <p className="mt-0.5 text-sm text-neutral-500">{label}</p>
              </Card>
            ))}
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <Card className="overflow-hidden lg:col-span-3">
              <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
                <span className="text-sm font-semibold">Recent uploads</span>
                <Link href="/documents" className="flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">View all <ArrowRight className="h-3 w-3" aria-hidden /></Link>
              </div>
              {stats.isPending ? (
                <div className="space-y-3 p-4"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
              ) : stats.data.recent.length === 0 ? (
                <EmptyState icon={<FileText className="h-8 w-8" />} title="No documents yet" description="Upload your first PDF to start asking questions." />
              ) : (
                <ul className="divide-y divide-neutral-100">
                  {stats.data.recent.map((d) => (
                    <li key={d.id}>
                      <Link href={`/documents/${d.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-neutral-50">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-500"><FileText className="h-4 w-4" aria-hidden /></span>
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{d.title}</p><p className="text-xs text-neutral-500">{formatDate(d.createdAt)}</p></div>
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
