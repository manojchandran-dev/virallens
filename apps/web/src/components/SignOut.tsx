"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/Toast";
import { useLogout } from "@/features/hooks";

/** Sign-out with an "Are you sure?" step. Call `ask()` from a button and render `dialog` once. */
export function useSignOut(): { ask: () => void; dialog: ReactNode } {
  const router = useRouter();
  const toast = useToast();
  const logout = useLogout();
  const [open, setOpen] = useState(false);

  const confirm = () =>
    logout.mutate(undefined, {
      onSuccess: () => {
        setOpen(false);
        toast.success("You have been signed out.");
        router.replace("/login");
      },
      onError: () => { setOpen(false); toast.error("Could not sign out. Please try again."); },
    });

  const dialog = (
    <ConfirmDialog
      open={open}
      title="Sign out?"
      description="Are you sure you want to sign out of ViralLens on this device?"
      confirmLabel="Sign out"
      busyLabel="Signing out…"
      busy={logout.isPending}
      onConfirm={confirm}
      onCancel={() => setOpen(false)}
    />
  );
  return { ask: () => setOpen(true), dialog };
}
