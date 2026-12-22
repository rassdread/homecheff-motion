import type { ReactNode } from "react";

export function PublicReadablePage({
  children,
  className = "mx-auto max-w-3xl px-6 py-12 text-zinc-800",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-zinc-50 text-zinc-800">
      <main className={className}>{children}</main>
    </div>
  );
}
