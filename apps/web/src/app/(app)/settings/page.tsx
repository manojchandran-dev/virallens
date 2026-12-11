"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { changePasswordBody } from "@virallens/contracts";
import { CalendarDays, FileText, KeyRound, LogOut, Mail, MessageSquare, ShieldCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { useSignOut } from "@/components/SignOut";
import { useToast } from "@/components/Toast";
import { Button, Card, Field, PageHeader, Skeleton } from "@/components/ui";
import { useChangePassword, useConversations, useDocuments, useMe } from "@/features/hooks";
import { errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";

type Values = z.input<typeof changePasswordBody>;

export default function SettingsPage() {
  const me = useMe();
  const toast = useToast();
  const docs = useDocuments({ page: 1, pageSize: 1 });
  const chats = useConversations();
  const change = useChangePassword();
  const { ask: signOut, dialog: signOutDialog } = useSignOut();
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Values>({ resolver: zodResolver(changePasswordBody), mode: "onTouched" });
  const initial = me.data?.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="mx-auto max-w-3xl p-6 lg:p-8">
      <PageHeader title="Account settings" description="Manage your profile and keep your account secure." />
      <div className="stagger space-y-6">
        <Card className="overflow-hidden">
          <div className="relative h-32 overflow-hidden bg-gradient-to-r from-brand-600 via-brand-700 to-indigo-900">
            <div className="auth-grid pointer-events-none absolute inset-0" aria-hidden />
            <div className="pattern-rings pointer-events-none absolute inset-0" aria-hidden />
            <div className="auth-orb-a pointer-events-none absolute -left-10 top-2 h-40 w-40 rounded-full bg-cyan-400/30 blur-3xl" aria-hidden />
            <div className="auth-orb-b pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-fuchsia-500/30 blur-3xl" aria-hidden />
          </div>
          <div className="relative z-10 px-6 pb-6">
            <div className="-mt-12 flex flex-wrap items-start gap-x-5 gap-y-3">
              <span className="relative shrink-0" aria-hidden>
                <span className="flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-500 to-indigo-700 text-4xl font-semibold text-white shadow-xl ring-4 ring-[var(--color-surface)]">{initial}</span>
                <span className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-emerald-500 ring-4 ring-[var(--color-surface)]" />
              </span>
              <div className="min-w-0 flex-1 pt-14">
                {me.data ? <h2 className="truncate text-2xl font-semibold tracking-tight">{me.data.name}</h2> : <Skeleton className="h-7 w-48" />}
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-600"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />Private workspace</span>
                  <span className="text-xs text-neutral-500">Only you can see your documents and chats</span>
                </div>
              </div>
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-3">
              {[
                { icon: Mail, label: "Email", value: me.data?.email ?? "…", tone: "bg-brand-50 text-brand-700", wide: false },
                { icon: CalendarDays, label: "Member since", value: me.data ? formatDate(me.data.createdAt) : "…", tone: "bg-emerald-500/15 text-emerald-600" },
                { icon: FileText, label: "Documents", value: docs.data ? String(docs.data.pagination.total) : "…", tone: "bg-rose-500/15 text-rose-600" },
                { icon: MessageSquare, label: "Chats", value: chats.data ? String(chats.data.data.length) : "…", tone: "bg-amber-500/15 text-amber-600" },
              ].map(({ icon: Icon, label, value, tone, wide }) => (
                <div key={label} className={"flex items-center gap-3 rounded-xl bg-neutral-50 p-3 " + ""}>
                  <span className={"flex h-9 w-9 shrink-0 items-center justify-center rounded-lg " + tone}><Icon className="h-4 w-4" aria-hidden /></span>
                  <div className="min-w-0"><dt className="text-xs text-neutral-500">{label}</dt><dd className="truncate text-sm font-semibold">{value}</dd></div>
                </div>
              ))}
            </dl>
          </div>
        </Card>

        <Card className="p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600"><KeyRound className="h-4 w-4" aria-hidden /></span>
            <div><h2 className="text-sm font-semibold">Change password</h2><p className="text-xs text-neutral-500">Changing it signs out your other devices.</p></div>
          </div>
          <form
            noValidate
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={handleSubmit((v) => change.mutate(v, {
              onSuccess: () => { reset(); toast.success("Password updated. Other sessions were signed out."); },
              onError: (e) => toast.error(errorMessage(e)),
            }))}
          >
            <Field label="Current password" type="password" autoComplete="current-password" error={errors.currentPassword?.message} {...register("currentPassword")} />
            <Field label="New password" type="password" autoComplete="new-password" hint="Use 10 or more characters." error={errors.newPassword?.message} {...register("newPassword")} />
            <div className="sm:col-span-2">
              {change.isError && <p role="alert" className="mb-3 text-sm text-red-600">{errorMessage(change.error)}</p>}
              <Button type="submit" loading={change.isPending}><ShieldCheck className="h-4 w-4" aria-hidden />Update password</Button>
            </div>
          </form>
        </Card>

        <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-500/15 text-rose-600"><LogOut className="h-4 w-4" aria-hidden /></span>
            <div><h2 className="text-sm font-semibold">Sign out</h2><p className="text-xs text-neutral-500">End your session on this device.</p></div>
          </div>
          <Button variant="secondary" onClick={signOut}>Sign out</Button>
        </Card>
      </div>
      {signOutDialog}
    </div>
  );
}
