"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Film,
  HelpCircle,
  Volume2,
  Waves,
} from "lucide-react";
import { formatSingaporeTime, sanitizeUiCopy } from "@/core/copy-guard";
import { ASPECT_META } from "@/core/presets";
import type { VerifiedClaim, VideoModality } from "@/core/types";

export interface UploadedKeyFramePreview {
  timestamp: string;
  dataUrl: string;
}

export interface VideoEvidenceCardProps {
  youtubeUrl?: string | null;
  uploadedFrames?: UploadedKeyFramePreview[];
  claims: VerifiedClaim[];
  wrongVenue?: boolean;
  selectedClaimId?: string | null;
  onSelectClaim?: (claimId: string) => void;
}

function getModalityBadge(modality?: VideoModality): {
  label: string;
  classes: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
} {
  if (modality === "audio") {
    return {
      label: "Audio",
      classes:
        "bg-[var(--iw-cloud-soft)] text-[var(--iw-cloud)] border-[var(--iw-cloud-border)]",
      Icon: Volume2,
    };
  }
  if (modality === "audiovisual") {
    return {
      label: "Audio-Visual",
      classes:
        "bg-[var(--iw-brand-soft)] text-[var(--iw-brand)] border-[var(--iw-brand-border)]",
      Icon: Waves,
    };
  }
  return {
    label: "Visual",
    classes:
      "bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)] border-[var(--iw-border)]",
    Icon: Film,
  };
}

function parseTimestampSeconds(ts: string): number {
  const parts = ts.split(":").map((n) => Number.parseInt(n, 10));
  if (parts.length === 2 && parts.every(Number.isFinite)) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3 && parts.every(Number.isFinite)) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}

function buildYouTubeTimestampUrl(baseUrl: string, ts: string): string {
  const secs = parseTimestampSeconds(ts);
  try {
    const parsed = new URL(baseUrl);
    if (secs > 0) {
      parsed.searchParams.set("t", `${secs}s`);
    }
    return parsed.toString();
  } catch {
    return baseUrl;
  }
}

