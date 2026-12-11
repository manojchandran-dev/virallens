"use client";

import { useEffect, useState } from "react";
import { AssistantAvatar } from "@/components/MessageView";

const STEPS = ["Searching your documents…", "Reading the most relevant passages…", "Checking the evidence…", "Writing a cited answer…"];

export function Thinking() {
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

export function UserBubble({ text }: { text: string | null }) {
  return <div className="msg-user flex justify-end"><div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-sm text-white shadow-sm">{text}</div></div>;
}
