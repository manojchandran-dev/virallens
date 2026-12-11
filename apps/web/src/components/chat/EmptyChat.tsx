"use client";

import { BarChart3, CalendarClock, FileText, ListChecks, ShieldAlert, Sparkles, Users, type LucideIcon } from "lucide-react";

const ANALYSES: { icon: LucideIcon; title: string; hint: string; prompt: string }[] = [
  { icon: FileText, title: "Summarize", hint: "A short overview of what this is about", prompt: "Summarize the documents in a few clear paragraphs." },
  { icon: ListChecks, title: "Key points", hint: "The most important takeaways", prompt: "What are the key points of the documents?" },
  { icon: BarChart3, title: "Numbers & tables", hint: "Figures, totals and comparisons", prompt: "List the important numbers and table values mentioned, with what each refers to." },
  { icon: CalendarClock, title: "Dates & deadlines", hint: "Every date and what happens on it", prompt: "List all dates and deadlines mentioned and what each refers to." },
  { icon: Users, title: "People & organizations", hint: "Who is mentioned and their role", prompt: "Which people and organizations are mentioned, and what is each one's role?" },
  { icon: ShieldAlert, title: "Risks & gaps", hint: "Concerns, caveats and open questions", prompt: "What risks, caveats or open questions do the documents mention?" },
];

/** Hero + one-click analyses shown at the top of an empty conversation. */
export function EmptyChat({ onPick, disabled }: { onPick: (prompt: string) => void; disabled?: boolean }) {
  return (
    <div className="relative flex flex-col items-center py-8 text-center sm:py-12">
      <div className="pattern-dots pointer-events-none absolute inset-x-0 -top-6 h-72" aria-hidden />
      <span className="relative flex h-20 w-20 items-center justify-center">
        <span className="orb-ring absolute inset-0 rounded-full bg-brand-500/30" aria-hidden />
        <span className="orb-ring absolute inset-0 rounded-full bg-brand-500/30 [animation-delay:1.3s]" aria-hidden />
        <span className="auth-float relative flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-500/30"><Sparkles className="h-9 w-9" aria-hidden /></span>
      </span>
      <h2 className="animate-fade-up mt-6 text-3xl font-semibold tracking-tight md:text-4xl">What would you like to <span className="gradient-text-brand">know</span>?</h2>
      <p className="animate-fade-up mt-2 max-w-md text-sm text-neutral-500 [animation-delay:0.08s]">Ask anything, or start with an analysis. Every answer comes only from your documents and shows its sources.</p>
      <div className="stagger mt-8 grid w-full gap-3 text-left sm:grid-cols-2 lg:grid-cols-3">
        {ANALYSES.map(({ icon: Icon, title, hint, prompt }) => (
          <button key={title} disabled={disabled} onClick={() => onPick(prompt)} className="analyze-card flex items-start justify-start gap-3 rounded-2xl border border-neutral-200 bg-surface p-4 text-left shadow-sm disabled:cursor-not-allowed disabled:opacity-60">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-700"><Icon className="h-5 w-5" aria-hidden /></span>
            <span className="min-w-0"><span className="block text-sm font-semibold">{title}</span><span className="mt-0.5 block text-xs text-neutral-500">{hint}</span></span>
          </button>
        ))}
      </div>
    </div>
  );
}
