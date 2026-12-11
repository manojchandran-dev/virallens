"use client";

import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AssistantAvatar, MessageView } from "@/components/MessageView";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { EmptyChat } from "@/components/chat/EmptyChat";
import { ErrorState, Skeleton } from "@/components/ui";
import { useConversation, useSendMessage } from "@/features/hooks";
import { ApiError, errorMessage } from "@/lib/api";
import { takePendingQuestion } from "@/lib/pendingQuestion";

const STEPS = ["Searching your documents…", "Reading the most relevant passages…", "Checking the evidence…", "Writing a cited answer…"];

function Thinking() {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((n) => Math.min(n + 1, STEPS.length - 1)), 2600); return () => clearInterval(t); }, []);
  return (
    <div className="msg-ai flex gap-3" role="status" aria-label="Searching your documents">
      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center">
        <span className="orb-ring absolute inset-0 rounded-full bg-brand-500/40" aria-hidden />
        <AssistantAvatar />
      </span>
      <div className="min-w-[260px] rounded-2xl rounded-tl-md border border-neutral-200 bg-surface px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="flex gap-1">{[0, 150, 300].map((d) => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-500" style={{ animationDelay: `${d}ms` }} />)}</span>
          <span key={i} className="text-shimmer animate-fade-up text-xs font-medium">{STEPS[i]}</span>
        </div>
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-neutral-100"><div className="auth-progress h-full w-1/3 rounded-full bg-gradient-to-r from-brand-500 to-brand-700" /></div>
      </div>
    </div>
  );
}

export default function ChatPage() {
  const { id } = useParams<{ id: string }>();
  const conv = useConversation(id);
  const send = useSendMessage(id);
  const bottom = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const messages = conv.data?.messages ?? [];
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length, send.isPending]);

  // A question typed on the "new chat" screen is handed over through sessionStorage (never the URL).
  useEffect(() => {
    if (started.current || !conv.data || conv.data.messages.length > 0) return;
    const q = takePendingQuestion(id);
    if (q) { started.current = true; send.mutate(q); }
  }, [conv.data, id, send]);

  if (conv.isPending) return <div className="space-y-3 p-6"><Skeleton className="h-16 w-2/3" /><Skeleton className="ml-auto h-12 w-1/2" /></div>;
  if (conv.isError) return <ErrorState message={conv.error instanceof ApiError && conv.error.status === 404 ? "Conversation not found." : errorMessage(conv.error)} onRetry={() => void conv.refetch()} />;

  const scope = conv.data.documentIds.length === 0 ? "All your documents" : `${conv.data.documentIds.length} document${conv.data.documentIds.length === 1 ? "" : "s"}`;

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-neutral-200 bg-surface/80 px-5 py-3 backdrop-blur">
        <h1 className="truncate text-sm font-semibold">{conv.data.title}</h1>
        <p className="text-xs text-neutral-500">{scope} · answers cite their sources</p>
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto p-5 lg:px-8" aria-live="polite"><div className="mx-auto w-full max-w-4xl space-y-5">
        {messages.length === 0 && !send.isPending && <EmptyChat onPick={(p) => send.mutate(p)} />}
        {messages.map((m) => <div key={m.id} className={m.role === "USER" ? "msg-user" : "msg-ai"}><MessageView message={m} /></div>)}
        {send.isPending && (
          <>
            <div className="msg-user flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-sm text-white shadow-sm">{send.variables}</div></div>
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
