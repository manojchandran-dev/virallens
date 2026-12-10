"use client";

import clsx from "clsx";
import { MessageSquarePlus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ErrorState, Skeleton } from "@/components/ui";
import { useConversations, useDeleteConversation } from "@/features/hooks";
import { errorMessage } from "@/lib/api";

/** Conversation history sidebar shared by /chat and /chat/[id]. */
export default function ChatLayout({ children }: { children: ReactNode }) {
  const { id: activeId } = useParams<{ id?: string }>();
  const router = useRouter();
  const list = useConversations();
  const del = useDeleteConversation();

  return (
    <div className="flex h-[calc(100vh-0px)] flex-col md:flex-row">
      <section aria-label="Conversation history" className="max-h-48 shrink-0 overflow-y-auto border-b border-neutral-200 bg-surface md:max-h-none md:w-72 md:border-b-0 md:border-r">
        <div className="p-3">
          <Link href="/chat" className="flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-700">
            <MessageSquarePlus className="h-4 w-4" aria-hidden /> New chat
          </Link>
        </div>
        {list.isPending ? (
          <div className="space-y-2 p-3"><Skeleton className="h-9" /><Skeleton className="h-9" /></div>
        ) : list.isError ? (
          <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
        ) : list.data.data.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-neutral-500">No conversations yet.</p>
        ) : (
          <ul className="px-2 pb-3">
            {list.data.data.map((c) => (
              <li key={c.id} className="group relative">
                <Link href={`/chat/${c.id}`} aria-current={c.id === activeId ? "page" : undefined} className={clsx("block truncate rounded-lg px-3 py-2 pr-9 text-sm", c.id === activeId ? "bg-brand-50 font-medium text-brand-700" : "text-neutral-700 hover:bg-neutral-100")}>
                  {c.title}
                </Link>
                <button aria-label={`Delete conversation ${c.title}`} onClick={() => del.mutate(c.id, { onSuccess: () => c.id === activeId && router.replace("/chat") })} className="absolute right-1.5 top-1.5 rounded p-1 text-neutral-400 opacity-0 hover:text-red-600 focus:opacity-100 group-hover:opacity-100">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="min-h-0 min-w-0 flex-1">{children}</div>
    </div>
  );
}
