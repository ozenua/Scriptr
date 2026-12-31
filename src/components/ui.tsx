import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-inverse text-on-inverse hover:bg-inverse/90",
  secondary: "bg-sunken text-ink hover:bg-sunken-hover",
  ghost: "text-ink-2 hover:bg-sunken hover:text-ink",
  danger: "bg-danger text-white hover:bg-danger/90 dark:text-on-inverse",
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }>(
  function Button({ variant = "secondary", size = "md", className, ...props }, ref) {
    return (
      <button
        ref={ref}
        className={cx(
          "inline-flex items-center justify-center gap-2 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
          size === "sm" ? "h-9 rounded-xl px-3 text-sm" : "h-11 rounded-2xl px-5 text-[15px]",
          VARIANTS[variant],
          className,
        )}
        {...props}
      />
    );
  },
);

export const inputClass =
  "w-full rounded-2xl border border-field-line bg-surface px-4 text-[15px] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20";

/** Smaller field for dense inline metadata rows (editor chips, filters). */
export const compactInputClass =
  "w-full rounded-xl border border-field-line bg-surface px-3 text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cx(inputClass, "h-12 py-2", className)} {...p} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cx(inputClass, "min-h-24 py-3", className)} {...p} />;
});

export function Field({ label, htmlFor, hint, error, children }: { label: string; htmlFor: string; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink-2">{label}</label>
      {children}
      {error ? <p className="text-sm text-danger" role="alert">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function Alert({ tone = "info", children }: { tone?: "info" | "error" | "ok"; children: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "rounded-2xl border px-4 py-3 text-sm",
        tone === "error" && "border-danger/30 bg-danger/10 text-danger",
        tone === "ok" && "border-ok/30 bg-ok/10 text-ok",
        tone === "info" && "border-line bg-surface-2 text-ink-2",
      )}
    >
      {children}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] leading-tight font-bold lg:text-[30px]">{title}</h1>
        {description ? <p className="mt-1 text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
      {icon ? <div className="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-surface-2 text-muted">{icon}</div> : null}
      <h2 className="font-semibold text-xl">{title}</h2>
      {children ? <div className="mx-auto mt-2 max-w-md text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full bg-sunken px-2.5 py-0.5 text-xs text-ink-2", className)}>{children}</span>;
}

/**
 * Back control (PRD 3.1). On touch widths: a 44px circle with the breadcrumb label beside it.
 * From 1024: breadcrumb text only, since desktop has room for words and no swipe-back.
 * `onPaper` is for the white editor pages, where the circle needs the sunken fill.
 */
export function BackLink({ href, label, onPaper }: { href: string; label?: string; onPaper?: boolean }) {
  return (
    <Link
      href={href}
      aria-label={label ? undefined : "Back"}
      className="group inline-flex items-center gap-3 text-[15px] font-medium text-ink-secondary hover:text-ink lg:gap-1"
    >
      <span
        className={cx(
          "grid size-11 shrink-0 place-items-center rounded-full text-ink transition-colors",
          onPaper ? "bg-sunken group-hover:bg-sunken-hover" : "bg-surface group-hover:bg-sunken",
          label && "lg:size-auto lg:bg-transparent lg:text-ink-secondary lg:group-hover:bg-transparent lg:group-hover:text-ink",
        )}
        aria-hidden
      >
        <ChevronLeft className={cx("size-5", label && "lg:size-4")} />
      </span>
      {label ? <span className={cx("truncate", onPaper && "max-lg:sr-only")}>{label}</span> : null}
    </Link>
  );
}

/** Flat white card: separation comes from the page/surface step, not a shadow. */
export function Card({ children, className, as: Tag = "div" }: { children: ReactNode; className?: string; as?: "div" | "section" | "article" | "li" }) {
  return <Tag className={cx("rounded-xl bg-surface p-5", className)}>{children}</Tag>;
}

/** Card styles for a card that navigates: a hairline and soft shadow on hover, nothing moves. */
export const cardLinkClass =
  "block rounded-xl border border-transparent bg-surface p-5 transition-[border-color,box-shadow] hover:border-hairline hover:shadow-[0_4px_16px_rgb(0_0_0/0.05)]";

/** A tappable list row inside a card. */
export const rowClass = "flex min-h-14 items-center gap-3 px-5 py-4 transition-colors hover:bg-sunken";

/**
 * Segmented tabs (PRD: full-width equal parts on phones, content-width from 1024).
 * Links, so each tab is its own URL.
 */
export function Tabs({ items, label }: { items: { href: string; label: string; active: boolean }[]; label: string }) {
  return (
    <nav aria-label={label} className="mb-6">
      <ul className="flex h-[46px] gap-1 rounded-2xl bg-hairline p-1 lg:inline-flex">
        {items.map((t) => (
          <li key={t.href} className="flex-1 lg:flex-none">
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              className={cx(
                "flex h-full items-center justify-center rounded-[13px] px-3 text-[15px] font-medium tracking-[-0.02em] whitespace-nowrap transition-colors duration-[120ms] lg:px-5",
                t.active ? "bg-inverse text-on-inverse" : "text-ink-secondary hover:text-ink",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
