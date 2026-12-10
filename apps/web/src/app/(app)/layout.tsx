"use client";

import clsx from "clsx";
import { FileText, LayoutDashboard, LogOut, MessageSquare, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useToast } from "@/components/Toast";
import { Spinner } from "@/components/ui";
import { useLogout, useMe } from "@/features/hooks";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/chat", label: "Chat", icon: MessageSquare },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const me = useMe();
  const logout = useLogout();
  const toast = useToast();
  // On chat pages the main nav shrinks to an icon rail so the conversation list gets the room (like ChatGPT / Claude).
  const compact = pathname.startsWith("/chat");
  const signOut = () => logout.mutate(undefined, { onSuccess: () => { toast.success("You have been signed out."); router.replace("/login"); } });

  useEffect(() => {
    if (me.isError) router.replace("/login");
  }, [me.isError, router]);

  if (me.isPending || me.isError) return <Spinner label="Loading your workspace" />;
  const initial = me.data.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className={clsx("flex flex-col border-b border-neutral-200 bg-surface md:sticky md:top-0 md:h-screen md:shrink-0 md:border-b-0 md:border-r", compact ? "md:w-[68px]" : "md:w-64")}>
        <div className={clsx("flex items-center justify-between px-4 py-4", compact && "md:flex-col md:gap-3 md:px-0")}>
          <Link href="/dashboard" aria-label="ViralLens home"><Logo showName={!compact} className={compact ? "md:[&>span:last-child]:hidden" : ""} /></Link>
          <ThemeToggle />
        </div>
        <nav aria-label="Main" className={clsx("flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:pb-0", compact && "md:items-center md:px-2")}>
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                title={label}
                className={clsx(
                  "relative flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors", compact && "md:h-10 md:w-10 md:justify-center md:p-0",
                  active ? "bg-brand-50 text-brand-700" : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
                )}
              >
                {active && <span className="absolute left-0 top-1/2 hidden h-5 w-1 -translate-y-1/2 rounded-r bg-brand-600 md:block" aria-hidden />}
                <Icon className="h-4 w-4" aria-hidden /> <span className={compact ? "md:sr-only" : ""}>{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className={clsx("mt-auto hidden items-center gap-3 border-t border-neutral-200 p-3 md:flex", compact && "md:flex-col md:gap-2")}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700" aria-hidden>{initial}</span>
          <div className={clsx("min-w-0 flex-1", compact && "md:hidden")}>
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
    </div>
  );
}
