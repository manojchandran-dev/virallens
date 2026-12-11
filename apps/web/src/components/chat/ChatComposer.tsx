"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { sendMessageBody } from "@virallens/contracts";
import { SendHorizonal } from "lucide-react";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui";

const MAX_INPUT_PX = 280;

/**
 * ChatGPT / Claude style composer: grows with the text (then scrolls), Enter sends,
 * Shift+Enter adds a line, clears immediately and restores the text if sending fails.
 */
export function ChatComposer({ onSend, busy, disabled, placeholder = "Ask a question about your documents…" }: {
  onSend: (content: string) => Promise<unknown> | void;
  busy?: boolean;
  disabled?: boolean;
  placeholder?: string;
}) {
  const { register, handleSubmit, reset, watch, formState: { isValid } } = useForm<{ content: string }>({ resolver: zodResolver(sendMessageBody), mode: "onChange" });
  const field = register("content");
  const box = useRef<HTMLTextAreaElement | null>(null);
  const draft = watch("content");

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_INPUT_PX)}px`;
    el.style.overflowY = el.scrollHeight > MAX_INPUT_PX ? "auto" : "hidden";
  }, [draft]);

  const onSubmit = handleSubmit(({ content }) => {
    if (busy || disabled) return;
    reset({ content: "" });
    void Promise.resolve(onSend(content)).catch(() => reset({ content }));
  });

  return (
    <form onSubmit={onSubmit} className="bg-gradient-to-t from-surface via-surface to-transparent px-[calc(1.25rem+10px)] pb-4 pt-2 lg:px-[calc(2rem+10px)]">
      <div className="composer mx-auto flex max-w-4xl items-end gap-2 rounded-3xl border border-neutral-300 bg-surface p-2 shadow-md transition-all">
        <textarea
          {...field}
          ref={(el) => { field.ref(el); box.current = el; }}
          rows={1}
          aria-label="Your question"
          placeholder={placeholder}
          maxLength={4000}
          disabled={disabled}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void onSubmit(); } }}
          className="thin-scroll min-h-11 flex-1 resize-none overflow-hidden bg-transparent px-3 py-2.5 text-[15px] leading-6 placeholder:text-neutral-400 focus:outline-none disabled:cursor-not-allowed"
        />
        <Button type="submit" disabled={!isValid || busy || disabled} aria-label="Send" className="h-11 w-11 rounded-xl px-0"><SendHorizonal className="h-4 w-4" /></Button>
      </div>
      <p className="mx-auto mt-2 hidden max-w-4xl text-center text-[11px] text-neutral-500 sm:block">Press Enter to send · Shift+Enter for a new line · Answers are limited to your documents</p>
    </form>
  );
}