export function VideoEvidenceCard({
  youtubeUrl,
  uploadedFrames = [],
  claims,
  wrongVenue = false,
  selectedClaimId,
  onSelectClaim,
}: VideoEvidenceCardProps) {
  const videoClaims = useMemo(
    () =>
      claims
        .filter(
          (c) =>
            Boolean(c.videoTimestamp) ||
            c.sourceType === "video_audiovisual" ||
            (c.sourceType === "community_verified_media" &&
              Boolean(c.videoTimestamp)),
        )
        .sort((a, b) =>
          (a.videoTimestamp ?? "").localeCompare(b.videoTimestamp ?? ""),
        ),
    [claims],
  );

  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(
    null,
  );
  const activeClaimId = selectedClaimId ?? internalSelectedId;

  const activeClaim = useMemo(() => {
    if (videoClaims.length === 0) return null;
    return (
      videoClaims.find((c) => c.id === activeClaimId) ?? videoClaims[0]
    );
  }, [videoClaims, activeClaimId]);

  const frameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of uploadedFrames) {
      map.set(f.timestamp, f.dataUrl);
    }
    for (const c of videoClaims) {
      if (
        c.videoTimestamp &&
        c.photoThumbnailData &&
        !map.has(c.videoTimestamp)
      ) {
        map.set(c.videoTimestamp, c.photoThumbnailData);
      }
    }
    return map;
  }, [uploadedFrames, videoClaims]);

  const handleSelect = (claimId: string) => {
    setInternalSelectedId(claimId);
    onSelectClaim?.(claimId);
  };

  if (
    !youtubeUrl &&
    uploadedFrames.length === 0 &&
    videoClaims.length === 0 &&
    !wrongVenue
  ) {
    return (
      <section className="app-card p-4">
        <div className="flex items-center gap-2">
          <Film className="h-[18px] w-[18px] text-[var(--iw-ink-secondary)]" strokeWidth={1.75} aria-hidden="true" />
          <h3 className="text-base font-semibold text-[var(--iw-ink)]">
            Walkthrough video notes
          </h3>
        </div>
        <p className="mt-1.5 text-sm text-[var(--iw-ink-secondary)]">
          No walkthrough video yet. Add a YouTube link or short clip in the plan
          builder to check entry steps, lighting, and noise.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Video and audio-visual timeline evidence"
      className="app-card space-y-3 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Film className="h-[18px] w-[18px] text-[var(--iw-brand)]" strokeWidth={1.75} aria-hidden="true" />
          <h3 className="text-base font-semibold text-[var(--iw-ink)]">
            Walkthrough video notes
          </h3>
        </div>

        {youtubeUrl && (
          <a
            href={youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="app-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[var(--iw-brand-border)] bg-[var(--iw-brand-soft)] px-3 py-1.5 text-xs font-medium text-[var(--iw-brand)]"
          >
            <span>Open YouTube</span>
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </a>
        )}
      </div>

      {wrongVenue && (
        <div
          role="alert"
          className="rounded-[10px] border border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] p-3 text-xs text-[var(--iw-danger-ink)]"
        >
          <p className="font-semibold">
            Video skipped (different place)
          </p>
          <p className="mt-0.5">
            This clip didn&apos;t match the place you searched, so we left it
            out of the score.
          </p>
        </div>
      )}

      {/* Browser-sampled key-frame rail */}
      {(uploadedFrames.length > 0 || frameMap.size > 0) && (
        <div>
          <p className="mb-1.5 text-xs font-medium text-[var(--iw-ink-muted)]">
            Video frames
          </p>
          <div className="touch-rail gap-2 pb-1">
            {(uploadedFrames.length > 0
              ? uploadedFrames
              : Array.from(frameMap.entries()).map(([timestamp, dataUrl]) => ({
                  timestamp,
                  dataUrl,
                }))
            ).map((frame) => {
              const matchingClaim = videoClaims.find(
                (c) => c.videoTimestamp === frame.timestamp,
              );
              const isHighlighted =
                activeClaim?.videoTimestamp === frame.timestamp;
              return (
                <button
                  key={frame.timestamp}
                  type="button"
                  onClick={() => {
                    if (matchingClaim) handleSelect(matchingClaim.id);
                  }}
                  className={`touch-rail-item app-press overflow-hidden rounded-[10px] border-[1.5px] bg-[var(--iw-canvas)] text-left ${
                    isHighlighted
                      ? "border-[var(--iw-brand)] ring-1 ring-[var(--iw-brand)]"
                      : "border-[var(--iw-border)]"
                  }`}
                >
                  <img
                    src={frame.dataUrl}
                    alt={`Key frame at ${frame.timestamp}`}
                    className="h-20 w-32 object-cover"
                  />
                  <div className="flex items-center justify-between px-2 py-1 font-mono text-[11px] tabular-nums text-[var(--iw-ink)]">
                    <span>{frame.timestamp}</span>
                    {matchingClaim && (
                      <span className="text-[var(--iw-brand)]">Pinned</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Horizontal clickable MM:SS timeline rail */}
      {videoClaims.length === 0 ? (
        <p className="text-sm text-[var(--iw-ink-secondary)]">
          No entry, noise, or lighting details spotted in this clip.
        </p>
      ) : (
        <div className="space-y-3">
          <div
            role="list"
            aria-label="Audio-visual timestamp observations"
            className="touch-rail gap-2 pb-1"
          >
            {videoClaims.map((claim) => {
              const mod = getModalityBadge(claim.videoModality);
              const ModIcon = mod.Icon;
              const isSelected = activeClaim?.id === claim.id;

              const polarityColor =
                claim.polarity > 0
                  ? "border-[var(--iw-ok-border)]"
                  : claim.polarity < 0
                    ? "border-[var(--iw-danger-border)]"
                    : "border-[var(--iw-warn-border)]";

              return (
                <button
                  key={claim.id}
                  type="button"
                  onClick={() => handleSelect(claim.id)}
                  className={`touch-rail-item app-press inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-[10px] border-[1.5px] px-3 py-2 text-left text-xs font-medium ${
                    isSelected
                      ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-ink)]"
                      : `bg-[var(--iw-canvas)] text-[var(--iw-ink)] ${polarityColor}`
                  }`}
                >
                  <span className="tabular-nums inline-flex items-center gap-1 rounded-[6px] bg-[var(--iw-ink)] px-2 py-0.5 font-mono text-[11px] text-[var(--iw-ink-inverse)]">
                    <Clock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    {claim.videoTimestamp ?? "00:00"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${mod.classes}`}
                  >
                    <ModIcon className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    {mod.label}
                  </span>
                  <span>{ASPECT_META[claim.aspect].label}</span>
                </button>
              );
            })}
          </div>

          {activeClaim && (
            <div className="rounded-[12px] border border-[var(--iw-border)] bg-[var(--iw-canvas)] p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-medium tabular-nums text-[var(--iw-ink)]">
                  {activeClaim.videoTimestamp ?? "00:00"}
                </span>
                <span className="text-sm font-medium text-[var(--iw-ink)]">
                  {ASPECT_META[activeClaim.aspect].label}
                </span>
                {activeClaim.polarity > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--iw-ok-ink)]">
                    <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    Confirmed
                  </span>
                ) : activeClaim.polarity < 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--iw-danger-ink)]">
                    <AlertTriangle className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    Barrier found
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--iw-warn-border)] bg-[var(--iw-warn-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--iw-warn-ink)]">
                    <HelpCircle className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    Mixed
                  </span>
                )}
                {activeClaim.fromCommunityCache && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--iw-ok-ink)]">
                    <Database className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    Saved clip
                  </span>
                )}
              </div>

              <p className="mt-1.5 text-sm text-[var(--iw-ink)]">
                {sanitizeUiCopy(activeClaim.quoteOrNote)}
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[var(--iw-ink-muted)]">
                <span>
                  Noted:{" "}
                  {activeClaim.observedAtUtc
                    ? formatSingaporeTime(activeClaim.observedAtUtc)
                    : "Undated video"}
                </span>
                {activeClaim.appliesWhen &&
                  activeClaim.appliesWhen !== "always" && (
                    <span>When: {activeClaim.appliesWhen}</span>
                  )}
                {youtubeUrl && activeClaim.videoTimestamp && (
                  <a
                    href={buildYouTubeTimestampUrl(
                      youtubeUrl,
                      activeClaim.videoTimestamp,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[var(--iw-brand)] underline"
                  >
                    Jump to {activeClaim.videoTimestamp}
                    <ExternalLink className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
