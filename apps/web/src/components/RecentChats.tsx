"use client";

import clsx from "clsx";
import { MessageSquare, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { ConversationDto } from "@virallens/contracts";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/Toast";
import { ErrorState, Skeleton } from "@/components/ui";
import { useConversations, useDeleteConversation } from "@/features/hooks";
import { errorMessage } from "@/lib/api";

const GROUPS = ["Today", "Yesterday", "Previous 7 days", "Older"] as const;

function groupOf(iso: string): (typeof GROUPS)[number] {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const days = Math.floor((start.getTime() - new Date(iso).getTime()) / 86_400_000) + 1;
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
        className={clsx("flex items-center rounded-lg px-3 py-2 pr-9 text-sm transition-colors", active ? "bg-neutral-200/70 font-medium text-neutral-900" : "text-neutral-700 hover:bg-neutral-100")}
      >
        <span className="truncate">{c.title}</span>
      </Link>
      <div className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
        <button aria-label={`Delete conversation ${c.title}`} onClick={onDelete} className="rounded p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
      </div>
    </li>
  );
}

/** ChatGPT / Claude style "Recents" list that lives inside the main sidebar. */
export function RecentChats({ className }: { className?: string }) {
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
    <section aria-label="Recent chats" className={clsx("flex min-h-0 flex-1 flex-col", className)}>
      <div className="px-3 pb-2 pt-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-neutral-400" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search chats" placeholder="Search chats" className="w-full rounded-lg bg-neutral-100 py-2 pl-8 pr-3 text-sm placeholder:text-neutral-400 focus:bg-surface focus:ring-1 focus:ring-brand-500" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {list.isPending ? (
          <div className="space-y-2 p-1">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-8" />)}</div>
        ) : list.isError ? (
          <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
        ) : grouped.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-8 text-center text-xs text-neutral-500">
            <MessageSquare className="mb-2 h-5 w-5 text-neutral-400" aria-hidden />
            {query ? "No chats match your search." : "Your chats will appear here."}
          </div>
        ) : (
          grouped.map((g) => (
            <div key={g.label} className="mb-2">
              <h3 className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{g.label}</h3>
              <ul className="space-y-0.5">{g.items.map((c) => <Item key={c.id} c={c} active={c.id === activeId} onDelete={() => setPending(c)} />)}</ul>
            </div>
          ))
        )}
      </div>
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
    </section>
  );
}
