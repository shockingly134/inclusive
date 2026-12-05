"use client";

import React, { useEffect } from "react";
import {
  AlertOctagon,
  Cloud,
  Cpu,
  Server,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  formatSingaporeTime,
  type PrivacyInferenceSource,
  type PrivacyLedgerEntry,
} from "@/core";

export interface PrivacyLedgerModalProps {
  open: boolean;
  entries: PrivacyLedgerEntry[];
  onClose: () => void;
  onClear: () => void;
}

function getSourceBadge(source: PrivacyInferenceSource): {
  label: string;
  classes: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (source) {
    case "on_device":
      return {
        label: "On-Device (Local)",
        classes:
          "bg-[var(--iw-local-soft)] text-[var(--iw-local)] border-[var(--iw-local-border)]",
        Icon: Cpu,
      };
    case "in_cloud":
      return {
        label: "Cloud Gemini (Public/Anon)",
        classes:
          "bg-[var(--iw-cloud-soft)] text-[var(--iw-cloud)] border-[var(--iw-cloud-border)]",
        Icon: Cloud,
      };
    case "server_maps":
      return {
        label: "Server Maps Proxy",
        classes:
          "bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)] border-[var(--iw-border-strong)]",
        Icon: Server,
      };
    case "server_gate":
      return {
        label: "Server Evidence Gate",
        classes:
          "bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)] border-[var(--iw-border-strong)]",
        Icon: Server,
      };
    case "blocked_fail_closed":
      return {
        label: "Blocked Fail-Closed",
        classes:
          "bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)] border-[var(--iw-danger-border)]",
        Icon: AlertOctagon,
      };
  }
}

export function PrivacyLedgerModal({
  open,
  entries,
  onClose,
  onClear,
}: PrivacyLedgerModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const sortedEntries = [...entries].sort(
    (a, b) =>
      new Date(b.timestampUtc).getTime() - new Date(a.timestampUtc).getTime(),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14191F]/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-ledger-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-[1.5px] border-[#D6D0C4] bg-[#FAF8F4] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b-[1.5px] border-[#D6D0C4] bg-white px-6 py-4">
          <div>
            <h2
              id="privacy-ledger-title"
              className="font-serif text-2xl font-semibold text-[#14191F]"
            >
              What Left Your Device
            </h2>
            <p className="mt-0.5 text-sm text-[#434C56]">
              Live audit log of every local model call, cloud AI request, and
              server verification step.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy ledger"
            className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border-[1.5px] border-[#D6D0C4] bg-white text-[#14191F] hover:border-[#14191F]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Zero-PII Guarantee Banner */}
        <div className="border-b-[1.5px] border-[#D6D0C4] bg-[#E6F4EE] px-6 py-3.5">
          <div className="flex items-start gap-3">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-[#0F6E4A]"
              aria-hidden="true"
            />
            <div className="text-sm text-[#14191F]">
              <p className="font-semibold text-[#0F6E4A]">
                Zero-PII Outbound Guarantee
              </p>
              <p className="mt-0.5 text-[#14191F]">
                Companion names, exact ages, personal notes, and private voice
                notes stay inside browser IndexedDB and on-device Gemini Nano.
                Cloud and server calls only receive merged anonymous requirement
                chips and public Singapore venue identifiers.
              </p>
            </div>
          </div>
        </div>

        {/* Entries List */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {sortedEntries.length === 0 ? (
            <div className="rounded-xl border-[1.5px] border-dashed border-[#D6D0C4] bg-white p-8 text-center">
              <p className="text-base font-semibold text-[#14191F]">
                No transmissions recorded yet
              </p>
              <p className="mt-1 text-sm text-[#434C56]">
                Run a local note parse, venue check, or venue search to inspect
                exact execution boundaries here.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {sortedEntries.map((entry) => {
                const badge = getSourceBadge(entry.inferenceSource);
                const BadgeIcon = badge.Icon;
                return (
                  <li
                    key={entry.id}
                    className="rounded-xl border-[1.5px] border-[#D6D0C4] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${badge.classes}`}
                        >
                          <BadgeIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>{badge.label}</span>
                        </span>
                        <span className="text-sm font-bold text-[#14191F]">
                          {entry.taskName}
                        </span>
                      </div>
                      <time
                        dateTime={entry.timestampUtc}
                        className="font-mono text-xs font-medium text-[var(--iw-ink-muted)] tabular-nums"
                      >
                        {formatSingaporeTime(entry.timestampUtc)}
                      </time>
                    </div>

                    <div className="mt-2.5 grid gap-1.5 text-sm text-[#434C56]">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        <span>
                          <strong className="font-semibold text-[#14191F]">
                            Model / Handler:
                          </strong>{" "}
                          {entry.modelName}
                        </span>
                        <span>
                          <strong className="font-semibold text-[#14191F]">
                            Status:
                          </strong>{" "}
                          <span
                            className={
                              entry.status === "allowed"
                                ? "font-semibold text-[#0F6E4A]"
                                : "font-semibold text-[#B91C1C]"
                            }
                          >
                            {entry.status === "allowed"
                              ? "Completed"
                              : entry.status === "blocked"
                                ? "Blocked (Fail-Closed)"
                                : "Error"}
                          </span>
                        </span>
                        <span>
                          <strong className="font-semibold text-[#14191F]">
                            Personal Data Sent:
                          </strong>{" "}
                          {entry.containedPersonalData
                            ? "Local-Only (Blocked from Cloud)"
                            : "None (0 PII)"}
                        </span>
                      </div>
                      <p className="rounded-lg border border-[#D6D0C4]/80 bg-[#FAF8F4] px-3 py-2 text-xs text-[#14191F]">
                        {entry.payloadSummary}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t-[1.5px] border-[#D6D0C4] bg-white px-6 py-3.5">
          <span className="text-xs font-medium text-[#5E6873]">
            Showing {sortedEntries.length}{" "}
            {sortedEntries.length === 1 ? "event" : "events"} (Asia/Singapore
            time)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClear}
              disabled={sortedEntries.length === 0}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-[1.5px] border-[#D6D0C4] bg-white px-4 py-2 text-sm font-semibold text-[#B91C1C] hover:border-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Clear Ledger</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border-[1.5px] border-[#14191F] bg-[#14191F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2A323D]"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
