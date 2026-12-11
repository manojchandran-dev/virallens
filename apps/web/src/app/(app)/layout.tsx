"use client";

import clsx from "clsx";
import { FileText, LayoutDashboard, LogOut, MessageSquare, MessageSquarePlus, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { RecentChats } from "@/components/RecentChats";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useSignOut } from "@/components/SignOut";
import { Spinner } from "@/components/ui";
import { useMe } from "@/features/hooks";

const NAV: { href: string; label: string; icon: typeof FileText; mobileOnly?: boolean }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/chat", label: "Chat", icon: MessageSquare, mobileOnly: true },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const me = useMe();
  const { ask: signOut, dialog: signOutDialog } = useSignOut();

  useEffect(() => {
    if (me.isError) router.replace("/login");
  }, [me.isError, router]);

  if (me.isPending || me.isError) return <Spinner label="Loading your workspace" />;
  const initial = me.data.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex flex-col border-b border-neutral-200 bg-surface md:sticky md:top-0 md:h-screen md:w-72 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-4">
          <Link href="/dashboard" aria-label="ViralLens home"><Logo /></Link>
          <ThemeToggle />
        </div>
        <Link href="/chat" className="btn-shine mx-3 mb-3 hidden items-center gap-2 rounded-xl bg-brand-600 px-3.5 py-2.5 text-sm font-medium text-white shadow-sm transition-all hover:bg-brand-700 hover:shadow-md active:scale-[0.98] md:flex">
          <MessageSquarePlus className="h-4 w-4" aria-hidden /> New chat
        </Link>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:pb-0">
          {NAV.map(({ href, label, icon: Icon, mobileOnly }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "relative flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  mobileOnly && "md:hidden",
                  active ? "bg-brand-50 text-brand-700" : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
                )}
              >
                {active && <span className="absolute left-0 top-1/2 hidden h-5 w-1 -translate-y-1/2 rounded-r bg-brand-600 md:block" aria-hidden />}
                <Icon className="h-4 w-4" aria-hidden /> {label}
              </Link>
            );
          })}
        </nav>
        <RecentChats className="hidden md:flex" />
        <div className="mt-auto hidden items-center gap-3 border-t border-neutral-200 p-3 md:flex">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700" aria-hidden>{initial}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{me.data.name}</p>
            <p className="truncate text-xs text-neutral-500">{me.data.email}</p>
          </div>
          <button
            onClick={signOut}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1">{children}</main>
      {signOutDialog}
    </div>
  );
}
