"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { loginBody, registerBody } from "@virallens/contracts";
import { Layers, Lock, Quote } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Logo } from "@/components/Logo";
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

function Shell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-indigo-950 p-12 text-white lg:flex">
        <span className="inline-flex items-center gap-2.5 text-lg font-semibold">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={36} height={36} className="rounded-full ring-2 ring-white/40" /> ViralLens
        </span>
        <div className="max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">Ask your documents anything. Trust every answer.</h2>
          <ul className="mt-8 space-y-4 text-sm text-indigo-100">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex gap-3"><Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{text}</li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-indigo-200">If it isn't in your documents, it says so, instead of guessing.</p>
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" aria-hidden />
      </aside>
      <div className="relative flex items-center justify-center px-4 py-10">
        <ThemeToggle className="absolute right-4 top-4" />
        <div className="animate-fade-up w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Logo /></div>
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
  const toast = useToast();
  const login = useLogin();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<LoginValues>({ resolver: zodResolver(loginBody), mode: "onTouched" });

  const onSubmit = handleSubmit((values) =>
    login.mutateAsync(values).then(
      (user) => {
        toast.success(`Welcome back, ${user.name.split(" ")[0]}!`);
        router.replace("/dashboard");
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
    <Shell title="Welcome back" subtitle="Sign in to your documents." footer={<>No account? <Link className="font-medium text-brand-700 hover:underline" href="/register">Create one</Link></>}>
      <form className="space-y-4" noValidate onSubmit={onSubmit}>
        <Field label="Email" type="email" autoComplete="email" placeholder="you@company.com" error={errors.email?.message} {...register("email")} />
        <Field label="Password" type="password" autoComplete="current-password" placeholder="Your password" error={errors.password?.message} {...register("password")} />
        <Button type="submit" loading={isSubmitting} className="w-full py-2.5">Sign in</Button>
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
        router.replace("/dashboard");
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
    <Shell title="Create your account" subtitle="Your documents stay private to you." footer={<>Already registered? <Link className="font-medium text-brand-700 hover:underline" href="/login">Sign in</Link></>}>
      <form className="space-y-4" noValidate onSubmit={onSubmit}>
        <Field label="Full name" autoComplete="name" placeholder="Your name" error={errors.name?.message} {...register("name")} />
        <Field label="Email" type="email" autoComplete="email" placeholder="you@company.com" error={errors.email?.message} {...register("email")} />
        <Field label="Password" type="password" autoComplete="new-password" placeholder="At least 10 characters" hint="Use 10 or more characters. A passphrase works well." error={errors.password?.message} {...register("password")} />
        <Button type="submit" loading={isSubmitting} className="w-full py-2.5">Create account</Button>
      </form>
    </Shell>
  );
}
