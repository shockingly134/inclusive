"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  ariaLabel?: string;
  footer?: React.ReactNode;
  maxHeight?: "auto" | "half" | "tall" | "full";
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

const SHEET_EXIT_MS = 190;
const DISMISS_DISTANCE_PX = 96;
const DISMISS_VELOCITY_PX_MS = 0.45;

const MAX_HEIGHT_CLASS: Record<
  NonNullable<BottomSheetProps["maxHeight"]>,
  string
> = {
  auto: "max-h-[85dvh] md:max-h-[84dvh]",
  half: "max-h-[62dvh] md:max-h-[72dvh]",
  tall: "max-h-[90dvh] md:max-h-[86dvh]",
  full: "max-h-[94dvh] md:max-h-[90dvh]",
};

let openSheetCount = 0;
let previousBodyOverflow = "";

function isInstantMotionPreferred(): boolean {
  if (typeof window === "undefined") return true;
  if (document.documentElement.classList.contains("calm-mode")) return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'a[href]:not([tabindex="-1"])',
    'button:not([disabled]):not([tabindex="-1"])',
    'input:not([disabled]):not([tabindex="-1"])',
    'select:not([disabled]):not([tabindex="-1"])',
    'textarea:not([disabled]):not([tabindex="-1"])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(",");
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  );
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  ariaLabel,
  footer,
  maxHeight = "tall",
  initialFocusRef,
  children,
}: BottomSheetProps) {
  const titleId = useId();
  const subtitleId = useId();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

  // Direct pointer drag-to-dismiss state (mobile touch sheet)
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartYRef = useRef(0);
  const dragStartTimeRef = useRef(0);
  const activePointerIdRef = useRef<number | null>(null);

  // Sync open -> mounted + closing lifecycle (interruptible exit)
  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (open) {
      setRendered(true);
      setClosing(false);
      setDragY(0);
      setIsDragging(false);
      return;
    }

    if (!rendered) return;

    if (isInstantMotionPreferred()) {
      setRendered(false);
      setClosing(false);
      setDragY(0);
      return;
    }

    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
      setDragY(0);
      closeTimerRef.current = null;
    }, SHEET_EXIT_MS);

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [open, rendered]);

  // Ref-counted body scroll lock across stacked overlays
  useEffect(() => {
    if (!rendered) return;
    if (openSheetCount === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    openSheetCount += 1;

    return () => {
      openSheetCount = Math.max(0, openSheetCount - 1);
      if (openSheetCount === 0) {
        document.body.style.overflow = previousBodyOverflow;
      }
    };
  }, [rendered]);

  // Keep latest callbacks/refs without re-triggering focus effect on parent re-renders
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const initialFocusRefLatest = useRef(initialFocusRef);
  initialFocusRefLatest.current = initialFocusRef;

  // Focus entry, focus trap, Escape key, and focus restore — strictly gated on [open]
  useEffect(() => {
    if (!open) return;

    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const rafId = window.requestAnimationFrame(() => {
      const sheetEl = sheetRef.current;
      // Do not steal focus if the user has already focused an element inside the sheet
      if (sheetEl && sheetEl.contains(document.activeElement)) {
        return;
      }
      const target = initialFocusRefLatest.current?.current ?? sheetEl;
      target?.focus({ preventScroll: true });
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === "Tab" && sheetRef.current) {
        const focusable = getFocusableElements(sheetRef.current);
        if (focusable.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", handleKeyDown);
      previouslyFocusedRef.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  const handleDragPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (closing) return;
    // Only drag-dismiss on mobile bottom-sheet layout (< 768px)
    if (typeof window !== "undefined" && window.innerWidth >= 768) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, select, textarea")) return;

    activePointerIdRef.current = event.pointerId;
    dragStartYRef.current = event.clientY;
    dragStartTimeRef.current = performance.now();
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleDragPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || activePointerIdRef.current !== event.pointerId) return;
    const delta = event.clientY - dragStartYRef.current;
    if (delta >= 0) {
      setDragY(delta);
    } else {
      const abs = Math.abs(delta);
      const damped = (24 * abs) / (abs + 120);
      setDragY(-damped);
    }
  };

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || activePointerIdRef.current !== event.pointerId) return;
    const elapsed = Math.max(1, performance.now() - dragStartTimeRef.current);
    const delta = event.clientY - dragStartYRef.current;
    const velocity = delta / elapsed;

    activePointerIdRef.current = null;
    setIsDragging(false);

    if (
      delta >= DISMISS_DISTANCE_PX ||
      (delta > 24 && velocity >= DISMISS_VELOCITY_PX_MS)
    ) {
      onClose();
    } else {
      setDragY(0);
    }
  };

  if (!rendered || typeof document === "undefined") {
    return null;
  }

  const backdropDimFactor = dragY > 0 ? Math.max(0.35, 1 - dragY / 380) : 1;

  const sheetTransformStyle: React.CSSProperties | undefined =
    isDragging || dragY !== 0
      ? {
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: isDragging
            ? "none"
            : "transform 240ms var(--iw-ease-spring)",
          willChange: "transform",
        }
      : undefined;

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-6 ${
        closing ? "pointer-events-none" : ""
      }`}
    >
      {/* Dimmed warm-inkstone backdrop */}
      <div
        aria-hidden="true"
        onClick={closing ? undefined : onClose}
        style={dragY > 0 ? { opacity: backdropDimFactor } : undefined}
        className={`fixed inset-0 bg-[var(--iw-scrim)] ${
          closing ? "app-backdrop-exit" : "app-backdrop-enter"
        }`}
      />

      {/* Mobile slide-up sheet / Desktop centered rounded-3xl modal card */}
      <div className="relative z-10 flex w-full flex-col justify-end md:max-w-[540px] md:justify-center">
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabel ? undefined : titleId}
          aria-describedby={subtitle ? subtitleId : undefined}
          tabIndex={-1}
          style={sheetTransformStyle}
          className={`flex w-full flex-col overflow-hidden rounded-t-[24px] border-x border-t border-[var(--iw-border-soft)] bg-[var(--iw-canvas)] text-[var(--iw-ink)] shadow-[0_-4px_24px_rgba(26,25,23,0.12),0_-1px_4px_rgba(26,25,23,0.06)] focus:outline-none md:rounded-3xl md:border md:shadow-[0_12px_40px_rgba(26,25,23,0.16),0_2px_8px_rgba(26,25,23,0.06)] ${
            MAX_HEIGHT_CLASS[maxHeight]
          } ${closing ? "app-sheet-exit" : "app-sheet-enter"}`}
        >
          {/* Drag-handle (mobile) + sticky header */}
          <div
            onPointerDown={handleDragPointerDown}
            onPointerMove={handleDragPointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            className="shrink-0 select-none border-b border-[var(--iw-border-soft)] bg-[var(--iw-canvas)] px-5 pt-2.5 pb-3.5 touch-none md:px-6 md:pt-5 md:pb-4 md:touch-auto"
          >
            <div className="mx-auto mb-2.5 flex justify-center md:hidden">
              <span
                aria-hidden="true"
                className="h-1 w-9 rounded-full bg-[var(--iw-border-strong)]/55"
              />
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 pt-0.5">
                <h2
                  id={titleId}
                  className="font-display text-[22px] font-semibold leading-[1.2] text-[var(--iw-ink)]"
                >
                  {title}
                </h2>
                {subtitle && (
                  <p
                    id={subtitleId}
                    className="mt-0.5 text-[13px] leading-relaxed text-[var(--iw-ink-muted)]"
                  >
                    {subtitle}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className="app-hit-target app-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--iw-border-soft)] bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)] hover:border-[var(--iw-border)] hover:text-[var(--iw-ink)]"
              >
                <X
                  className="h-[18px] w-[18px]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* Scrollable content body */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 md:px-6 md:py-5">
            {children}
          </div>

          {/* Optional sticky footer CTA bar */}
          {footer ? (
            <div className="pb-safe shrink-0 border-t border-[var(--iw-border-soft)] bg-[var(--iw-canvas)] px-5 pt-3.5 md:px-6 md:pb-5">
              {footer}
            </div>
          ) : (
            <div className="h-[max(0.5rem,var(--iw-safe-bottom))] shrink-0 bg-[var(--iw-canvas)] md:h-2" />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
