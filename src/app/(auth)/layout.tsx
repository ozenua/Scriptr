import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/**
 * AUTH (mobile design): a back button, a large heading, soft grey fields and a full-width dark button.
 * Phones use the whole screen; larger screens get the same column inside a white card.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:justify-center sm:py-12">
      <Link href="/" aria-label="Back to Scriptr" className="mb-8 grid size-11 shrink-0 place-items-center rounded-full bg-hairline text-ink hover:bg-sunken-hover">
        <ChevronLeft className="size-5" aria-hidden />
      </Link>
      <div
        className={[
          "flex w-full max-w-md flex-1 flex-col tracking-[-0.02em] sm:flex-none sm:rounded-[28px] sm:bg-surface sm:p-8",
          "[&_h1]:text-[32px] [&_h1]:leading-tight [&_h1]:font-bold",
          "[&_input:not([type=checkbox])]:h-16 [&_input:not([type=checkbox])]:rounded-[16px] [&_input:not([type=checkbox])]:border-0 [&_input:not([type=checkbox])]:bg-hairline [&_input:not([type=checkbox])]:px-5 [&_input:not([type=checkbox])]:text-base",
          "[&_label]:text-[15px] [&_label]:font-medium [&_label]:text-ink-secondary",
          "[&_button[type=submit]]:h-16 [&_button[type=submit]]:w-full [&_button[type=submit]]:rounded-[16px]! [&_button[type=submit]]:bg-inverse [&_button[type=submit]]:text-lg [&_button[type=submit]]:text-on-inverse",
        ].join(" ")}
      >
        {children}
      </div>
    </main>
  );
}
