"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ALargeSmall,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
} from "lucide-react";
import {
  speakTextReadAloud,
  type SpeakTextReadAloudOptions,
} from "@/ai/tasks";

export interface AccessibilityContextValue {
  largeText: boolean;
  setLargeText: (enabled: boolean) => void;
  toggleLargeText: () => void;
  calmMode: boolean;
  setCalmMode: (enabled: boolean) => void;
  toggleCalmMode: () => void;
  isSpeaking: boolean;
  speak: (text: string, options?: SpeakTextReadAloudOptions) => Promise<void>;
  stopSpeaking: () => void;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(
  null,
);

const LARGE_TEXT_KEY = "inclusiwe:large-text";
const CALM_MODE_KEY = "inclusiwe:calm-mode";

export function AccessibilityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [largeText, setLargeTextState] = useState(false);
  const [calmMode, setCalmModeState] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const activeStopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    try {
      const savedLarge = window.localStorage.getItem(LARGE_TEXT_KEY);
      const savedCalm = window.localStorage.getItem(CALM_MODE_KEY);
      if (savedLarge === "true") setLargeTextState(true);
      if (savedCalm === "true") setCalmModeState(true);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("large-text", largeText);
    try {
      window.localStorage.setItem(LARGE_TEXT_KEY, String(largeText));
    } catch {
      // Ignore storage errors
    }
  }, [largeText]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("calm-mode", calmMode);
    try {
      window.localStorage.setItem(CALM_MODE_KEY, String(calmMode));
    } catch {
      // Ignore storage errors
    }
  }, [calmMode]);

  const stopSpeaking = useCallback(() => {
    if (activeStopRef.current) {
      try {
        activeStopRef.current();
      } catch {
        // Ignore stop errors
      }
      activeStopRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    async (text: string, options?: SpeakTextReadAloudOptions) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      stopSpeaking();
      setIsSpeaking(true);

      try {
        const handle = await speakTextReadAloud(cleaned, options);
        activeStopRef.current = handle.stop;
      } catch {
        setIsSpeaking(false);
        activeStopRef.current = null;
      }
    },
    [stopSpeaking],
  );

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [stopSpeaking]);

  const setLargeText = useCallback((enabled: boolean) => {
    setLargeTextState(enabled);
  }, []);

  const toggleLargeText = useCallback(() => {
    setLargeTextState((prev) => !prev);
  }, []);

  const setCalmMode = useCallback((enabled: boolean) => {
    setCalmModeState(enabled);
  }, []);

  const toggleCalmMode = useCallback(() => {
    setCalmModeState((prev) => !prev);
  }, []);

  const value = useMemo<AccessibilityContextValue>(
    () => ({
      largeText,
      setLargeText,
      toggleLargeText,
      calmMode,
      setCalmMode,
      toggleCalmMode,
      isSpeaking,
      speak,
      stopSpeaking,
    }),
    [
      largeText,
      setLargeText,
      toggleLargeText,
      calmMode,
      setCalmMode,
      toggleCalmMode,
      isSpeaking,
      speak,
      stopSpeaking,
    ],
  );

  return (
    <AccessibilityContext.Provider value={value}>
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error(
      "useAccessibility must be used within an AccessibilityProvider",
    );
  }
  return ctx;
}

export interface AccessibilityToolbarProps {
  nanoStatus?: "available" | "downloadable" | "unavailable";
  ledgerCount?: number;
  onOpenLedger?: () => void;
}

