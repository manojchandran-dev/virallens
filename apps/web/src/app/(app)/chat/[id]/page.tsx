"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { sendMessageBody } from "@virallens/contracts";
import { Loader2, SendHorizonal, Sparkles } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { Button, EmptyState, ErrorState, Skeleton } from "@/components/ui";
import { MessageView } from "@/components/MessageView";
import { useConversation, useSendMessage } from "@/features/hooks";
import { ApiError, errorMessage } from "@/lib/api";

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
      <header className="border-b border-neutral-200 bg-white px-5 py-3">
        <h1 className="truncate text-sm font-semibold">{conv.data.title}</h1>
        <p className="text-xs text-neutral-500">{conv.data.documentIds.length} document{conv.data.documentIds.length === 1 ? "" : "s"} · answers cite their sources</p>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
        {messages.length === 0 && !send.isPending && <EmptyState icon={<Sparkles className="h-8 w-8" />} title="Ask your first question" description="For example: “What are the key terms?” or “What does page 3 say about pricing?”" />}
        {messages.map((m) => <MessageView key={m.id} message={m} />)}
        {send.isPending && (
          <>
            <div className="flex justify-end"><div className="max-w-[85%] rounded-2xl bg-brand-600 px-4 py-2.5 text-sm text-white opacity-70">{send.variables}</div></div>
            <div className="flex items-center gap-2 text-sm text-neutral-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Searching your documents…</div>
          </>
        )}
        {send.isError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{errorMessage(send.error)} Your message was not saved. Please try again.</div>}
        <div ref={bottom} />
      </div>

      <form onSubmit={onSubmit} className="border-t border-neutral-200 bg-white p-3">
        <div className="mx-auto flex max-w-3xl items-end gap-2">
          <textarea
            {...register("content")}
            rows={1}
            aria-label="Your question"
            placeholder="Ask a question about your documents…"
            maxLength={4000}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void onSubmit(); } }}
            className="max-h-32 min-h-10 flex-1 resize-none rounded-lg border border-neutral-300 px-3 py-2 text-sm shadow-sm"
          />
          <Button type="submit" disabled={!isValid || send.isPending} aria-label="Send"><SendHorizonal className="h-4 w-4" /></Button>
        </div>
      </form>
    </div>
  );
}
