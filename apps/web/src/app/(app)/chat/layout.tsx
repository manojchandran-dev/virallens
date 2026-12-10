"use client";

import clsx from "clsx";
import { MessageSquare, MessageSquarePlus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import type { ConversationDto } from "@virallens/contracts";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/Toast";
import { ErrorState, Skeleton } from "@/components/ui";
import { useConversations, useDeleteConversation } from "@/features/hooks";
import { errorMessage } from "@/lib/api";

const GROUPS = ["Today", "Yesterday", "Previous 7 days", "Older"] as const;

function groupOf(iso: string): (typeof GROUPS)[number] {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const days = Math.floor((start.getTime() - new Date(iso).getTime()) / 86_400_000) + 1; // 0 or less => today
  if (new Date(iso) >= start) return "Today";
  if (days <= 1) return "Yesterday";
  if (days <= 7) return "Previous 7 days";
  return "Older";
}

function Item({ c, active, onDelete }: { c: ConversationDto; active: boolean; onDelete: () => void }) {
  return (
    <li className="group relative">
      <Link
        href={`/chat/${c.id}`}
        aria-current={active ? "page" : undefined}
        title={c.title}
        className={clsx("flex items-center gap-2 rounded-lg px-3 py-2 pr-10 text-sm transition-colors", active ? "bg-neutral-200/70 font-medium text-neutral-900" : "text-neutral-700 hover:bg-neutral-100")}
      >
        <span className="truncate">{c.title}</span>
      </Link>
      <div className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button aria-label={`Delete conversation ${c.title}`} onClick={onDelete} className="rounded p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
      </div>
    </li>
  );
}

/** Conversation history panel shared by /chat and /chat/[id]. */
export default function ChatLayout({ children }: { children: ReactNode }) {
  const { id: activeId } = useParams<{ id?: string }>();
  const router = useRouter();
  const toast = useToast();
  const list = useConversations();
  const del = useDeleteConversation();
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<ConversationDto | null>(null);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items = (list.data?.data ?? []).filter((c) => !q || c.title.toLowerCase().includes(q));
    return GROUPS.map((g) => ({ label: g, items: items.filter((c) => groupOf(c.updatedAt) === g) })).filter((g) => g.items.length > 0);
  }, [list.data, query]);

  const remove = (c: ConversationDto) =>
    del.mutate(c.id, {
      onSuccess: () => {
        setPending(null);
        toast.success("Conversation deleted");
        if (c.id === activeId) router.replace("/chat");
      },
      onError: (e) => { setPending(null); toast.error(errorMessage(e)); },
    });

  return (
    <div className="flex h-screen flex-col md:flex-row">
      <section aria-label="Conversation history" className="flex max-h-56 shrink-0 flex-col border-b border-neutral-200 bg-surface md:max-h-none md:w-72 md:border-b-0 md:border-r">
        <div className="space-y-2 p-3">
          <Link href="/chat" className="flex items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium transition-colors hover:bg-neutral-100">
            <MessageSquarePlus className="h-4 w-4 text-brand-700" aria-hidden /> New chat
          </Link>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-neutral-400" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search chats" placeholder="Search chats" className="w-full rounded-lg bg-neutral-100 py-2 pl-8 pr-3 text-sm placeholder:text-neutral-400 focus:bg-surface focus:ring-1 focus:ring-brand-500" />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {list.isPending ? (
            <div className="space-y-2 p-1">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9" />)}</div>
          ) : list.isError ? (
            <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
          ) : grouped.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-10 text-center text-sm text-neutral-500">
              <MessageSquare className="mb-2 h-6 w-6 text-neutral-400" aria-hidden />
              {query ? "No chats match your search." : "Your conversations will appear here."}
            </div>
          ) : (
            grouped.map((g) => (
              <div key={g.label} className="mb-3">
                <h3 className="px-3 pb-1 pt-2 text-xs font-semibold text-neutral-500">{g.label}</h3>
                <ul className="space-y-0.5">{g.items.map((c) => <Item key={c.id} c={c} active={c.id === activeId} onDelete={() => setPending(c)} />)}</ul>
              </div>
            ))
          )}
        </div>
      </section>
      <div className="min-h-0 min-w-0 flex-1">{children}</div>
      <ConfirmDialog
        open={pending !== null}
        title="Delete this chat?"
        description={pending ? `"${pending.title.length > 40 ? pending.title.slice(0, 40).trimEnd() + "…" : pending.title}" and all of its messages will be permanently deleted. This can't be undone.` : ""}
        confirmLabel="Delete chat"
        busyLabel="Deleting…"
        destructive
        busy={del.isPending}
        onConfirm={() => pending && remove(pending)}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