export function AccessibilityToolbar({
  nanoStatus = "unavailable",
  ledgerCount = 0,
  onOpenLedger,
}: AccessibilityToolbarProps) {
  const {
    largeText,
    toggleLargeText,
    calmMode,
    toggleCalmMode,
    isSpeaking,
    stopSpeaking,
  } = useAccessibility();

  const nanoConfig =
    nanoStatus === "available"
      ? {
          label: "Gemini Nano Ready",
          className:
            "bg-[var(--iw-local-soft)] text-[var(--iw-local)] border-[var(--iw-local-border)]",
        }
      : nanoStatus === "downloadable"
        ? {
            label: "Gemini Nano Downloadable — Fail-Closed",
            className:
              "bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)] border-[var(--iw-warn-border)]",
          }
        : {
            label: "On-Device Unavailable — Fail-Closed",
            className:
              "bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)] border-[var(--iw-border)]",
          };

  return (
    <header className="sticky top-0 z-30 border-b-[1.5px] border-[var(--iw-border)] bg-[var(--iw-canvas)]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 40 40"
            width="40"
            height="40"
            role="img"
            aria-label="InclusiWE logo"
            className="h-10 w-10 shrink-0"
          >
            <rect x="2" y="2" width="36" height="36" rx="10" fill="#0B5D66" />
            <circle cx="14.5" cy="14" r="3.4" fill="#FFFEFB" />
            <circle cx="24" cy="15.2" r="2.6" fill="#E3F2F3" />
            <path
              d="M8.5 25.5 C12.5 21.5, 17.5 21.5, 20.5 24.5 L24 28 L31.5 19"
              fill="none"
              stroke="#FFFEFB"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl tracking-tight">
                <span className="font-serif font-semibold text-[var(--iw-ink)]">
                  Inclusi
                </span>
                <span className="font-sans font-bold tracking-[0.02em] text-[var(--iw-brand)]">
                  WE
                </span>
              </span>
              <span className="rounded-full border border-[var(--iw-border)] bg-[var(--iw-surface)] px-2.5 py-0.5 text-xs font-semibold text-[var(--iw-ink-secondary)]">
                Singapore
              </span>
            </div>
            <p className="text-xs text-[var(--iw-ink-secondary)]">
              Evidence-first outing planning for places &amp; whole journeys
            </p>
          </div>
        </div>

        <nav
          aria-label="Reading, motion, and privacy controls"
          className="flex flex-wrap items-center gap-2"
        >
          <span
            title="On-device Gemini Nano status for private member notes"
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-[1.5px] px-3 py-1.5 text-xs font-semibold ${nanoConfig.className}`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{nanoConfig.label}</span>
          </span>

          <button
            type="button"
            onClick={toggleLargeText}
            aria-pressed={largeText}
            className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border-[1.5px] px-3.5 py-2 text-sm font-semibold transition-colors ${
              largeText
                ? "border-[#0F6E4A] bg-[#0F6E4A] text-white"
                : "border-[#D6D0C4] bg-white text-[#14191F] hover:border-[#0F6E4A]"
            }`}
          >
            <ALargeSmall className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Large Text</span>
          </button>

          <button
            type="button"
            onClick={toggleCalmMode}
            aria-pressed={calmMode}
            className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border-[1.5px] px-3.5 py-2 text-sm font-semibold transition-colors ${
              calmMode
                ? "border-[#0F6E4A] bg-[#0F6E4A] text-white"
                : "border-[#D6D0C4] bg-white text-[#14191F] hover:border-[#0F6E4A]"
            }`}
          >
            <Wind className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Calm Mode</span>
          </button>

          <button
            type="button"
            onClick={stopSpeaking}
            disabled={!isSpeaking}
            aria-label={
              isSpeaking
                ? "Stop read-aloud audio"
                : "Read-aloud audio is idle"
            }
            className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border-[1.5px] px-3.5 py-2 text-sm font-semibold transition-colors ${
              isSpeaking
                ? "border-[#B91C1C] bg-[#FEE2E2] text-[#B91C1C] hover:bg-[#FECACA]"
                : "border-[#D6D0C4] bg-white text-[#5E6873] opacity-80"
            }`}
          >
            {isSpeaking ? (
              <>
                <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Stop Read-Aloud</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Read-Aloud Ready</span>
              </>
            )}
          </button>

          {onOpenLedger && (
            <button
              type="button"
              onClick={onOpenLedger}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-[1.5px] border-[#14191F] bg-white px-3.5 py-2 text-sm font-semibold text-[#14191F] hover:bg-[#F3EFE6]"
            >
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-[#0F6E4A]"
                aria-hidden="true"
              />
              <span>What Left Your Device</span>
              <span className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-[#14191F] px-2 py-0.5 text-xs font-bold text-white">
                {ledgerCount}
              </span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
