import type { Metadata } from "next";
import { Sora } from "next/font/google";
import type { ReactNode } from "react";
import { Providers } from "@/lib/providers";
import "./globals.css";

const brandFont = Sora({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-brand", display: "swap" });

export const metadata: Metadata = { title: "ViralLens – Chat with your documents", description: "Ask questions about your PDFs and get cited answers." };

// Runs before first paint: apply saved theme, else the OS preference.
const THEME_SCRIPT = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={brandFont.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
