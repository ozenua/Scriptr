"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button, cx } from "@/components/ui";

/**
 * One overlay for forms and anything long (PRD: Drawer specifics).
 * Below 1024 it is a bottom sheet; from 1024 it is a 480-wide right drawer.
 * Built on <dialog>, so focus is trapped, Esc closes it and focus returns to the trigger.
 * Never open a drawer or a confirmation on top of one.
 */
const CloseCtx = createContext<() => void>(() => {});

/** Lets a form inside a drawer close it once it has saved. */
export const useCloseDrawer = () => useContext(CloseCtx);

export function Drawer({
  open,
  onClose,
  title,
  description,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="drawer bg-surface text-left text-ink"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A click on the scrim (the dialog box itself, outside the panel) closes it.
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <CloseCtx.Provider value={onClose}>
        <div className="flex max-h-[inherit] min-h-0 flex-col lg:h-full">
          <div className="mx-auto mt-3 h-1.5 w-10 shrink-0 rounded-full bg-line-strong lg:hidden" aria-hidden />
          <header className="flex shrink-0 items-start justify-between gap-4 px-6 pt-4 pb-4 lg:pt-7">
            <div className="min-w-0">
              <h2 id={titleId} className="text-xl font-bold">{title}</h2>
              {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid size-8 shrink-0 place-items-center rounded-full bg-sunken text-ink hover:bg-sunken-hover"
            >
              <X className="size-4" aria-hidden />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">{open ? children : null}</div>
          {footer ? (
            <div className="shrink-0 border-t border-hairline px-6 pt-4 pb-[calc(24px+env(safe-area-inset-bottom))] lg:pb-6">{footer}</div>
          ) : null}
        </div>
      </CloseCtx.Provider>
    </dialog>
  );
}

/** A trigger plus its drawer, for server pages that only need to open a form. */
export function DrawerButton({
  label,
  title,
  description,
  children,
  variant = "secondary",
  size,
  className,
  icon,
}: {
  label: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
  /** Replaces the button look entirely, e.g. for a dashed "New group" card. */
  className?: string;
  icon?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {className ? (
        <button type="button" onClick={() => setOpen(true)} className={cx(className)}>
          {icon}
          {label}
        </button>
      ) : (
        <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>
          {icon}
          {label}
        </Button>
      )}
      <Drawer open={open} onClose={() => setOpen(false)} title={title} description={description}>
        {children}
      </Drawer>
    </>
  );
}
