import type { ReactNode } from "react";

/** Chat pages fill the viewport; the conversation list lives in the main sidebar (see RecentChats). */
export default function ChatLayout({ children }: { children: ReactNode }) {
  return <div className="h-screen min-w-0">{children}</div>;
}
