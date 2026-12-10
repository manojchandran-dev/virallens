"use client";

import { FileText } from "lucide-react";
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
    <div className="mx-auto max-w-xl p-6">
      <h1 className="text-xl font-semibold tracking-tight">Start a conversation</h1>
      <p className="mb-5 mt-1 text-sm text-neutral-500">Choose which documents the assistant may use. Answers only come from these.</p>
      {docs.isPending ? (
        <div className="space-y-2"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
      ) : docs.isError ? (
        <ErrorState message={errorMessage(docs.error)} onRetry={() => void docs.refetch()} />
      ) : docs.data.data.length === 0 ? (
        <EmptyState icon={<FileText className="h-8 w-8" />} title="No ready documents" description="Upload a PDF and wait for it to finish processing." action={<Link href="/documents"><Button>Go to documents</Button></Link>} />
      ) : (
        <fieldset>
          <legend className="sr-only">Documents</legend>
          <ul className="space-y-2">
            {docs.data.data.map((d) => (
              <li key={d.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-neutral-200 bg-surface px-3 py-2.5 text-sm shadow-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                  <input type="checkbox" checked={selected.includes(d.id)} onChange={() => toggle(d.id)} className="h-4 w-4 accent-brand-600" />
                  <FileText className="h-4 w-4 text-neutral-400" aria-hidden />
                  <span className="truncate">{d.title}</span>
                </label>
              </li>
            ))}
          </ul>
          <Button className="mt-5" disabled={selected.length === 0} loading={create.isPending} onClick={() => create.mutate(selected, { onSuccess: (c) => router.push(`/chat/${c.id}`) })}>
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
