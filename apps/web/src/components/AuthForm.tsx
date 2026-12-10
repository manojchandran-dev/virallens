"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { loginBody, registerBody } from "@virallens/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Layers, Lock, Quote, ScanSearch } from "lucide-react";
import { useForm } from "react-hook-form";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { z } from "zod";
import { Button, Field } from "@/components/ui";
import { useLogin, useRegister } from "@/features/hooks";
import { errorMessage } from "@/lib/api";

const loginForm = loginBody;
const registerForm = registerBody;
type LoginValues = z.input<typeof loginForm>;
type RegisterValues = z.input<typeof registerForm>;

function Shell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-indigo-950 p-12 text-white lg:flex">
        <span className="inline-flex items-center gap-2 text-lg font-semibold"><ScanSearch className="h-6 w-6" aria-hidden /> ViralLens</span>
        <div className="max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">Ask your documents anything. Trust every answer.</h2>
          <ul className="mt-8 space-y-4 text-sm text-indigo-100">
            {[
              [Quote, "Every answer cites the document, version and page it came from."],
              [Lock, "Your files are private to you, enforced in the database itself."],
              [Layers, "Upload a newer version and old content never leaks into answers."],
            ].map(([Icon, text], i) => {
              const I = Icon as typeof Quote;
              return <li key={i} className="flex gap-3"><I className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{text as string}</li>;
            })}
          </ul>
        </div>
        <p className="text-xs text-indigo-200">If it isn't in your documents, it says so, instead of guessing.</p>
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" aria-hidden />
      </aside>
      <div className="relative flex items-center justify-center px-4 py-10">
        <ThemeToggle className="absolute right-4 top-4" />
        <div className="animate-fade-up w-full max-w-sm">
          <div className="mb-6 lg:hidden"><Logo /></div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-neutral-500">{subtitle}</p>
          {children}
          <p className="mt-6 text-center text-sm text-neutral-500">{footer}</p>
        </div>
      </div>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const login = useLogin();
  const { register, handleSubmit, formState: { errors } } = useForm<LoginValues>({ resolver: zodResolver(loginForm) });
  return (
    <Shell title="Welcome back" subtitle="Sign in to your documents." footer={<>No account? <Link className="font-medium text-brand-700" href="/register">Create one</Link></>}>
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
    <Shell title="Create your account" subtitle="Your documents stay private to you." footer={<>Already registered? <Link className="font-medium text-brand-700" href="/login">Sign in</Link></>}>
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
