"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookMarked, CalendarDays, Flame, Home, Layers, NotebookPen, Search, Settings, Tags, Users } from "lucide-react";
import { cx } from "@/components/ui";
import { NewNoteButton } from "./new-note";

export const NAV = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/progress", label: "Progress", icon: Flame },
  { href: "/community", label: "Community", icon: Users },
  { href: "/notes", label: "My Notes", icon: NotebookPen },
  { href: "/series", label: "Series", icon: Layers },
  { href: "/topics", label: "Topics", icon: Tags },
  { href: "/scriptures", label: "Scriptures", icon: BookMarked },
  { href: "/timeline", label: "Timeline", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: Settings },
];

// Series, topics and timeline are a tap away from Home on small screens.
const MOBILE = ["/home", "/notes", "/scriptures", "/progress", "/community"];

const active = (path: string, href: string) => path === href || path.startsWith(href + "/");

function Logo() {
  return (
    <Link href="/home" className="flex items-center gap-2 font-serif text-xl font-semibold tracking-tight">
      <span className="grid size-7 place-items-center rounded-md bg-accent text-sm text-accent-ink">S</span>
      Scriptr
    </Link>
  );
}

export function Sidebar({ name }: { name: string }) {
  const path = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface px-4 py-5 md:flex">
      <Logo />
      <div className="mt-6">
        <NewNoteButton />
      </div>
      <form action="/search" className="relative mt-4" role="search">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <label htmlFor="global-search" className="sr-only">Search notes</label>
        <input
          id="global-search"
          name="q"
          placeholder="Search notes, verses…"
          className="h-9 w-full rounded-md border border-line bg-bg pr-3 pl-9 text-sm placeholder:text-muted focus:border-accent focus:outline-none"
        />
      </form>
      <nav className="mt-5 flex-1 space-y-0.5" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={active(path, href) ? "page" : undefined}
            className={cx(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm",
              active(path, href) ? "bg-accent-soft font-medium text-accent" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
      <div className="border-t border-line pt-4 text-sm">
        <Link href="/settings" className="block truncate text-ink-2 hover:text-ink">{name || "Your account"}</Link>
        <Link href="/trash" className="mt-1 block text-xs text-muted hover:text-ink">Trash</Link>
      </div>
    </aside>
  );
}

export function MobileBars() {
  const path = usePathname();
  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-line bg-surface/95 px-4 backdrop-blur md:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          <Link href="/search" className="grid size-10 place-items-center rounded-md text-ink-2 hover:bg-surface-2" aria-label="Search">
            <Search className="size-5" />
          </Link>
          <Link href="/settings" className="grid size-10 place-items-center rounded-md text-ink-2 hover:bg-surface-2" aria-label="Settings">
            <Settings className="size-5" />
          </Link>
          <NewNoteButton compact />
        </div>
      </header>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {NAV.filter((n) => MOBILE.includes(n.href)).map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={active(path, href) ? "page" : undefined}
            className={cx("flex flex-col items-center gap-1 py-2 text-[11px]", active(path, href) ? "text-accent" : "text-muted")}
          >
            <Icon className="size-5" aria-hidden />
            {label.replace("My ", "")}
          </Link>
        ))}
      </nav>
    </>
  );
}
