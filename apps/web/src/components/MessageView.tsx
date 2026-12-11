"use client";

import clsx from "clsx";
import { ExternalLink, FileText, Sparkles } from "lucide-react";
import type { CitationDto, MessageDto } from "@virallens/contracts";
import { fileUrl } from "@/lib/api";

const open = (c: CitationDto) => window.open(fileUrl(c.documentId, c.versionNumber, c.page), "_blank", "noopener,noreferrer");

/** Inline pieces: **bold** and [S#] citation chips. Everything is rendered as React text nodes (never HTML). */
function Inline({ text, byId }: { text: string; byId: Map<string, CitationDto> }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((seg, k) => {
        const bold = /^\*\*([^*]+)\*\*$/.exec(seg)?.[1];
        const parts = (bold ?? seg).split(/(\[S\d+\])/g).map((part, i) => {
          const id = /^\[(S\d+)\]$/.exec(part)?.[1];
          if (!id) return part;
          const c = byId.get(id);
          if (!c) return null;
          return (
            <button
              key={i}
              onClick={() => c.available && open(c)}
              disabled={!c.available}
              title={`${c.documentName}, page ${c.page}`}
              className="mx-0.5 inline-flex h-4.5 min-w-4.5 -translate-y-0.5 items-center justify-center rounded bg-brand-50 px-1 text-[11px] font-semibold text-brand-700 transition-colors hover:bg-brand-600 hover:text-white disabled:opacity-50"
            >
              {id.slice(1)}
            </button>
          );
        });
        return bold ? <strong key={k} className="box-decoration-clone rounded-md bg-brand-100/70 px-1 py-0.5 font-bold text-brand-700">{parts}</strong> : <span key={k}>{parts}</span>;
      })}
    </>
  );
}

type Block = { kind: "p"; text: string } | { kind: "ul" | "ol"; items: string[] };

/** Tiny, safe formatter: paragraphs, "- " bullets and "1. " numbered lists. */
/** Fallback when the model marked nothing: bold figures, acronyms, CamelCase names and dotted identifiers (never touches [S#] chips). */
const KEY_TERM = /(\b\d[\d,.]*(?:\s?(?:%|[KMB]\+?|million|billion|thousand|crore|lakh|USD|INR|EUR))?(?![\d\w])|\b[A-Z]{2,}[a-z]*\b|\b[A-Z][a-z]+(?:[A-Z][a-z]+)+\b|\b[A-Za-z]+\.[a-z]\w+\b)/g;
function autoEmphasis(text: string): string {
  if (text.includes("**")) return text;
  return text.split(/(\[S\d+\])/g).map((seg) => (/^\[S\d+\]$/.test(seg) ? seg : seg.replace(KEY_TERM, (m) => (/^\d+\.?$/.test(m) && m.length < 2 ? m : `**${m.replace(/[.,]+$/, "")}**${/[.,]+$/.exec(m)?.[0] ?? ""}`)))).join("");
}

function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  // Models sometimes put bullets on one line ("... [S1]. - Next point"): split those too.
  for (const raw of autoEmphasis(text).replace(/(?<=[.!?\]:;])[ \t]+(?=[-•][ \t]+\S)/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const num = /^\d+[.)]\s+(.*)$/.exec(line);
    const kind = bullet ? "ul" : num ? "ol" : "p";
    const body = (bullet ?? num)?.[1] ?? line;
    const last = blocks.at(-1);
    if (kind === "p") blocks.push({ kind: "p", text: body });
    else if (last && last.kind === kind) last.items.push(body);
    else blocks.push({ kind, items: [body] });
  }
  return blocks;
}

function AnswerText({ text, citations }: { text: string; citations: CitationDto[] }) {
  const byId = new Map(citations.map((c) => [c.sourceId, c]));
  return (
    <div className="space-y-4 text-[15px] leading-7">
      {toBlocks(text).map((b, i) =>
        b.kind === "p" ? (
          <p key={i}><Inline text={b.text} byId={byId} /></p>
        ) : (
          (() => {
            const List = b.kind === "ul" ? "ul" : "ol"; // list-none: markers are drawn manually below
            return (
              <List key={i} className="list-none space-y-3 pl-0">
                {b.items.map((it, j) => (
                  <li key={j} className="relative">
                    {/* marker hangs in the card padding so the text lines up with the paragraphs and Sources */}
                    {b.kind === "ul"
                      ? <span className="absolute -left-4 top-[0.72rem] h-1.5 w-1.5 rounded-full bg-brand-500" aria-hidden />
                      : <span className="absolute -left-6 w-5 text-right text-sm font-semibold text-brand-600" aria-hidden>{j + 1}.</span>}
                    <Inline text={it} byId={byId} />
                  </li>
                ))}
              </List>
            );
          })()
        ),
      )}
    </div>
  );
}

export function CitationCard({ c }: { c: CitationDto }) {
  return (
    <button
      onClick={() => open(c)}
      disabled={!c.available}
      className="group w-full rounded-lg border border-neutral-200 bg-neutral-50 p-2.5 text-left transition-all hover:border-brand-500 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
      aria-label={c.available ? `Open ${c.documentName} at page ${c.page}` : `${c.documentName} was deleted`}
    >
      <div className="flex items-center gap-1.5 text-xs font-medium">
        <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded bg-brand-50 px-1 text-[11px] font-semibold text-brand-700">{c.sourceId.slice(1)}</span>
        <FileText className="h-3.5 w-3.5 shrink-0 text-neutral-400" aria-hidden />
        <span className="truncate">{c.documentName}</span>
        <span className="ml-auto flex shrink-0 items-center gap-1 text-neutral-500">v{c.versionNumber} · p.{c.page}
          {c.available && <ExternalLink className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />}
        </span>
      </div>
      <p className="mt-1.5 line-clamp-2 text-xs leading-snug text-neutral-500">{c.available ? c.snippet : "Document deleted"}</p>
    </button>
  );
}

export const AssistantAvatar = () => (
  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-600 text-white shadow-sm" aria-hidden>
    <Sparkles className="h-4 w-4" />
  </span>
);

export function MessageView({ message }: { message: MessageDto }) {
  const mine = message.role === "USER";
  if (mine) {
    return (
      <div className="animate-fade-up flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-[15px] text-white shadow-sm">
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }
  const notFound = message.answerable === false || message.citations.length === 0;
  return (
    <div className="animate-fade-up flex gap-3">
      <AssistantAvatar />
      <div className={clsx("min-w-0 flex-1 rounded-2xl rounded-tl-md border px-5 py-4 shadow-sm sm:px-8 sm:py-5", notFound ? "border-neutral-300 bg-neutral-100" : "border-neutral-200 bg-surface")}>
        <AnswerText text={message.content} citations={message.citations} />
        {message.citations.length > 0 && (
          <div className="mt-5 border-t border-neutral-200 pt-4">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Sources</p>
            <div className="grid gap-2 sm:grid-cols-2" aria-label="Sources">
              {message.citations.map((c) => <CitationCard key={c.sourceId} c={c} />)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
