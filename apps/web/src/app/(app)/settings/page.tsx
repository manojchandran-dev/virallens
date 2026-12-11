"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { changePasswordBody } from "@virallens/contracts";
import { CalendarDays, KeyRound, LogOut, Mail, ShieldCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { useSignOut } from "@/components/SignOut";
import { useToast } from "@/components/Toast";
import { Button, Card, Field, PageHeader, Skeleton } from "@/components/ui";
import { useChangePassword, useMe } from "@/features/hooks";
import { errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";

type Values = z.input<typeof changePasswordBody>;

export default function SettingsPage() {
  const me = useMe();
  const toast = useToast();
  const change = useChangePassword();
  const { ask: signOut, dialog: signOutDialog } = useSignOut();
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Values>({ resolver: zodResolver(changePasswordBody), mode: "onTouched" });
  const initial = me.data?.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="mx-auto max-w-3xl p-6 lg:p-8">
      <PageHeader title="Account settings" description="Manage your profile and keep your account secure." />
      <div className="stagger space-y-6">
        <Card className="overflow-hidden">
          <div className="relative h-24 bg-gradient-to-r from-brand-600 via-brand-700 to-indigo-900">
            <div className="auth-grid pointer-events-none absolute inset-0" aria-hidden />
            <div className="pattern-rings pointer-events-none absolute inset-0" aria-hidden />
          </div>
          <div className="relative z-10 px-6 pb-6">
            <div className="-mt-10 flex items-start gap-4">
              <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-indigo-700 text-3xl font-semibold text-white shadow-lg ring-4 ring-[var(--color-surface)]" aria-hidden>{initial}</span>
              <div className="mt-12 min-w-0">
                {me.data ? <h2 className="truncate text-xl font-semibold tracking-tight">{me.data.name}</h2> : <Skeleton className="h-6 w-40" />}
                <p className="text-sm text-neutral-500">Your private workspace</p>
              </div>
            </div>
            <dl className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-xl bg-neutral-50 p-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><Mail className="h-4 w-4" aria-hidden /></span>
                <div className="min-w-0"><dt className="text-xs text-neutral-500">Email</dt><dd className="truncate text-sm font-medium">{me.data?.email ?? "…"}</dd></div>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-neutral-50 p-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600"><CalendarDays className="h-4 w-4" aria-hidden /></span>
                <div><dt className="text-xs text-neutral-500">Member since</dt><dd className="text-sm font-medium">{me.data ? formatDate(me.data.createdAt) : "…"}</dd></div>
              </div>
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
