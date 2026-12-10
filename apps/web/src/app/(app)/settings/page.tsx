"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { changePasswordBody } from "@virallens/contracts";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button, Card, Field, PageHeader } from "@/components/ui";
import { useChangePassword, useLogout, useMe } from "@/features/hooks";
import { errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";

type Values = z.input<typeof changePasswordBody>;

export default function SettingsPage() {
  const router = useRouter();
  const me = useMe();
  const change = useChangePassword();
  const logout = useLogout();
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Values>({ resolver: zodResolver(changePasswordBody) });

  return (
    <div className="mx-auto max-w-2xl p-6">
      <PageHeader title="Account settings" />
      <Card className="mb-6 p-5">
        <h2 className="mb-3 text-sm font-semibold">Profile</h2>
        <dl className="grid grid-cols-3 gap-y-2 text-sm">
          <dt className="text-neutral-500">Name</dt><dd className="col-span-2">{me.data?.name}</dd>
          <dt className="text-neutral-500">Email</dt><dd className="col-span-2">{me.data?.email}</dd>
          <dt className="text-neutral-500">Member since</dt><dd className="col-span-2">{me.data ? formatDate(me.data.createdAt) : ""}</dd>
        </dl>
      </Card>
      <Card className="mb-6 p-5">
        <h2 className="mb-3 text-sm font-semibold">Change password</h2>
        <form noValidate className="space-y-4" onSubmit={handleSubmit((v) => change.mutate(v, { onSuccess: () => reset() }))}>
          <Field label="Current password" type="password" autoComplete="current-password" error={errors.currentPassword?.message} {...register("currentPassword")} />
          <Field label="New password" type="password" autoComplete="new-password" error={errors.newPassword?.message} {...register("newPassword")} />
          <div aria-live="polite" className="text-sm">
            {change.isError && <p role="alert" className="text-red-600">{errorMessage(change.error)}</p>}
            {change.isSuccess && <p className="text-emerald-700">Password updated. Other sessions were signed out.</p>}
          </div>
          <Button type="submit" loading={change.isPending}>Update password</Button>
        </form>
      </Card>
      <Button variant="secondary" onClick={() => logout.mutate(undefined, { onSuccess: () => router.replace("/login") })}>Sign out</Button>
    </div>
  );
}
