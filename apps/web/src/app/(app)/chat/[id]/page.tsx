"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { sendMessageBody } from "@virallens/contracts";
import { BarChart3, CalendarClock, FileText, ListChecks, SendHorizonal, ShieldAlert, Sparkles, Users, type LucideIcon } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Button, ErrorState, Skeleton } from "@/components/ui";
import { AssistantAvatar, MessageView } from "@/components/MessageView";
import { useConversation, useSendMessage } from "@/features/hooks";
import { ApiError, errorMessage } from "@/lib/api";

const ANALYSES: { icon: LucideIcon; title: string; hint: string; prompt: string; tone: string }[] = [
  { icon: FileText, title: "Summarize", hint: "A short overview of what this is about", prompt: "Summarize this document in a few clear paragraphs.", tone: "bg-indigo-500/15 text-indigo-600" },
  { icon: ListChecks, title: "Key points", hint: "The most important takeaways", prompt: "What are the key points of this document?", tone: "bg-emerald-500/15 text-emerald-600" },
  { icon: BarChart3, title: "Numbers & tables", hint: "Figures, totals and comparisons", prompt: "List the important numbers and table values mentioned, with what each refers to.", tone: "bg-sky-500/15 text-sky-600" },
  { icon: CalendarClock, title: "Dates & deadlines", hint: "Every date and what happens on it", prompt: "List all dates and deadlines mentioned and what each refers to.", tone: "bg-amber-500/15 text-amber-600" },
  { icon: Users, title: "People & organizations", hint: "Who is mentioned and their role", prompt: "Which people and organizations are mentioned, and what is each one's role?", tone: "bg-fuchsia-500/15 text-fuchsia-600" },
  { icon: ShieldAlert, title: "Risks & gaps", hint: "Concerns, caveats and open questions", prompt: "What risks, caveats or open questions does this document mention?", tone: "bg-rose-500/15 text-rose-600" },
];

const MAX_INPUT_PX = 280;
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
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-neutral-100"><div className="auth-progress h-full w-1/3 rounded-full bg-gradient-to-r from-brand-500 to-cyan-400" /></div>
      </div>
    </div>
  );
}

export default function ChatPage() {
  const { id } = useParams<{ id: string }>();
  const conv = useConversation(id);
  const send = useSendMessage(id);
  const bottom = useRef<HTMLDivElement>(null);
  const { register, handleSubmit, reset, watch, formState: { isValid } } = useForm<{ content: string }>({ resolver: zodResolver(sendMessageBody), mode: "onChange" });
  const field = register("content");
  const box = useRef<HTMLTextAreaElement | null>(null);
  const draft = watch("content");

  // Grow with the text up to MAX_INPUT_PX, then scroll (like ChatGPT / Claude); shrink back after sending.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_INPUT_PX)}px`;
    el.style.overflowY = el.scrollHeight > MAX_INPUT_PX ? "auto" : "hidden";
  }, [draft]);

  const messages = conv.data?.messages ?? [];
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length, send.isPending]);

  if (conv.isPending) return <div className="space-y-3 p-6"><Skeleton className="h-16 w-2/3" /><Skeleton className="ml-auto h-12 w-1/2" /></div>;
  if (conv.isError) return <ErrorState message={conv.error instanceof ApiError && conv.error.status === 404 ? "Conversation not found." : errorMessage(conv.error)} onRetry={() => void conv.refetch()} />;

  const onSubmit = handleSubmit(({ content }) => {
    if (send.isPending) return;
    // Clear the box immediately (like ChatGPT); put the text back if sending fails so nothing is lost.
    reset({ content: "" });
    send.mutate(content, { onError: () => reset({ content }) });
  });

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-neutral-200 bg-surface/80 px-5 py-3 backdrop-blur">
        <h1 className="truncate text-sm font-semibold">{conv.data.title}</h1>
        <p className="text-xs text-neutral-500">{conv.data.documentIds.length} document{conv.data.documentIds.length === 1 ? "" : "s"} · answers cite their sources</p>
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto p-5 lg:px-8" aria-live="polite"><div className="mx-auto w-full max-w-4xl space-y-5">
        {messages.length === 0 && !send.isPending && (
          <div className="relative flex flex-col items-center py-10 text-center md:py-16">
            <div className="pattern-dots pointer-events-none absolute inset-x-0 -top-6 h-72" aria-hidden />
            <span className="relative flex h-20 w-20 items-center justify-center">
              <span className="orb-ring absolute inset-0 rounded-full bg-brand-500/30" aria-hidden />
              <span className="orb-ring absolute inset-0 rounded-full bg-brand-500/30 [animation-delay:1.3s]" aria-hidden />
              <span className="auth-float relative flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-500 to-indigo-700 text-white shadow-lg shadow-brand-500/30"><Sparkles className="h-9 w-9" aria-hidden /></span>
            </span>
            <h2 className="animate-fade-up mt-6 text-3xl font-semibold tracking-tight md:text-4xl">What would you like to <span className="gradient-text-brand">know</span>?</h2>
            <p className="animate-fade-up mt-2 max-w-md text-sm text-neutral-500 [animation-delay:0.08s]">Pick an analysis to start, or type your own question below. Every answer comes only from your documents and shows its sources.</p>
            <div className="stagger mt-9 grid w-full gap-3 text-left sm:grid-cols-2 lg:grid-cols-3">
              {ANALYSES.map(({ icon: Icon, title, hint, prompt, tone }) => (
                <button key={title} onClick={() => send.mutate(prompt)} className="analyze-card flex items-start justify-start gap-3 text-left rounded-2xl border border-neutral-200 bg-surface p-4 shadow-sm">
                  <span className={"flex h-10 w-10 shrink-0 items-center justify-center rounded-xl " + tone}><Icon className="h-5 w-5" aria-hidden /></span>
                  <span className="min-w-0"><span className="block text-sm font-semibold">{title}</span><span className="mt-0.5 block text-xs text-neutral-500">{hint}</span></span>
                </button>
              ))}
            </div>
          </div>
        )}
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

      <form onSubmit={onSubmit} className="bg-gradient-to-t from-surface via-surface to-transparent px-4 pb-4 pt-2">
        <div className="composer mx-auto flex max-w-3xl items-end gap-2 rounded-3xl border border-neutral-300 bg-surface p-2 shadow-md transition-all">
          <textarea
            {...field}
            ref={(el) => { field.ref(el); box.current = el; }}
            rows={1}
            aria-label="Your question"
            placeholder="Ask a question about your documents…"
            maxLength={4000}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void onSubmit(); } }}
            className="thin-scroll min-h-11 flex-1 resize-none overflow-hidden bg-transparent px-3 py-2.5 text-[15px] leading-6 placeholder:text-neutral-400 focus:outline-none"
          />
          <Button type="submit" disabled={!isValid || send.isPending} aria-label="Send" className="h-11 w-11 rounded-xl px-0"><SendHorizonal className="h-4 w-4" /></Button>
        </div>
        <p className="mx-auto mt-2 hidden max-w-3xl text-center text-[11px] text-neutral-500 sm:block">Press Enter to send · Shift+Enter for a new line · Answers are limited to your documents</p>
      </form>
    </div>
  );
}
