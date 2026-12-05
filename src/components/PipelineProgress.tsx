"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Loader2,
  Lock,
  SkipForward,
} from "lucide-react";

export type PipelineStepId =
  | "anonymizer"
  | "cache"
  | "maps"
  | "gemini_cloud"
  | "server_gate"
  | "local_summary";

export type PipelineStepStatus =
  | "pending"
  | "active"
  | "done"
  | "skipped"
  | "error";

export interface PipelineStepState {
  id: PipelineStepId;
  status: PipelineStepStatus;
  detail?: string;
}

export interface PipelineProgressProps {
  steps: PipelineStepState[];
  mode: "vet" | "find";
  venueLabel?: string;
}

interface StepMeta {
  number: number;
  title: string;
  badgeLabel: string;
  badgeClasses: string;
  isLocal: boolean;
}

const STEP_META: Record<PipelineStepId, StepMeta> = {
  anonymizer: {
    number: 1,
    title: "Strip personal details",
    badgeLabel: "Local",
    badgeClasses:
      "bg-[var(--iw-local-soft)] text-[var(--iw-local)] border-[var(--iw-local-border)]",
    isLocal: true,
  },
  cache: {
    number: 2,
    title: "Saved community notes",
    badgeLabel: "Saved",
    badgeClasses:
      "bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)] border-[var(--iw-border)]",
    isLocal: false,
  },
  maps: {
    number: 3,
    title: "Google Maps & MRT walk",
    badgeLabel: "Maps",
    badgeClasses:
      "bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)] border-[var(--iw-border)]",
    isLocal: false,
  },
  gemini_cloud: {
    number: 4,
    title: "Review photos & video",
    badgeLabel: "Public data",
    badgeClasses:
      "bg-[var(--iw-cloud-soft)] text-[var(--iw-cloud)] border-[var(--iw-cloud-border)]",
    isLocal: false,
  },
  server_gate: {
    number: 5,
    title: "Verify facts & score fit",
    badgeLabel: "Verified",
    badgeClasses:
      "bg-[var(--iw-surface-alt)] text-[var(--iw-ink)] border-[var(--iw-border)]",
    isLocal: false,
  },
  local_summary: {
    number: 6,
    title: "Write family summary",
    badgeLabel: "Local Nano",
    badgeClasses:
      "bg-[var(--iw-local-soft)] text-[var(--iw-local)] border-[var(--iw-local-border)]",
    isLocal: true,
  },
};

export const DEFAULT_PIPELINE_STEPS: PipelineStepState[] = [
  { id: "anonymizer", status: "pending" },
  { id: "cache", status: "pending" },
  { id: "maps", status: "pending" },
  { id: "gemini_cloud", status: "pending" },
  { id: "server_gate", status: "pending" },
  { id: "local_summary", status: "pending" },
];

export function PipelineProgress({
  steps,
  mode,
  venueLabel,
}: PipelineProgressProps) {
  const doneCount = steps.filter(
    (s) => s.status === "done" || s.status === "skipped",
  ).length;

  return (
    <section
      aria-live="polite"
      aria-label="Live vetting and privacy pipeline progress"
      className="app-card p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-[var(--iw-ink)]">
            {mode === "vet"
              ? `Checking ${venueLabel ? venueLabel : "place"}`
              : "Finding & ranking Singapore places"}
          </h2>
          <p className="text-xs text-[var(--iw-ink-muted)]">
            Only anonymous needs and public place info leave your device.
          </p>
        </div>
        <span className="tabular-nums shrink-0 rounded-full border border-[var(--iw-border)] bg-[var(--iw-canvas)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--iw-ink)]">
          {doneCount}/{steps.length}
        </span>
      </div>

      <ol className="divide-y divide-[var(--iw-border)]">
        {steps.map((step) => {
          const meta = STEP_META[step.id];
          const isActive = step.status === "active";
          const isDone = step.status === "done";
          const isError = step.status === "error";
          const isSkipped = step.status === "skipped";

          return (
            <li
              key={step.id}
              className="flex items-start gap-3 py-2.5 first:pt-1 last:pb-1"
            >
              <div className="mt-0.5 shrink-0" aria-hidden="true">
                {isActive && (
                  <Loader2
                    className="h-[18px] w-[18px] animate-spin text-[var(--iw-brand)]"
                    strokeWidth={1.75}
                  />
                )}
                {isDone && (
                  <CheckCircle2
                    className="h-[18px] w-[18px] text-[var(--iw-ok)]"
                    strokeWidth={1.75}
                  />
                )}
                {isError && (
                  <AlertTriangle
                    className="h-[18px] w-[18px] text-[var(--iw-danger)]"
                    strokeWidth={1.75}
                  />
                )}
                {isSkipped && (
                  <SkipForward
                    className="h-[18px] w-[18px] text-[var(--iw-ink-muted)]"
                    strokeWidth={1.75}
                  />
                )}
                {step.status === "pending" && (
                  <Circle
                    className="h-[18px] w-[18px] text-[var(--iw-border-strong)]"
                    strokeWidth={1.75}
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-sm font-medium text-[var(--iw-ink)]">
                    {meta.number}. {meta.title}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClasses}`}
                  >
                    {meta.isLocal && (
                      <Lock className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>{meta.badgeLabel}</span>
                  </span>
                </div>
                {step.detail && (
                  <p className="mt-0.5 text-xs text-[var(--iw-ink-muted)]">
                    {step.detail}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
