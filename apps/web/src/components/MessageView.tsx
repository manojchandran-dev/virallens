"use client";

import clsx from "clsx";
import { FileText } from "lucide-react";
import type { CitationDto, MessageDto } from "@virallens/contracts";
import { fileUrl } from "@/lib/api";

const open = (c: CitationDto) => window.open(fileUrl(c.documentId, c.versionNumber, c.page), "_blank", "noopener,noreferrer");

/** Renders plain text only (never HTML), turning [S#] markers into clickable citation chips. */
function AnswerText({ text, citations }: { text: string; citations: CitationDto[] }) {
  const byId = new Map(citations.map((c) => [c.sourceId, c]));
  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed">
      {text.split(/(\[S\d+\])/g).map((part, i) => {
        const id = /^\[(S\d+)\]$/.exec(part)?.[1];
        if (!id) return part;
        const c = byId.get(id);
        if (!c) return null;
        return (
          <button key={i} onClick={() => c.available && open(c)} disabled={!c.available} title={`${c.documentName}, page ${c.page}`} className="mx-0.5 inline-flex -translate-y-0.5 items-center rounded bg-brand-50 px-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-100 disabled:opacity-50">
            {id.slice(1)}
          </button>
        );
      })}
    </p>
  );
}

export function CitationCard({ c }: { c: CitationDto }) {
  return (
    <button
      onClick={() => open(c)}
      disabled={!c.available}
      className="w-full rounded-lg border border-neutral-200 bg-white p-2.5 text-left transition-colors hover:border-brand-500 disabled:cursor-not-allowed disabled:opacity-60"
      aria-label={c.available ? `Open ${c.documentName} at page ${c.page}` : `${c.documentName} was deleted`}
    >
      <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-800">
        <span className="rounded bg-brand-50 px-1 text-brand-700">{c.sourceId.slice(1)}</span>
        <FileText className="h-3.5 w-3.5 text-neutral-400" aria-hidden />
        <span className="truncate">{c.documentName}</span>
        <span className="ml-auto shrink-0 text-neutral-500">v{c.versionNumber} · p.{c.page}</span>
      </div>
      <p className="mt-1 line-clamp-2 text-xs text-neutral-500">{c.available ? c.snippet : "Document deleted"}</p>
    </button>
  );
}

export function MessageView({ message }: { message: MessageDto }) {
  const mine = message.role === "USER";
  return (
    <div className={clsx("flex", mine ? "justify-end" : "justify-start")}>
      <div className={clsx("max-w-[85%] rounded-2xl px-4 py-2.5", mine ? "bg-brand-600 text-white" : "border border-neutral-200 bg-white shadow-sm")}>
        {mine ? <p className="whitespace-pre-wrap text-sm">{message.content}</p> : <AnswerText text={message.content} citations={message.citations} />}
        {!mine && message.citations.length > 0 && (
          <div className="mt-3 grid gap-2 sm:grid-cols-2" aria-label="Sources">
            {message.citations.map((c) => <CitationCard key={c.sourceId} c={c} />)}
          </div>
        )}
      </div>
    </div>
  );
}
