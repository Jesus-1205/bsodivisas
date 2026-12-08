import { useEffect, useRef, useState } from "react";
import { CalculatorContent } from "./CalculatorContent";
import type { RatesMap } from "../types";

export interface CalculatorDrawerProps {
  open: boolean;
  rates: RatesMap | null;
  referenceIso: string | null;
  onClose: () => void;
}

const CLOSE_FALLBACK_MS = 320;

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function CalculatorDrawer({
  open,
  rates,
  referenceIso,
  onClose,
}: CalculatorDrawerProps) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }

    setVisible(false);
    const timer = window.setTimeout(() => setMounted(false), CLOSE_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!mounted) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [mounted]);

  useEffect(() => {
    if (!mounted) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mounted, onClose]);

  useEffect(() => {
    if (!visible) return;
    if (window.matchMedia("(min-width: 860px)").matches) {
      amountInputRef.current?.focus();
    } else {
      closeButtonRef.current?.focus();
    }
  }, [visible]);

  if (!mounted) return null;

  const handleTransitionEnd = (event: React.TransitionEvent<HTMLDivElement>) => {
    if (event.target !== panelRef.current) return;
    if (event.propertyName !== "transform") return;
    if (open) return;
    setMounted(false);
  };

  const handlePanelKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const panel = panelRef.current;
    if (!panel) return;

    const focusables = Array.from(
      panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter((node) => node.offsetParent !== null || node === document.activeElement);
    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className={`calculator-layer${visible ? " is-open" : ""}`}>
      <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className="calculator-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="calculator-title"
        onTransitionEnd={handleTransitionEnd}
        onKeyDown={handlePanelKeyDown}
      >
        <header className="calculator-header">
          <h2 id="calculator-title" className="calculator-title">
            Calculadora rápida
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            className="drawer-close"
            onClick={onClose}
            aria-label="Cerrar calculadora"
          >
            ×
          </button>
        </header>
        <CalculatorContent
          rates={rates}
          referenceIso={referenceIso}
          amountInputRef={amountInputRef}
        />
      </div>
    </div>
  );
}
