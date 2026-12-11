"use client";

import { Check, FileText, MessageSquarePlus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, EmptyState, ErrorState, Skeleton } from "@/components/ui";
import { useCreateConversation, useDocuments } from "@/features/hooks";
import { errorMessage } from "@/lib/api";

function NewChat() {
  const router = useRouter();
  const preselected = useSearchParams().get("doc");
  const [selected, setSelected] = useState<string[]>(preselected ? [preselected] : []);
  const docs = useDocuments({ page: 1, pageSize: 100, status: "READY" });
  const create = useCreateConversation();

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="animate-fade-up mb-6 flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-500/30"><MessageSquarePlus className="h-6 w-6" aria-hidden /></span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Start a conversation</h1>
          <p className="mt-1 text-sm text-neutral-500">Choose which documents the assistant may use. Answers only come from these.</p>
        </div>
      </div>
      {docs.isPending ? (
        <div className="space-y-2"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
      ) : docs.isError ? (
        <ErrorState message={errorMessage(docs.error)} onRetry={() => void docs.refetch()} />
      ) : docs.data.data.length === 0 ? (
        <EmptyState icon={<FileText className="h-8 w-8" />} title="No ready documents" description="Upload a PDF and wait for it to finish processing." action={<Link href="/documents"><Button>Go to documents</Button></Link>} />
      ) : (
        <fieldset>
          <legend className="sr-only">Documents</legend>
          <ul className="stagger space-y-2.5">
            {docs.data.data.map((d) => (
              <li key={d.id}>
                <label className="analyze-card flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-neutral-200 bg-surface px-4 py-3 text-sm shadow-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                  <input type="checkbox" checked={selected.includes(d.id)} onChange={() => toggle(d.id)} className="peer sr-only" />
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 border-neutral-300 text-transparent transition-colors peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500" aria-hidden><Check className="h-4 w-4" /></span>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-500/15 text-brand-700"><FileText className="h-4 w-4" aria-hidden /></span>
                  <span className="min-w-0 truncate font-medium">{d.title}</span>
                </label>
              </li>
            ))}
          </ul>
          <Button className="mt-6 w-full py-3 sm:w-auto" disabled={selected.length === 0} loading={create.isPending} onClick={() => create.mutate(selected, { onSuccess: (c) => router.push(`/chat/${c.id}`) })}>
            {selected.length ? `Start chat with ${selected.length} document${selected.length === 1 ? "" : "s"}` : "Select a document to start"}
          </Button>
          {create.isError && <p role="alert" className="mt-2 text-sm text-red-600">{errorMessage(create.error)}</p>}
        </fieldset>
      )}
    </div>
  );
}

export default function NewChatPage() {
  return <Suspense><NewChat /></Suspense>;
}
