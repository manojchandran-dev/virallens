"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { sendMessageBody } from "@virallens/contracts";
import { SendHorizonal, Sparkles } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { Button, ErrorState, Skeleton } from "@/components/ui";
import { AssistantAvatar, MessageView } from "@/components/MessageView";
import { useConversation, useSendMessage } from "@/features/hooks";
import { ApiError, errorMessage } from "@/lib/api";

const SUGGESTIONS = ["Summarize this document", "What are the key points?", "List any dates, names or numbers mentioned"];

export default function ChatPage() {
  const { id } = useParams<{ id: string }>();
  const conv = useConversation(id);
  const send = useSendMessage(id);
  const bottom = useRef<HTMLDivElement>(null);
  const { register, handleSubmit, reset, formState: { isValid } } = useForm<{ content: string }>({ resolver: zodResolver(sendMessageBody), mode: "onChange" });

  const messages = conv.data?.messages ?? [];
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length, send.isPending]);

  if (conv.isPending) return <div className="space-y-3 p-6"><Skeleton className="h-16 w-2/3" /><Skeleton className="ml-auto h-12 w-1/2" /></div>;
  if (conv.isError) return <ErrorState message={conv.error instanceof ApiError && conv.error.status === 404 ? "Conversation not found." : errorMessage(conv.error)} onRetry={() => void conv.refetch()} />;

  const onSubmit = handleSubmit(({ content }) => {
    send.mutate(content, { onSuccess: () => reset() });
  });

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-neutral-200 bg-surface/80 px-5 py-3 backdrop-blur">
        <h1 className="truncate text-sm font-semibold">{conv.data.title}</h1>
        <p className="text-xs text-neutral-500">{conv.data.documentIds.length} document{conv.data.documentIds.length === 1 ? "" : "s"} · answers cite their sources</p>
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto p-5 lg:px-8" aria-live="polite"><div className="mx-auto w-full max-w-3xl space-y-5">
        {messages.length === 0 && !send.isPending && (
          <div className="mx-auto flex max-w-xl flex-col items-center py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><Sparkles className="h-6 w-6" aria-hidden /></span>
            <h2 className="mt-4 text-lg font-semibold">Ask your first question</h2>
            <p className="mt-1 text-sm text-neutral-500">Answers come only from your documents and always show their sources.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((q) => (
                <button key={q} onClick={() => send.mutate(q)} className="rounded-full border border-neutral-300 bg-surface px-3.5 py-1.5 text-sm text-neutral-700 transition-colors hover:border-brand-500 hover:text-brand-700">{q}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => <MessageView key={m.id} message={m} />)}
        {send.isPending && (
          <>
            <div className="flex justify-end"><div className="max-w-[85%] rounded-2xl bg-brand-600 px-4 py-2.5 text-sm text-white opacity-70">{send.variables}</div></div>
            <div className="flex gap-3" role="status" aria-label="Searching your documents">
              <AssistantAvatar />
              <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-md border border-neutral-200 bg-surface px-4 py-3.5 shadow-sm">
                {[0, 150, 300].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-neutral-400" style={{ animationDelay: `${d}ms` }} />)}
                <span className="ml-2 text-xs text-neutral-500">Searching your documents…</span>
              </div>
            </div>
          </>
        )}
        {send.isError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{errorMessage(send.error)} Your message was not saved. Please try again.</div>}
        <div ref={bottom} />
      </div></div>

      <form onSubmit={onSubmit} className="border-t border-neutral-200 bg-surface p-3">
        <div className="mx-auto flex max-w-3xl items-end gap-2">
          <textarea
            {...register("content")}
            rows={1}
            aria-label="Your question"
            placeholder="Ask a question about your documents…"
            maxLength={4000}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void onSubmit(); } }}
            className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-neutral-300 bg-surface px-4 py-2.5 text-sm shadow-sm placeholder:text-neutral-400 focus:border-brand-500"
          />
          <Button type="submit" disabled={!isValid || send.isPending} aria-label="Send" className="h-11 w-11 rounded-xl px-0"><SendHorizonal className="h-4 w-4" /></Button>
        </div>
      </form>
    </div>
  );
}
