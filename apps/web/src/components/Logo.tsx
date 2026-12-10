/* The brand mark is a static PNG in /public; a plain <img> is fine at this size. */
export function Logo({ className = "", showName = true, size = 32 }: { className?: string; showName?: boolean; size?: number }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="ViralLens" width={size} height={size} className="rounded-full" style={{ width: size, height: size }} />
      {showName && <span>Viral<span className="text-brand-700">Lens</span></span>}
    </span>
  );
}
