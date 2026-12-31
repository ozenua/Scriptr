"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Flame, Home, NotebookPen, Search, Settings, Users } from "lucide-react";
import { cx } from "@/components/ui";
import { NewNoteButton } from "./new-note";

// The five destinations, in the same order at every width (PRD: Navigation).
export const NAV = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/notes", label: "Notes", icon: NotebookPen },
  { href: "/community", label: "Community", icon: Users },
  { href: "/progress", label: "Progress", icon: Flame },
  { href: "/settings", label: "Settings", icon: Settings },
];

// Series and scriptures live under Notes and Home; trash under Settings.
const OWNS: Record<string, string[]> = {
  "/notes": ["/notes", "/series", "/search"],
  "/home": ["/home", "/scriptures"],
  "/settings": ["/settings", "/trash", "/profile"],
};

const under = (path: string, href: string) => path === href || path.startsWith(href + "/");
const isActive = (path: string, href: string) => (OWNS[href] ?? [href]).some((h) => under(path, h));

function Wordmark() {
  return (
    <Link href="/home" className="flex items-center gap-2 text-xl font-bold">
      <span className="grid size-8 place-items-center rounded-[10px] bg-inverse text-sm text-on-inverse">S</span>
      Scriptr
    </Link>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "Y").toUpperCase() + (parts[1]?.[0] ?? "").toUpperCase();
}

/** Desktop (1024 and up): fixed left rail. */
export function Rail({ name }: { name: string }) {
  const path = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-hairline bg-surface px-4 lg:flex xl:w-70">
      <div className="flex items-center justify-between pt-6 pb-7">
        <Wordmark />
        <Link
          href="/search"
          aria-label="Search notes"
          title="Search notes (⌘/)"
          className="grid size-9 place-items-center rounded-full text-ink-secondary hover:bg-page hover:text-ink"
        >
          <Search className="size-[18px]" aria-hidden />
        </Link>
      </div>
      <NewNoteButton look="rail" />
      <nav aria-label="Main" className="mt-6 flex-1">
        <ul className="space-y-2.5">
          {NAV.map(({ href, label, icon: Icon }) => {
            const on = isActive(path, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={on ? "page" : undefined}
                  className={cx(
                    "flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors duration-[120ms]",
                    on ? "bg-inverse text-on-inverse" : "text-ink-body hover:bg-page hover:text-ink",
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <Link href="/profile" className="mb-5 flex items-center gap-3 rounded-xl p-2 hover:bg-page">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent" aria-hidden>
          {initials(name)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{name || "Your account"}</span>
          <span className="block text-xs text-ink-secondary">Profile</span>
        </span>
      </Link>
    </aside>
  );
}

/** Below 1024: the floating pill with the coral FAB beside it. Icons only. */
export function BottomBar() {
  const path = usePathname();
  return (
    <div className="fixed inset-x-0 bottom-[calc(34px+env(safe-area-inset-bottom))] z-30 flex justify-center px-5 lg:hidden">
      <div className="flex w-full max-w-[353px] items-center gap-3">
        <nav aria-label="Main" className="h-14 flex-1 rounded-full bg-surface px-1 shadow-[0_6px_24px_rgb(0_0_0/0.08)] ring-1 ring-hairline">
          <ul className="flex h-full items-center justify-between">
            {NAV.map(({ href, label, icon: Icon }) => {
              const on = isActive(path, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-label={label}
                    aria-current={on ? "page" : undefined}
                    className={cx(
                      "grid size-12 place-items-center rounded-full transition-colors duration-[120ms]",
                      on ? "bg-inverse text-on-inverse" : "text-ink-secondary hover:text-ink",
                    )}
                  >
                    <Icon className="size-[22px]" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <NewNoteButton look="fab" />
      </div>
    </div>
  );
}

/** App-wide keyboard shortcuts: ⌘/ (Ctrl+/ elsewhere) goes to search. */
export function GlobalShortcuts() {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "/") {
        e.preventDefault();
        if (path === "/search") document.getElementById("q")?.focus();
        else router.push("/search");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, path]);
  return null;
}
