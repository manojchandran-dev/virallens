"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { changePasswordBody } from "@virallens/contracts";
import { CalendarDays, FileText, KeyRound, LogOut, MessageSquare, ShieldCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { useSignOut } from "@/components/SignOut";
import { useToast } from "@/components/Toast";
import { Button, Card, Field, PageHeader, Skeleton } from "@/components/ui";
import { useChangePassword, useConversations, useDocuments, useMe } from "@/features/hooks";
import { errorMessage } from "@/lib/api";

type Values = z.input<typeof changePasswordBody>;

const STRENGTH = [
  { label: "Too short", bar: "bg-neutral-300", text: "text-neutral-500" },
  { label: "Weak", bar: "bg-brand-600", text: "text-neutral-900" },
  { label: "Okay", bar: "bg-brand-600", text: "text-neutral-900" },
  { label: "Good", bar: "bg-brand-600", text: "text-neutral-900" },
  { label: "Strong", bar: "bg-brand-600", text: "text-neutral-900" },
] as const;

/** Purely a UX hint (the server enforces the real rule): length first, then variety. */
function scorePassword(p: string): 0 | 1 | 2 | 3 | 4 {
  if (p.length === 0) return 0;
  if (p.length < 10) return 0;
  let s = 1;
  if (p.length >= 14) s += 1;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s += 1;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s += 1;
  return Math.min(s, 4) as 1 | 2 | 3 | 4;
}

export default function SettingsPage() {
  const router = useRouter();
  const me = useMe();
  const toast = useToast();
  const docs = useDocuments({ page: 1, pageSize: 1 });
  const chats = useConversations();
  const change = useChangePassword();
  const { ask: signOut, dialog: signOutDialog } = useSignOut();
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<Values>({ resolver: zodResolver(changePasswordBody), mode: "onTouched" });
  const strength = scorePassword(watch("newPassword") ?? "");
  const initial = me.data?.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="mx-auto max-w-5xl px-6 py-5 lg:px-8">
      <PageHeader title="Account settings" description="Manage your profile and keep your account secure." />
      <div className="stagger grid gap-5 lg:grid-cols-2 lg:items-stretch">
        <div className="contents lg:flex lg:flex-col lg:gap-5">
        <Card>
          <div className="relative z-10 p-5">
            <div className="flex flex-wrap items-center gap-5">
              <span className="relative shrink-0" aria-hidden>
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-2xl font-semibold text-white shadow-lg shadow-brand-500/30 ring-4 ring-brand-100">{initial}</span>
                <span className="absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full bg-brand-600 ring-[3px] ring-[var(--color-surface)]" />
              </span>
              <div className="min-w-0 flex-1">
                {me.data ? <h2 className="truncate text-2xl font-semibold tracking-tight">{me.data.name}</h2> : <Skeleton className="h-7 w-48" />}
                <p className="mt-0.5 truncate text-sm text-neutral-500">{me.data?.email ?? "…"}</p>
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />Private workspace</span>
                <p className="mt-1.5 text-xs text-neutral-500">Only you can see your documents and chats.</p>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-3 gap-2 sm:gap-2.5">
              {[
                { icon: CalendarDays, label: "Member since", value: me.data ? new Date(me.data.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "…", tone: "bg-brand-500/15 text-brand-700" },
                { icon: FileText, label: "Documents", value: docs.data ? String(docs.data.pagination.total) : "…", tone: "bg-brand-500/15 text-brand-700" },
                { icon: MessageSquare, label: "Chats", value: chats.data ? String(chats.data.data.length) : "…", tone: "bg-brand-500/15 text-brand-700" },
              ].map(({ icon: Icon, label, value, tone }) => (
                <div key={label} className={"flex flex-col gap-1.5 rounded-xl bg-neutral-50 p-3 sm:gap-2"}>
                  <span className={"hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:flex " + tone}><Icon className="h-4 w-4" aria-hidden /></span>
                  <div className="min-w-0"><dt className="text-xs text-neutral-500">{label}</dt><dd className="text-sm font-semibold">{value}</dd></div>
                </div>
              ))}
            </dl>
          </div>
        </Card>

        <Card className="order-last flex flex-wrap items-center justify-between gap-4 p-5 lg:order-none lg:flex-1">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500/15 text-brand-700"><LogOut className="h-4 w-4" aria-hidden /></span>
            <div><h2 className="text-sm font-semibold">Sign out</h2><p className="text-xs text-neutral-500">End your session on this device.</p></div>
          </div>
          <Button variant="secondary" onClick={signOut}>Sign out</Button>
        </Card>
        </div>

        <Card className="p-5">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500/15 text-brand-700"><KeyRound className="h-4 w-4" aria-hidden /></span>
            <div><h2 className="text-sm font-semibold">Change password</h2><p className="text-xs text-neutral-500">Changing it signs you out everywhere, including this device.</p></div>
          </div>
          <form
            noValidate
            className="grid gap-4"
            onSubmit={handleSubmit((v) => change.mutate(v, {
              onSuccess: () => { reset(); toast.success("Password updated. Please sign in again with your new password."); router.replace("/login"); },
              onError: (e) => toast.error(errorMessage(e)),
            }))}
          >
            <Field label="Current password" type="password" autoComplete="current-password" error={errors.currentPassword?.message} {...register("currentPassword")} />
            <Field label="New password" type="password" autoComplete="new-password" error={errors.newPassword?.message} {...register("newPassword")} />
            <div aria-live="polite" className="-mt-1 space-y-1.5">
              <div className="flex gap-1.5" aria-hidden>{[1, 2, 3, 4].map((n) => <span key={n} className={"h-1.5 flex-1 rounded-full transition-colors " + (strength >= n ? STRENGTH[strength].bar : "bg-neutral-200")} />)}</div>
              <p className="text-xs text-neutral-500">Strength: <span className={"font-medium " + STRENGTH[strength].text}>{STRENGTH[strength].label}</span> · use a long passphrase with mixed characters</p>
            </div>
            <div >
              {change.isError && <p role="alert" className="mb-3 text-sm text-red-600">{errorMessage(change.error)}</p>}
              <Button type="submit" loading={change.isPending}><ShieldCheck className="h-4 w-4" aria-hidden />Update password</Button>
            </div>
          </form>
        </Card>


      </div>
      {signOutDialog}
    </div>
  );
}
