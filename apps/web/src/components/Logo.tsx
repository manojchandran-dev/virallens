import { ScanSearch } from "lucide-react";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-lg font-semibold tracking-tight ${className}`}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-600 text-white shadow-sm">
        <ScanSearch className="h-4.5 w-4.5" aria-hidden />
      </span>
      <span>Viral<span className="text-brand-700">Lens</span></span>
    </span>
  );
}
