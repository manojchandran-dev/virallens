import type { ReactNode } from "react";

/** Chat pages fill the viewport below the mobile top bar (3.5rem); the conversation list lives in the sidebar. */
export default function ChatLayout({ children }: { children: ReactNode }) {
  return <div className="h-[calc(100dvh-3.5rem)] min-w-0 lg:h-screen">{children}</div>;
}
