"use client";

import clsx from "clsx";
import { FileText, LogOut, Menu, MessageSquarePlus, Settings, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { RecentChats } from "@/components/RecentChats";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useSignOut } from "@/components/SignOut";
import { ErrorState, Spinner } from "@/components/ui";
import { ApiError, errorMessage } from "@/lib/api";
import { useMe } from "@/features/hooks";

const NAV = [
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const me = useMe();
  const { ask: signOut, dialog: signOutDialog } = useSignOut();
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    // Only a real 401 means "signed out". If the API is merely unreachable, stay put and offer a retry.
    if (me.isError && me.error instanceof ApiError && me.error.status === 401) router.replace("/login");
  }, [me.isError, me.error, router]);

  // Close the mobile drawer after navigating, and on Escape.
  useEffect(() => { setDrawer(false); }, [pathname]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [drawer]);

  if (me.isError && !(me.error instanceof ApiError && me.error.status === 401)) {
    return <div className="mx-auto max-w-md p-8"><ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} /></div>;
  }
  if (me.isPending || me.isError) return <Spinner label="Loading your workspace" />;
  const initial = me.data.name.trim().charAt(0).toUpperCase() || "?";

  // One sidebar body, rendered in the fixed desktop sidebar and in the mobile drawer.
  const sidebar = (
    <>
      <div className="flex items-center justify-between px-4 py-4">
        <Link href="/documents" aria-label="ViralLens home"><Logo /></Link>
        <ThemeToggle />
      </div>
      <Link href="/chat" className="btn-shine mx-3 mb-3 flex items-center gap-2 rounded-xl bg-brand-600 px-3.5 py-2.5 text-sm font-medium text-white shadow-sm transition-all hover:bg-brand-700 hover:shadow-md active:scale-[0.98]">
        <MessageSquarePlus className="h-4 w-4" aria-hidden /> New chat
      </Link>
      <nav aria-label="Main" className="flex flex-col gap-1 px-3">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={clsx("relative flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors", active ? "bg-brand-50 text-brand-700" : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900")}
            >
              {active && <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r bg-brand-600" aria-hidden />}
              <Icon className="h-4 w-4" aria-hidden /> {label}
            </Link>
          );
        })}
      </nav>
      <RecentChats />
      <div className="mt-auto flex items-center gap-3 border-t border-neutral-200 p-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700" aria-hidden>{initial}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{me.data.name}</p>
          <p className="truncate text-xs text-neutral-500">{me.data.email}</p>
        </div>
        <button onClick={signOut} aria-label="Sign out" title="Sign out" className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </>
  );

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      {/* Desktop / tablet sidebar */}
      <aside className="hidden flex-col border-r border-neutral-200 bg-surface lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-72 lg:shrink-0">{sidebar}</aside>

      {/* Mobile top bar + slide-in drawer */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-neutral-200 bg-surface/90 px-3 backdrop-blur lg:hidden">
        <button onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer} className="rounded-lg p-2 text-neutral-700 hover:bg-neutral-100"><Menu className="h-5 w-5" /></button>
        <Link href="/documents" aria-label="ViralLens home"><Logo /></Link>
        <Link href="/chat" aria-label="New chat" className="rounded-lg p-2 text-brand-700 hover:bg-neutral-100"><MessageSquarePlus className="h-5 w-5" /></Link>
      </header>
      <div className={clsx("fixed inset-0 z-50 lg:hidden", drawer ? "visible" : "invisible")} aria-hidden={!drawer}>
        <div onClick={() => setDrawer(false)} className={clsx("absolute inset-0 bg-black/40 transition-opacity duration-200", drawer ? "opacity-100" : "opacity-0")} />
        <div role="dialog" aria-modal="true" aria-label="Menu" className={clsx("absolute inset-y-0 left-0 flex w-[86vw] max-w-sm flex-col bg-surface shadow-2xl transition-transform duration-250 ease-out", drawer ? "translate-x-0" : "-translate-x-full")}>
          <button onClick={() => setDrawer(false)} aria-label="Close menu" className="absolute right-12 top-4 z-10 rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100"><X className="h-5 w-5" /></button>
          {drawer && sidebar}
        </div>
      </div>

      <main className="min-w-0 flex-1">{children}</main>
      {signOutDialog}
    </div>
  );
}
