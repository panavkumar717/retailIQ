"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { MoreVertical } from "lucide-react";

export interface ActionMenuItem {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  /** Hint shown on the right, e.g. a count. */
  hint?: string;
  danger?: boolean;
  disabled?: boolean;
  /** Draw a divider above this item. */
  separator?: boolean;
  hidden?: boolean;
}

const MENU_WIDTH = 224;

/**
 * Single "⋯" button that opens a dropdown of row actions.
 * The menu is position:fixed so table/card `overflow-hidden` never clips it,
 * and it flips upward when there is no room below.
 */
export function ActionMenu({
  items,
  label = "Actions",
}: {
  items: ActionMenuItem[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number }>({ left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const visible = items.filter((i) => !i.hidden);

  const toggle = () => {
    if (open) return setOpen(false);
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const estHeight = visible.length * 40 + 16;
    const left = Math.max(8, Math.min(window.innerWidth - MENU_WIDTH - 8, r.right - MENU_WIDTH));
    if (window.innerHeight - r.bottom < estHeight + 12) {
      setPos({ bottom: window.innerHeight - r.top + 4, left });
    } else {
      setPos({ top: r.bottom + 4, left });
    }
    setOpen(true);
  };

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border text-ink-secondary transition-colors hover:bg-bg-secondary focus:outline-none focus:ring-2 focus:ring-accent-olive/20 ${
          open ? "bg-bg-secondary border-border-strong" : "border-border-warm bg-white"
        }`}
      >
        <MoreVertical className="h-4 w-4" />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          style={{ position: "fixed", width: MENU_WIDTH, ...pos }}
          className="z-[60] rounded-xl border border-border-warm bg-white py-1.5 shadow-[0_8px_24px_rgba(41,43,39,0.14)]"
        >
          {visible.map((item) => {
            const Icon = item.icon;
            return (
              <React.Fragment key={item.label}>
                {item.separator && <div className="my-1.5 border-t border-border-warm" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    close();
                    item.onClick();
                  }}
                  className={`flex w-full items-center gap-3 px-3.5 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    item.danger
                      ? "text-status-danger hover:bg-status-danger-bg"
                      : "text-ink-primary hover:bg-bg-secondary disabled:hover:bg-transparent"
                  }`}
                >
                  {Icon && (
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        item.danger ? "text-status-danger" : "text-ink-secondary"
                      }`}
                    />
                  )}
                  <span className="flex-1">{item.label}</span>
                  {item.hint && (
                    <span className="rounded-full bg-bg-secondary px-1.5 text-[11px] font-medium text-ink-secondary">
                      {item.hint}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </>
  );
}
