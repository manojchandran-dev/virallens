"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { loginBody, registerBody } from "@virallens/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button, Card, Field } from "@/components/ui";
import { useLogin, useRegister } from "@/features/hooks";
import { errorMessage } from "@/lib/api";

const loginForm = loginBody;
const registerForm = registerBody;
type LoginValues = z.input<typeof loginForm>;
type RegisterValues = z.input<typeof registerForm>;

function Shell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <p className="mb-6 text-center text-xl font-semibold tracking-tight">
          Viral<span className="text-brand-600">Lens</span>
        </p>
        <Card className="p-6">
          <h1 className="text-lg font-semibold">{title}</h1>
          <p className="mb-5 mt-1 text-sm text-neutral-500">{subtitle}</p>
          {children}
        </Card>
        <p className="mt-4 text-center text-sm text-neutral-500">{footer}</p>
      </div>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const login = useLogin();
  const { register, handleSubmit, formState: { errors } } = useForm<LoginValues>({ resolver: zodResolver(loginForm) });
  return (
    <Shell title="Welcome back" subtitle="Sign in to your documents." footer={<>No account? <Link className="font-medium text-brand-600" href="/register">Create one</Link></>}>
      <form className="space-y-4" noValidate onSubmit={handleSubmit((v) => login.mutate(v, { onSuccess: () => router.replace("/dashboard") }))}>
        <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
        <Field label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...register("password")} />
        {login.isError && <p role="alert" className="text-sm text-red-600">{errorMessage(login.error)}</p>}
        <Button type="submit" loading={login.isPending} className="w-full">Sign in</Button>
      </form>
    </Shell>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const signup = useRegister();
  const { register, handleSubmit, formState: { errors } } = useForm<RegisterValues>({ resolver: zodResolver(registerForm) });
  return (
    <Shell title="Create your account" subtitle="Your documents stay private to you." footer={<>Already registered? <Link className="font-medium text-brand-600" href="/login">Sign in</Link></>}>
      <form className="space-y-4" noValidate onSubmit={handleSubmit((v) => signup.mutate(v, { onSuccess: () => router.replace("/dashboard") }))}>
        <Field label="Name" autoComplete="name" error={errors.name?.message} {...register("name")} />
        <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
        <Field label="Password" type="password" autoComplete="new-password" error={errors.password?.message} {...register("password")} />
        {signup.isError && <p role="alert" className="text-sm text-red-600">{errorMessage(signup.error)}</p>}
        <Button type="submit" loading={signup.isPending} className="w-full">Create account</Button>
      </form>
    </Shell>
  );
}
