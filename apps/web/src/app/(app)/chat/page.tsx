"use client";

import { Check, ChevronUp, FileText, Layers } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { Thinking, UserBubble } from "@/components/chat/Thinking";
import { EmptyChat } from "@/components/chat/EmptyChat";
import { Button, EmptyState, ErrorState, Skeleton } from "@/components/ui";
import { useCreateConversation, useDocuments } from "@/features/hooks";
import { errorMessage } from "@/lib/api";
import { setPendingQuestion } from "@/lib/pendingQuestion";

/** "New chat": ask straight away. By default every ready document is searched; the scope can be narrowed. */
function NewChat() {
  const router = useRouter();
  const preselected = useSearchParams().get("doc");
  const docs = useDocuments({ page: 1, pageSize: 100, status: "READY" });
  const create = useCreateConversation();
  const [selected, setSelected] = useState<string[]>(preselected ? [preselected] : []); // [] = all documents
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState<string | null>(null);

  const ready = docs.data?.data ?? [];
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const scopeLabel = selected.length === 0 ? `All documents (${ready.length})` : `${selected.length} selected`;

  const start = async (question: string) => {
    setAsked(question);
    let c;
    try { c = await create.mutateAsync(selected); } catch (e) { setAsked(null); throw e; }
    setPendingQuestion(c.id, question);
    router.push(`/chat/${c.id}`);
  };

  if (docs.isPending) return <div className="space-y-3 p-6"><Skeleton className="h-16 w-2/3" /><Skeleton className="h-40" /></div>;
  if (docs.isError) return <ErrorState message={errorMessage(docs.error)} onRetry={() => void docs.refetch()} />;
  if (ready.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState icon={<FileText className="h-10 w-10" />} title="No documents to chat with yet" description="Upload a PDF and wait for it to finish processing, then ask anything about it." action={<Link href="/documents"><Button>Upload a document</Button></Link>} />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto p-5 lg:px-8">
        <div className="mx-auto w-full max-w-4xl">
          {asked ? <div className="space-y-5"><UserBubble text={asked} /><Thinking /></div> : <EmptyChat onPick={(p) => void start(p).catch(() => undefined)} disabled={create.isPending} />}
        </div>
      </div>

      <div className="mx-auto w-full max-w-4xl px-5 lg:px-8">
        {open && (
          <div className="animate-fade-up mb-2 max-h-56 overflow-y-auto rounded-2xl border border-neutral-200 bg-surface p-2 shadow-lg">
            <button onClick={() => setSelected([])} className={"flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-neutral-100 " + (selected.length === 0 ? "text-brand-700" : "")}>
              <span className={"flex h-5 w-5 items-center justify-center rounded-full border-2 " + (selected.length === 0 ? "border-brand-600 bg-brand-600 text-white" : "border-neutral-300 text-transparent")}><Check className="h-3 w-3" aria-hidden /></span>
              All documents
              <span className="ml-auto text-xs font-normal text-neutral-500">includes ones you add later</span>
            </button>
            <div className="my-1 border-t border-neutral-100" />
            {ready.map((d) => (
              <label key={d.id} className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-neutral-100">
                <input type="checkbox" checked={selected.includes(d.id)} onChange={() => toggle(d.id)} className="peer sr-only" />
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 border-neutral-300 text-transparent peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500" aria-hidden><Check className="h-3 w-3" /></span>
                <FileText className="h-4 w-4 shrink-0 text-neutral-500" aria-hidden />
                <span className="min-w-0 truncate">{d.title}</span>
              </label>
            ))}
          </div>
        )}
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mb-1 inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-surface px-3 py-1.5 text-xs font-medium text-neutral-700 shadow-sm transition-colors hover:border-brand-500 hover:text-brand-700">
          <Layers className="h-3.5 w-3.5" aria-hidden /> Searching: {scopeLabel}
          <ChevronUp className={"h-3.5 w-3.5 transition-transform " + (open ? "" : "rotate-180")} aria-hidden />
        </button>
        {create.isError && <p role="alert" className="mb-1 text-sm text-red-600">{errorMessage(create.error)}</p>}
      </div>
      <ChatComposer busy={create.isPending} onSend={start} />
    </div>
  );
}

export default function NewChatPage() {
  return <Suspense><NewChat /></Suspense>;
}
