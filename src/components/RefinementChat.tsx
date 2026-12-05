"use client";

import React, { useRef, useState } from "react";
import {
  ArrowUpRight,
  Loader2,
  Mic,
  Send,
  Square,
} from "lucide-react";
import { isCloudAiReady } from "@/ai/firebase-client";
import { parseConversationalRefinement } from "@/ai/tasks";
import { sanitizeUiCopy } from "@/core/copy-guard";
import type {
  AnonymousRequirementSet,
  JourneyContext,
  PlanRefinementDelta,
} from "@/core/types";
import {
  startVoiceRecording,
  type VoiceRecordingHandle,
} from "@/lib/media-utils";

export interface RefinementChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  appliedChanges?: string[];
  scoreBefore?: number;
  scoreAfter?: number;
}

export interface RefinementChatProps {
  currentJourney: JourneyContext;
  currentRequirements: AnonymousRequirementSet;
  currentTotalScore: number;
  isReevaluating: boolean;
  onApplyRefinement: (
    delta: PlanRefinementDelta,
  ) => Promise<{ newTotalScore: number } | null>;
  inSheet?: boolean;
}

const STARTER_PROMPTS = [
  "Take Grab instead and keep it under $25/pax",
  "We'll need a quiet corner",
  "Move to 3pm and allow 50 mins travel",
];

