"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { loginBody, registerBody } from "@virallens/contracts";
import { FileText, Layers, Lock, Quote, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useToast } from "@/components/Toast";
import { Button, Field } from "@/components/ui";
import { useLogin, useRegister } from "@/features/hooks";
import { ApiError } from "@/lib/api";

type LoginValues = z.input<typeof loginBody>;
type RegisterValues = z.input<typeof registerBody>;

const FEATURES = [
  { icon: Quote, text: "Every answer cites the document, version and page it came from." },
  { icon: Lock, text: "Your files are private to you, enforced in the database itself." },
  { icon: Layers, text: "Upload a newer version and old content never leaks into answers." },
];

function ChatDemo() {
  return (
    <div className="auth-float relative mx-auto w-full rounded-2xl border border-white/20 bg-white/10 p-4 shadow-2xl backdrop-blur-xl" aria-hidden>
      <div className="mb-3 flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-rose-300/80" /><span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-300/80" />
        <span className="ml-2 text-[11px] font-medium text-indigo-100/80">Quarterly-Report.pdf</span>
      </div>
      <div className="demo-q ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-white/90 px-3.5 py-2 text-sm text-indigo-950">Which region had the highest Q1 revenue?</div>
      <div className="demo-think mt-2 flex items-center gap-2 text-xs text-indigo-100">
        <Sparkles className="h-3.5 w-3.5" /> Searching your documents
        <span className="flex gap-1"><i className="think-dot h-1 w-1 rounded-full bg-white" /><i className="think-dot h-1 w-1 rounded-full bg-white [animation-delay:0.15s]" /><i className="think-dot h-1 w-1 rounded-full bg-white [animation-delay:0.3s]" /></span>
      </div>
      <div className="demo-a mt-2 flex gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-300 to-indigo-400 text-indigo-950"><Sparkles className="h-3.5 w-3.5" /></span>
        <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-white/15 px-3.5 py-2.5 text-sm text-white ring-1 ring-white/20">
          <p className="demo-type whitespace-nowrap">Americas, with <b>31.0M USD</b> <span className="rounded bg-white/25 px-1.5 text-xs">1</span></p>
          <div className="demo-src mt-2.5 flex items-center gap-2 rounded-lg bg-black/20 px-2.5 py-1.5 text-[11px] text-indigo-100">
            <FileText className="h-3.5 w-3.5 shrink-0" /> <span className="truncate font-medium">Quarterly-Report</span><span className="ml-auto shrink-0 opacity-80">v1 · p.2</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Shell({ title, subtitle, children, footer, busy }: { title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode; busy?: boolean }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-indigo-950 p-12 text-white lg:flex">
        <div className="auth-grid pointer-events-none absolute inset-0" aria-hidden />
        <div className="pattern-rings pointer-events-none absolute inset-0" aria-hidden />
        <div className="spin-slow pointer-events-none absolute -bottom-40 -right-40 h-[520px] w-[520px] rounded-full border border-dashed border-white/20" aria-hidden />
        <div className="spin-slow pointer-events-none absolute -bottom-24 -right-24 h-[320px] w-[320px] rounded-full border border-white/15 [animation-direction:reverse]" aria-hidden />
        <div className="auth-orb-a pointer-events-none absolute -left-20 top-1/3 h-80 w-80 rounded-full bg-cyan-400/25 blur-3xl" aria-hidden />
        <div className="auth-orb-b pointer-events-none absolute -right-24 -top-20 h-96 w-96 rounded-full bg-fuchsia-500/25 blur-3xl" aria-hidden />
        <span className="relative mx-auto inline-flex items-center gap-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={52} height={52} className="rounded-full ring-2 ring-white/50 shadow-lg shadow-indigo-900/40" /> <span className="brand-wordmark brand-wordmark-lg">ViralLens</span>
        </span>
        <div className="relative stagger mx-auto w-full max-w-lg space-y-8">
          <h2 className="text-center text-4xl font-semibold leading-tight tracking-tight"><span className="gradient-text">Ask your documents anything.</span><br />Trust every answer.</h2>
          <ChatDemo />
          <ul className="mx-auto w-fit max-w-full space-y-3 text-sm text-indigo-100">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex gap-3"><Icon className="mt-0.5 h-4 w-4 shrink-0 text-cyan-200" aria-hidden />{text}</li>
            ))}
          </ul>
        </div>
        <p className="relative text-center text-xs text-indigo-200">If it isn't in your documents, it says so, instead of guessing.</p>
      </aside>
      <div className="relative flex flex-col items-center overflow-hidden lg:justify-center lg:px-4 lg:py-10">
        <header className="relative w-full overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-indigo-950 px-6 pb-24 pt-10 text-white lg:hidden">
          <div className="auth-grid pointer-events-none absolute inset-0" aria-hidden />
          <div className="pattern-rings pointer-events-none absolute inset-0" aria-hidden />
          <div className="pattern-diag pointer-events-none absolute inset-0" aria-hidden />
          <span className="chip-float absolute right-8 top-20 hidden sm:flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-white/10 backdrop-blur" aria-hidden><FileText className="h-5 w-5 text-cyan-100" /></span>
          <span className="chip-float absolute right-24 top-32 hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-white/25 bg-white/10 backdrop-blur [animation-delay:1.2s]" aria-hidden><Sparkles className="h-4 w-4 text-fuchsia-200" /></span>
          <span className="chip-float absolute bottom-10 right-12 hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-white/10 backdrop-blur [animation-delay:2.4s]" aria-hidden><Lock className="h-4 w-4 text-indigo-100" /></span>
          <div className="auth-orb-a pointer-events-none absolute -left-16 top-4 h-56 w-56 rounded-full bg-cyan-400/30 blur-3xl" aria-hidden />
          <div className="auth-orb-b pointer-events-none absolute -right-16 -top-10 h-64 w-64 rounded-full bg-fuchsia-500/30 blur-3xl" aria-hidden />
          <div className="relative mx-auto max-w-sm stagger space-y-5">
            <span className="inline-flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="" width={52} height={52} className="rounded-full ring-2 ring-white/50 shadow-lg shadow-indigo-900/40" /> <span className="brand-wordmark brand-wordmark-lg">ViralLens</span>
            </span>
            <h2 className="text-2xl font-semibold leading-tight tracking-tight"><span className="gradient-text">Ask your documents anything.</span><br />Trust every answer.</h2>
            <p className="flex items-center gap-2 text-sm text-indigo-100"><Quote className="h-4 w-4 shrink-0 text-cyan-200" aria-hidden />Every answer cites its document, version and page.</p>
          </div>
        </header>
        <div className="auth-orb-a pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-brand-500/15 blur-3xl" aria-hidden />
        <div className="pattern-dots pointer-events-none absolute inset-0 top-[220px] lg:top-0" aria-hidden />
        <div className="pattern-rings-soft pointer-events-none absolute inset-0" aria-hidden />
        <ThemeToggle className="absolute right-4 top-4 z-10 max-lg:text-white" />
        <div className="relative z-10 -mt-12 w-full max-w-sm px-4 pb-10 lg:mt-0 lg:px-0 lg:pb-0">
        <div className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-surface/90 p-8 shadow-xl backdrop-blur-xl">
          <div className={"absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-brand-100 transition-opacity " + (busy ? "opacity-100" : "opacity-0")} aria-hidden>
            <div className="auth-progress h-full w-1/3 rounded-full bg-gradient-to-r from-brand-500 to-cyan-400" />
          </div>
          <div className="stagger">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
              <p className="mb-6 mt-1 text-sm text-neutral-500">{subtitle}</p>
            </div>
            <div>{children}</div>
            <p className="mt-6 text-center text-sm text-neutral-500">{footer}</p>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const toast = useToast();
  const login = useLogin();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<LoginValues>({ resolver: zodResolver(loginBody), mode: "onTouched" });

  const onSubmit = handleSubmit((values) =>
    login.mutateAsync(values).then(
      (user) => {
        toast.success(`Welcome back, ${user.name.split(" ")[0]}!`);
        router.replace("/documents");
      },
      (err: unknown) => {
        if (err instanceof ApiError && err.code === "INVALID_CREDENTIALS") {
          setError("password", { message: "Incorrect email or password" });
          toast.error("Sign in failed. Check your email and password.");
        } else if (err instanceof ApiError && err.code === "RATE_LIMITED") {
          toast.error("Too many attempts. Please wait a few minutes and try again.");
        } else {
          toast.error(err instanceof Error ? err.message : "Something went wrong");
        }
      },
    ),
  );

  return (
    <Shell title="Welcome back" busy={isSubmitting} subtitle="Sign in to your documents." footer={<>No account? <Link className="font-medium text-brand-700 hover:underline" href="/register">Create one</Link></>}>
      <form className="space-y-4" noValidate onSubmit={onSubmit}>
        <Field label="Email" type="email" autoComplete="email" placeholder="you@company.com" error={errors.email?.message} {...register("email")} />
        <Field label="Password" type="password" autoComplete="current-password" placeholder="Your password" error={errors.password?.message} {...register("password")} />
        <Button type="submit" loading={isSubmitting} className="w-full py-2.5">{isSubmitting ? "Signing in…" : "Sign in"}</Button>
      </form>
    </Shell>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const toast = useToast();
  const signup = useRegister();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<RegisterValues>({ resolver: zodResolver(registerBody), mode: "onTouched" });

  const onSubmit = handleSubmit((values) =>
    signup.mutateAsync(values).then(
      (user) => {
        toast.success(`Account created. Welcome, ${user.name.split(" ")[0]}!`);
        router.replace("/documents");
      },
      (err: unknown) => {
        if (err instanceof ApiError && err.code === "EMAIL_TAKEN") {
          setError("email", { message: "An account with this email already exists" });
        } else {
          toast.error(err instanceof Error ? err.message : "Something went wrong");
        }
      },
    ),
  );

  return (
    <Shell title="Create your account" busy={isSubmitting} subtitle="Your documents stay private to you." footer={<>Already registered? <Link className="font-medium text-brand-700 hover:underline" href="/login">Sign in</Link></>}>
      <form className="space-y-4" noValidate onSubmit={onSubmit}>
        <Field label="Full name" autoComplete="name" placeholder="Your name" error={errors.name?.message} {...register("name")} />
        <Field label="Email" type="email" autoComplete="email" placeholder="you@company.com" error={errors.email?.message} {...register("email")} />
        <Field label="Password" type="password" autoComplete="new-password" placeholder="At least 10 characters" hint="Use 10 or more characters. A passphrase works well." error={errors.password?.message} {...register("password")} />
        <Button type="submit" loading={isSubmitting} className="w-full py-2.5">{isSubmitting ? "Creating account…" : "Create account"}</Button>
      </form>
    </Shell>
  );
}
