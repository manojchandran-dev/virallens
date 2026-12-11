"use client";

import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MessageView } from "@/components/MessageView";
import { Thinking, UserBubble } from "@/components/chat/Thinking";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { EmptyChat } from "@/components/chat/EmptyChat";
import { ErrorState, Skeleton } from "@/components/ui";
import { useConversation, useSendMessage } from "@/features/hooks";
import { ApiError, errorMessage } from "@/lib/api";
import { peekPendingQuestion, takePendingQuestion } from "@/lib/pendingQuestion";

export default function ChatPage() {
  const { id } = useParams<{ id: string }>();
  const conv = useConversation(id);
  const send = useSendMessage(id);
  const bottom = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const [queued] = useState(() => (typeof window === "undefined" ? null : peekPendingQuestion(id)));

  const messages = conv.data?.messages ?? [];
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length, send.isPending]);

  // A question typed on the "new chat" screen is handed over through sessionStorage (never the URL).
  useEffect(() => {
    if (started.current || !conv.data || conv.data.messages.length > 0) return;
    const q = takePendingQuestion(id);
    if (q) { started.current = true; send.mutate(q); }
  }, [conv.data, id, send]);

  const waiting = send.isPending || (queued !== null && (conv.data?.messages.length ?? 0) === 0 && !send.isError && !send.isSuccess);
  const shownQuestion = send.variables ?? queued;

  if (conv.isPending && queued) return <div className="mx-auto w-full max-w-4xl space-y-5 p-5 lg:px-8"><UserBubble text={queued} /><Thinking /></div>;
  if (conv.isPending) return <div className="space-y-3 p-6"><Skeleton className="h-16 w-2/3" /><Skeleton className="ml-auto h-12 w-1/2" /></div>;
  if (conv.isError) return <ErrorState message={conv.error instanceof ApiError && conv.error.status === 404 ? "Conversation not found." : errorMessage(conv.error)} onRetry={() => void conv.refetch()} />;

  const scope = conv.data.documentIds.length === 0 ? "All your documents" : `${conv.data.documentIds.length} document${conv.data.documentIds.length === 1 ? "" : "s"}`;

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-neutral-200 bg-surface/80 px-5 py-3 backdrop-blur">
        <h1 className="truncate text-sm font-semibold">{conv.data.title}</h1>
        <p className="text-xs text-neutral-500">{scope} · answers cite their sources</p>
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto p-5 [scrollbar-gutter:stable_both-edges] lg:px-8" aria-live="polite"><div className="mx-auto w-full max-w-4xl space-y-5">
        {messages.length === 0 && !waiting && !send.isSuccess && !send.isError && <EmptyChat onPick={(p) => send.mutate(p)} />}
        {messages.map((m) => <div key={m.id} className={m.role === "USER" ? "msg-user" : "msg-ai"}><MessageView message={m} /></div>)}
        {waiting && (
          <>
            <UserBubble text={shownQuestion} />
            <Thinking />
          </>
        )}
        {send.isError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{errorMessage(send.error)} Your message was not saved. Please try again.</div>}
        <div ref={bottom} />
      </div></div>

      <ChatComposer busy={send.isPending} onSend={(content) => send.mutateAsync(content)} />
    </div>
  );
}
