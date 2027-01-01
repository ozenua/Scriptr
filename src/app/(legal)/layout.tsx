import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/** Terms and Privacy: public pages anyone can read, signed in or not, including from the app. */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-16">
      <Link href="/" aria-label="Back to Scriptr" className="mb-8 grid size-11 place-items-center rounded-full bg-hairline text-ink hover:bg-sunken-hover">
        <ChevronLeft className="size-5" aria-hidden />
      </Link>
      <article
        className={[
          "tracking-[-0.01em] text-ink-secondary",
          "[&_h1]:text-[32px] [&_h1]:leading-tight [&_h1]:font-bold [&_h1]:text-ink",
          "[&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-ink",
          "[&_p]:mt-3 [&_p]:leading-7 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_li]:leading-7",
          "[&_a]:font-medium [&_a]:text-ink [&_a]:underline [&_strong]:text-ink",
        ].join(" ")}
      >
        {children}
      </article>
    </main>
  );
}