export function RefinementChat({
  currentJourney,
  currentRequirements,
  currentTotalScore,
  isReevaluating,
  onApplyRefinement,
  inSheet = false,
}: RefinementChatProps) {
  const [messages, setMessages] = useState<RefinementChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const recordingRef = useRef<VoiceRecordingHandle | null>(null);

  const runRefinement = async (params: {
    text?: string;
    audio?: { base64: string; mimeType: string };
    displayUserText: string;
  }) => {
    setErrorMsg(null);
    if (!isCloudAiReady()) {
      setErrorMsg(
        "Chat tweaks need the server Gemini key (see ENV_SETUP.md). You can still edit the time or tap Apply on any top fix.",
      );
      return;
    }

    setIsProcessing(true);
    const scoreBefore = Math.round(currentTotalScore);

    try {
      const delta = await parseConversationalRefinement({
        text: params.text,
        audio: params.audio,
        currentJourney,
        currentRequirements,
      });

      const updated = await onApplyRefinement(delta);
      const scoreAfter = updated
        ? Math.round(updated.newTotalScore)
        : scoreBefore;

      setMessages((prev) => [
        ...prev,
        {
          id: `u-${Date.now()}`,
          role: "user",
          text: params.displayUserText,
        },
        {
          id: `a-${Date.now() + 1}`,
          role: "assistant",
          text: sanitizeUiCopy(delta.assistantReply),
          appliedChanges: delta.appliedChanges.map(sanitizeUiCopy),
          scoreBefore,
          scoreAfter,
        },
      ]);
      setInputText("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Couldn't update the plan just now. Try again.",
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSubmitText = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isProcessing || isReevaluating) return;
    void runRefinement({ text: trimmed, displayUserText: trimmed });
  };

  const handleVoiceToggle = async () => {
    setErrorMsg(null);
    if (isRecording && recordingRef.current) {
      setIsRecording(false);
      try {
        const recorded = await recordingRef.current.stop();
        recordingRef.current = null;
        await runRefinement({
          audio: {
            base64: recorded.base64,
            mimeType: recorded.mimeType,
          },
          displayUserText: "Voice update",
        });
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Couldn't process that voice clip.",
        );
      }
      return;
    }

    try {
      const handle = await startVoiceRecording();
      recordingRef.current = handle;
      setIsRecording(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Mic access is blocked. Allow microphone access in your browser.",
      );
    }
  };

  return (
    <div className={inSheet ? "space-y-4" : "app-card space-y-4 p-4"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--iw-ink-secondary)]">
          Speak or type a tweak to transport, time, budget, or needs to re-score
          right away.
        </p>
        <span className="rounded-full border border-[var(--iw-cloud-border)] bg-[var(--iw-cloud-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--iw-cloud)]">
          Anonymous needs
        </span>
      </div>

      {/* Horizontal touch rail of starter prompts */}
      <div className="touch-rail gap-2 pb-1">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={isProcessing || isReevaluating}
            onClick={() =>
              void runRefinement({ text: prompt, displayUserText: prompt })
            }
            className="touch-rail-item app-press min-h-[44px] whitespace-nowrap rounded-[10px] border border-[var(--iw-border)] bg-[var(--iw-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--iw-ink)] disabled:opacity-50"
          >
            &ldquo;{prompt}&rdquo;
          </button>
        ))}
      </div>

      {/* Message thread */}
      {messages.length > 0 && (
        <div className="max-h-64 space-y-2.5 overflow-y-auto rounded-[12px] border border-[var(--iw-border)] bg-[var(--iw-canvas)] p-3">
          {messages.map((msg) => {
            if (msg.role === "user") {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-[12px] bg-[var(--iw-brand)] px-3.5 py-2 text-sm text-[var(--iw-brand-ink)]">
                    {msg.text}
                  </div>
                </div>
              );
            }

            const delta =
              msg.scoreAfter !== undefined && msg.scoreBefore !== undefined
                ? msg.scoreAfter - msg.scoreBefore
                : 0;

            return (
              <div
                key={msg.id}
                className="max-w-[92%] rounded-[12px] border border-[var(--iw-border)] bg-[var(--iw-surface)] p-3 text-sm text-[var(--iw-ink)]"
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--iw-brand)]">
                    Plan updated
                  </span>
                  {msg.scoreAfter !== undefined && (
                    <span
                      className={`tabular-nums inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs font-medium ${
                        delta > 0
                          ? "border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]"
                          : delta < 0
                            ? "border-[var(--iw-warn-border)] bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)]"
                            : "border-[var(--iw-border)] bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)]"
                      }`}
                    >
                      <ArrowUpRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      {msg.scoreBefore} → {msg.scoreAfter} (
                      {delta >= 0 ? `+${delta}` : delta})
                    </span>
                  )}
                </div>
                <p>{msg.text}</p>
                {msg.appliedChanges && msg.appliedChanges.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-[var(--iw-ink-secondary)]">
                    {msg.appliedChanges.map((change, idx) => (
                      <li key={idx}>{change}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {errorMsg && (
        <p
          role="alert"
          className="rounded-[10px] border border-[var(--iw-warn-border)] bg-[var(--iw-warn-soft)] px-3 py-2.5 text-xs font-medium text-[var(--iw-warn-ink)]"
        >
          {errorMsg}
        </p>
      )}

      {/* Sticky input bar */}
      <form
        onSubmit={handleSubmitText}
        className="flex items-center gap-2 border-t border-[var(--iw-border)] pt-3"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          disabled={isProcessing || isReevaluating}
          placeholder="e.g. Take Grab, cap at $25, add quiet corner"
          aria-label="Type plan adjustment"
          className="min-h-[48px] flex-1 rounded-[10px] border-[1.5px] border-[var(--iw-border-strong)] bg-[var(--iw-surface)] px-3 text-[16px] text-[var(--iw-ink)] placeholder:text-[var(--iw-ink-muted)]"
        />

        <button
          type="button"
          onClick={handleVoiceToggle}
          disabled={isProcessing || isReevaluating}
          aria-pressed={isRecording}
          aria-label={isRecording ? "Stop and apply" : "Speak update"}
          className={`app-press inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] border-[1.5px] ${
            isRecording
              ? "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]"
              : "border-[var(--iw-cloud-border)] bg-[var(--iw-cloud-soft)] text-[var(--iw-cloud)]"
          }`}
        >
          {isRecording ? (
            <Square className="h-4 w-4 fill-current" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Mic className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>

        <button
          type="submit"
          disabled={!inputText.trim() || isProcessing || isReevaluating}
          aria-label="Apply refinement"
          className="app-press inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-[10px] bg-[var(--iw-brand)] px-4 text-sm font-medium text-[var(--iw-brand-ink)] disabled:opacity-50"
        >
          {isProcessing || isReevaluating ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <>
              <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Apply</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
