import Link from "next/link";
import { BookOpen, CalendarDays, Layers, Search } from "lucide-react";

export default function Landing() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 sm:px-8">
      <header className="flex items-center justify-between py-6">
        <Logo />
        <nav className="flex items-center gap-2 text-sm">
          <Link href="/login" className="rounded-md px-3 py-2 text-ink-2 hover:bg-surface-2">Log in</Link>
          <Link href="/signup" className="rounded-md bg-accent px-3 py-2 font-medium text-accent-ink hover:opacity-90">Start your journal</Link>
        </nav>
      </header>

      <section className="grid flex-1 items-center gap-12 py-12 md:grid-cols-[1.1fr_1fr]">
        <div>
          <h1 className="font-serif text-4xl leading-[1.1] tracking-tight sm:text-5xl">
            Everything you learn,<br />easy to find again.
          </h1>
          <p className="mt-5 max-w-md text-lg text-ink-2">
            Take sermon and Bible study notes. Scriptr spots every reference as you write, files teachings into series and
            topics, and keeps a quiet record of your study over time.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="rounded-md bg-accent px-5 py-3 font-medium text-accent-ink hover:opacity-90">Create a free account</Link>
            <Link href="/login" className="rounded-md border border-line-strong px-5 py-3 font-medium hover:bg-surface-2">I already have one</Link>
          </div>
        </div>

        <div aria-hidden className="rounded-xl border border-line bg-surface p-6 shadow-[0_1px_0_var(--line),0_20px_40px_-24px_rgba(60,40,20,0.35)]">
          <p className="text-xs font-medium tracking-wide text-muted uppercase">Sermon · Sun 21 Dec</p>
          <p className="mt-1 font-serif text-2xl">The Walk of Faith</p>
          <p className="mt-1 text-sm text-muted">Faith series · Pastor Ade</p>
          <div className="mt-5 space-y-3 font-serif text-[1.05rem] leading-relaxed text-ink-2">
            <p>
              Faith is the substance of things hoped for (<span className="scripture-ref">Hebrews 11:1</span>). Abraham went
              out not knowing where he was going.
            </p>
            <p>
              We walk by faith, not by sight, <span className="scripture-ref">2 Corinthians 5:7</span>. Compare with{" "}
              <span className="scripture-ref">Romans 4:18–21</span>.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-6 border-t border-line py-12 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [BookOpen, "Scripture aware", "References become links to the passage, in your preferred translation."],
          [Layers, "Series & topics", "Group sermons into series and gather teachings by topic."],
          [CalendarDays, "Study timeline", "A calm calendar of the days you studied. No streaks or scores."],
          [Search, "Find it again", "Search titles, notes, ministers and passages in one place."],
        ].map(([Icon, title, body]) => {
          const I = Icon as typeof BookOpen;
          return (
            <div key={title as string}>
              <I className="size-5 text-accent" aria-hidden />
              <h2 className="mt-3 font-medium">{title as string}</h2>
              <p className="mt-1 text-sm text-muted">{body as string}</p>
            </div>
          );
        })}
      </section>
    </main>
  );
}

function Logo() {
  return (
    <span className="flex items-center gap-2 font-serif text-xl font-semibold tracking-tight">
      <span className="grid size-7 place-items-center rounded-md bg-accent text-accent-ink text-sm">S</span>
      Scriptr
    </span>
  );
}
