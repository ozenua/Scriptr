import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-8 flex items-center gap-2 font-serif text-xl font-semibold tracking-tight">
        <span className="grid size-7 place-items-center rounded-md bg-accent text-sm text-accent-ink">S</span>
        Scriptr
      </Link>
      <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-6 sm:p-8">{children}</div>
    </main>
  );
}
