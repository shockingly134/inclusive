"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  Film,
  HelpCircle,
  Lock,
  MapPin,
  MessageSquarePlus,
  OctagonAlert,
  PhoneCall,
  ShieldAlert,
  Sparkles,
  TrainFront,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityToolbar";
import { BottomSheet } from "@/components/BottomSheet";
import { PhotoEvidenceViewer } from "@/components/PhotoEvidenceViewer";
import { InclusiWEMeterBar } from "@/components/RankedAlternativesList";
import { RefinementChat } from "@/components/RefinementChat";
import {
  VideoEvidenceCard,
  type UploadedKeyFramePreview,
} from "@/components/VideoEvidenceCard";
import { formatSingaporeTime, sanitizeUiCopy } from "@/core/copy-guard";
import { ASPECT_META } from "@/core/presets";
import type {
  AspectEvaluation,
  AspectStatus,
  PlanRefinementDelta,
  PracticalFix,
  RequirementTier,
  VenueEvaluationResult,
  VerdictCode,
  VerifiedClaim,
} from "@/core/types";

export interface ResultsDashboardProps {
  evaluation: VenueEvaluationResult;
  reusedCachedCount?: number;
  familySummary: string;
  summaryInferenceSource: "on_device" | "local_template";
  venueQuestions: string[];
  youtubeUrl?: string | null;
  uploadedFrames?: UploadedKeyFramePreview[];
  wrongVenueVideo?: boolean;
  isReevaluating: boolean;
  onApplyFix: (fix: PracticalFix) => void;
  onApplyRefinement: (
    delta: PlanRefinementDelta,
  ) => Promise<{ newTotalScore: number } | null>;
  onBackToPlans?: () => void;
}

type EvidenceTab = "quotes" | "photos" | "video" | "questions";

const VERDICT_STYLE: Record<
  VerdictCode,
  {
    pillClasses: string;
    meterColor: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }
> = {
  evidence_matches: {
    pillClasses:
      "border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]",
    meterColor: "bg-[var(--iw-ok)]",
    Icon: CheckCircle2,
  },
  workable_with_tweaks: {
    pillClasses:
      "border-[var(--iw-warn-border)] bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)]",
    meterColor: "bg-[var(--iw-warn)]",
    Icon: AlertTriangle,
  },
  evidence_flags_blockers: {
    pillClasses:
      "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]",
    meterColor: "bg-[var(--iw-danger)]",
    Icon: OctagonAlert,
  },
  insufficient_evidence: {
    pillClasses:
      "border-[var(--iw-unknown-border)] bg-[var(--iw-unknown-soft)] text-[var(--iw-unknown-ink)]",
    meterColor: "bg-[var(--iw-unknown)]",
    Icon: HelpCircle,
  },
};

const TIER_LABEL: Record<RequirementTier, string> = {
  critical_must: "Critical",
  must: "Must",
  prefer: "Prefer",
};

const FIX_CATEGORY_LABEL: Record<PracticalFix["category"], string> = {
  time_shift: "Timing",
  transport_switch: "Travel",
  entrance_workaround: "Entry route",
  venue_prerequest: "Pre-visit",
  duration_or_budget: "Comfort",
};

const PRIORITY_GROUPS: Array<{
  status: AspectStatus;
  title: string;
  pillClasses: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    status: "concern",
    title: "Barriers to watch",
    pillClasses:
      "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]",
    Icon: OctagonAlert,
  },
  {
    status: "mixed",
    title: "Mixed reports",
    pillClasses:
      "border-[var(--iw-warn-border)] bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)]",
    Icon: AlertTriangle,
  },
  {
    status: "unknown",
    title: "Not checked yet",
    pillClasses:
      "border-[var(--iw-unknown-border)] bg-[var(--iw-unknown-soft)] text-[var(--iw-unknown-ink)]",
    Icon: HelpCircle,
  },
  {
    status: "confirmed",
    title: "Confirmed",
    pillClasses:
      "border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]",
    Icon: CheckCircle2,
  },
];

function formatSourceTypeLabel(sourceType: VerifiedClaim["sourceType"]): string {
  switch (sourceType) {
    case "places_structured":
      return "Google Places";
    case "community_verified_media":
      return "Community media";
    case "video_audiovisual":
      return "Video clip";
    case "photo_bbox":
      return "Photo tag";
    case "verbatim_quote":
      return "Review quote";
    case "community_text":
      return "Community review";
  }
}

function isPublicHttpUrl(value?: string): value is string {
  if (!value) return false;
  return /^https?:\/\//i.test(value);
}

export function ResultsDashboard({
  evaluation,
  reusedCachedCount = 0,
  familySummary,
  summaryInferenceSource,
  venueQuestions,
  youtubeUrl,
  uploadedFrames = [],
  wrongVenueVideo = false,
  isReevaluating,
  onApplyFix,
  onApplyRefinement,
  onBackToPlans,
}: ResultsDashboardProps) {
  const { isSpeaking, speak, stopSpeaking } = useAccessibility();
  const [evidenceTab, setEvidenceTab] = useState<EvidenceTab>("quotes");
  const [selectedPhotoClaimId, setSelectedPhotoClaimId] = useState<
    string | null
  >(null);
  const [selectedVideoClaimId, setSelectedVideoClaimId] = useState<
    string | null
  >(null);
  const [showRejectedGate, setShowRejectedGate] = useState(false);
  const [copiedQuestions, setCopiedQuestions] = useState(false);
  const [refineSheetOpen, setRefineSheetOpen] = useState(false);

  const vStyle = VERDICT_STYLE[evaluation.verdict];
  const VerdictIcon = vStyle.Icon;
  const roundedScore = Math.round(evaluation.breakdown.totalScore);

  const totalReused = Math.max(
    reusedCachedCount,
    evaluation.communityEvidenceCount,
    evaluation.verifiedClaims.filter((c) => c.fromCommunityCache).length,
  );

  const groupedAspects = useMemo(() => {
    const groups: Record<AspectStatus, AspectEvaluation[]> = {
      concern: [],
      mixed: [],
      unknown: [],
      confirmed: [],
    };
    for (const item of evaluation.aspectEvaluations) {
      groups[item.status].push(item);
    }
    return groups;
  }, [evaluation.aspectEvaluations]);

  const effectiveQuestions = useMemo(() => {
    if (venueQuestions.length > 0) {
      return venueQuestions.map(sanitizeUiCopy);
    }
    return groupedAspects.unknown
      .slice(0, 6)
      .map((a) => sanitizeUiCopy(ASPECT_META[a.aspect].questionTemplate));
  }, [venueQuestions, groupedAspects.unknown]);

  const handleReadAloud = () => {
    if (isSpeaking) {
      stopSpeaking();
      return;
    }
    const fixText = evaluation.fixes[0]
      ? `Top fix: ${evaluation.fixes[0].title}.`
      : "";
    const script = `${evaluation.venue.name}. Score ${roundedScore} out of 100. ${evaluation.verdictLabel}. ${familySummary} ${fixText}`;
    void speak(sanitizeUiCopy(script), { containsPersonalData: true });
  };

  const handleCopyQuestions = async () => {
    if (effectiveQuestions.length === 0) return;
    const text = `Questions for ${evaluation.venue.name}:\n${effectiveQuestions
      .map((q, i) => `${i + 1}. ${q}`)
      .join("\n")}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedQuestions(true);
      setTimeout(() => setCopiedQuestions(false), 2200);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const jumpToPhotoClaim = (claimId: string) => {
    setSelectedPhotoClaimId(claimId);
    setEvidenceTab("photos");
  };

  const jumpToVideoClaim = (claimId: string) => {
    setSelectedVideoClaimId(claimId);
    setEvidenceTab("video");
  };

  const statTiles = [
    {
      label: "Venue",
      value: Math.round(evaluation.breakdown.venueScore),
      weight: "55%",
    },
    {
      label: "Journey",
      value: Math.round(evaluation.breakdown.journeyScore),
      weight: "25%",
    },
    {
      label: "Budget",
      value: Math.round(evaluation.breakdown.budgetScore),
      weight: "10%",
    },
    {
      label: "Evidence",
      value: Math.round(evaluation.breakdown.evidenceScore),
      weight: "10%",
    },
  ];

  const photoClaimCount = evaluation.verifiedClaims.filter(
    (c) => Boolean(c.bbox) && !c.videoTimestamp,
  ).length;
  const videoClaimCount = evaluation.verifiedClaims.filter(
    (c) => Boolean(c.videoTimestamp) || c.sourceType === "video_audiovisual",
  ).length;

  return (
    <div className="space-y-5">
      {/* 1. Airy Top Venue Hero Card + Score Meter (matching screenshot #3) */}
      <section
        aria-label="Outing verdict and family summary"
        className="rounded-3xl border border-[#E6E0D5] bg-[var(--iw-surface)] p-5 shadow-xs sm:p-6"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {onBackToPlans && (
              <button
                type="button"
                onClick={onBackToPlans}
                className="app-press inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#E6E0D5] bg-[var(--iw-canvas)] px-3 text-xs font-medium text-[var(--iw-ink)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Plans</span>
              </button>
            )}
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium ${vStyle.pillClasses}`}
            >
              <VerdictIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{sanitizeUiCopy(evaluation.verdictLabel)}</span>
            </span>
            {totalReused > 0 && (
              <span className="tabular-nums inline-flex items-center gap-1 rounded-full border border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] px-2.5 py-1 text-xs font-medium text-[var(--iw-ok-ink)]">
                <Database className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>{totalReused} cached</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleReadAloud}
            className={`app-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
              isSpeaking
                ? "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]"
                : "border-[#E6E0D5] bg-[var(--iw-canvas)] text-[var(--iw-brand)]"
            }`}
          >
            {isSpeaking ? (
              <>
                <VolumeX className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Read aloud</span>
              </>
            )}
          </button>
        </div>

        <h2 className="font-serif text-2xl font-semibold tracking-tight text-[var(--iw-ink)]">
          {evaluation.venue.name}
        </h2>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--iw-ink-muted)]">
          <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{evaluation.venue.address}</span>
          {evaluation.venue.googleMapsUri && (
            <a
              href={evaluation.venue.googleMapsUri}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 font-medium text-[var(--iw-brand)] underline"
            >
              Maps
              <ExternalLink className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            </a>
          )}
        </p>

        {/* InclusiWE Meter bar */}
        <div className="mt-5 space-y-2">
          <InclusiWEMeterBar
            score={roundedScore}
            hasCriticalBlocker={
              evaluation.breakdown.criticalBlockers.length > 0
            }
            size="hero"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--iw-ink-muted)]">
            <span>
              Planned {formatSingaporeTime(evaluation.journey.plannedAtUtc)}
            </span>
            <span className="tabular-nums font-mono">
              Barrier impact ×{evaluation.breakdown.blockerMultiplier.toFixed(2)}
            </span>
          </div>
        </div>

        {/* On-device family summary */}
        <div className="mt-4 rounded-2xl bg-[var(--iw-surface-alt)]/70 p-4">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[var(--iw-local)]">
            {summaryInferenceSource === "on_device" ? (
              <>
                <Cpu className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Written on your device (Nano)</span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Written on your device</span>
              </>
            )}
          </div>
          <p className="text-sm leading-relaxed text-[var(--iw-ink)]">
            {sanitizeUiCopy(familySummary)}
          </p>
        </div>
      </section>

      {/* 2. Clean 4-Stat Metric Strip + MRT Walk */}
      <section
        aria-label="Subscores and journey details"
        className="rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface)] p-4 shadow-xs space-y-3"
      >
        <div className="grid grid-cols-4 divide-x divide-[#E6E0D5] rounded-2xl bg-[var(--iw-surface-alt)]/70 py-3 text-center">
          {statTiles.map((stat) => (
            <div key={stat.label} className="px-2">
              <span className="tabular-nums block font-mono text-xl font-semibold text-[var(--iw-ink)]">
                {stat.value}
              </span>
              <span className="block text-[11px] text-[var(--iw-ink-muted)]">
                {stat.label} ({stat.weight})
              </span>
            </div>
          ))}
        </div>

        {(evaluation.breakdown.criticalBlockers.length > 0 ||
          evaluation.breakdown.mustBlockers.length > 0) && (
          <div className="rounded-xl border border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] px-3.5 py-2.5 text-xs text-[var(--iw-danger-ink)]">
            <span className="font-semibold">Key barriers: </span>
            {[
              ...evaluation.breakdown.criticalBlockers,
              ...evaluation.breakdown.mustBlockers,
            ]
              .map((k) => ASPECT_META[k].label)
              .join(", ")}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--iw-ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <TrainFront className="h-4 w-4 text-[var(--iw-brand)]" strokeWidth={1.75} aria-hidden="true" />
            {evaluation.venue.nearestStation ? (
              <span>
                {evaluation.venue.nearestStation.name}
                {evaluation.venue.walkingRoute
                  ? ` · ${evaluation.venue.walkingRoute.distanceMeters}m walk (~${Math.max(
                      1,
                      Math.round(
                        evaluation.venue.walkingRoute.durationSeconds / 60,
                      ),
                    )} mins)`
                  : ""}
              </span>
            ) : (
              <span>No nearby MRT stop listed</span>
            )}
          </span>

          <span className="tabular-nums font-mono text-[var(--iw-ink-muted)]">
            {evaluation.breakdown.estimatedCostPerPersonSgd !== null
              ? `Est. S$${Math.round(evaluation.breakdown.estimatedCostPerPersonSgd)}/pax`
              : "Price not listed"}
            {evaluation.journey.budgetPerPersonSgd !== null &&
              ` · Cap S$${evaluation.journey.budgetPerPersonSgd}`}
          </span>
        </div>
      </section>

      {/* 3. Top Practical Fixes + Refine Plan Action */}
      <div className="space-y-3">
        {evaluation.fixes.length > 0 && (
          <section
            aria-label="Top practical fixes"
            className="rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface)] p-4 shadow-xs"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-[18px] w-[18px] text-[var(--iw-brand)]" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="text-base font-semibold text-[var(--iw-ink)]">
                  Top fixes
                </h3>
              </div>
              <span className="text-xs text-[var(--iw-ink-muted)]">
                Tap to update score
              </span>
            </div>

            <div className="divide-y divide-[#E6E0D5]">
              {evaluation.fixes.slice(0, 3).map((fix) => {
                const clickable = Boolean(fix.suggestedJourneyPatch);
                return (
                  <div
                    key={fix.id}
                    className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-[#E6E0D5] bg-[var(--iw-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--iw-ink-secondary)]">
                          {FIX_CATEGORY_LABEL[fix.category]}
                        </span>
                        <span className="tabular-nums inline-flex items-center gap-0.5 rounded-full border border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--iw-ok-ink)]">
                          <ArrowUpRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          +{Math.round(fix.scoreDelta)} →{" "}
                          {Math.round(fix.projectedTotalScore)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-[var(--iw-ink)]">
                        {sanitizeUiCopy(fix.title)}
                      </p>
                      <p className="text-xs text-[var(--iw-ink-muted)]">
                        {sanitizeUiCopy(fix.description)}
                      </p>
                    </div>

                    {clickable && (
                      <button
                        type="button"
                        disabled={isReevaluating}
                        onClick={() => onApplyFix(fix)}
                        className="app-press inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1 rounded-xl border border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] px-3.5 py-1.5 text-xs font-medium text-[var(--iw-brand)] disabled:opacity-50"
                      >
                        <span>Apply</span>
                        <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <button
          type="button"
          onClick={() => setRefineSheetOpen(true)}
          className="app-press-surface flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface)] px-5 py-3.5 text-left shadow-xs"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]">
              <MessageSquarePlus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--iw-ink)]">
                Tweak this plan
              </span>
              <span className="block truncate text-xs text-[var(--iw-ink-muted)]">
                Change transport, set a budget, or add a need
              </span>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[var(--iw-ink-muted)]" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* 4. Clean Tabbed Evidence Section (Quotes | Photos | Video | Questions) */}
      <section aria-label="Evidence details" className="space-y-3">
        <div className="touch-rail gap-2 pb-1">
          {[
            {
              id: "quotes" as const,
              label: `Details (${evaluation.verifiedClaims.length})`,
            },
            {
              id: "photos" as const,
              label: `Photos (${evaluation.venue.photos.length + photoClaimCount > 0 ? evaluation.venue.photos.length : 0})`,
            },
            {
              id: "video" as const,
              label: `Video (${videoClaimCount})`,
            },
            {
              id: "questions" as const,
              label: `Questions (${effectiveQuestions.length})`,
            },
          ].map((tab) => {
            const active = evidenceTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEvidenceTab(tab.id)}
                className={`touch-rail-item app-press min-h-[40px] whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-medium ${
                  active
                    ? "border-[var(--iw-brand)] bg-[var(--iw-brand)] text-[var(--iw-brand-ink)]"
                    : "border-[#E6E0D5] bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {evidenceTab === "quotes" && (
          <div className="space-y-4 rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface)] p-4 shadow-xs">
            {PRIORITY_GROUPS.map((group) => {
              const items = groupedAspects[group.status];
              if (items.length === 0) return null;
              const GroupIcon = group.Icon;

              return (
                <div key={group.status} className="space-y-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${group.pillClasses}`}
                  >
                    <GroupIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {group.title} ({items.length})
                    </span>
                  </span>

                  <div className="divide-y divide-[#E6E0D5] rounded-2xl border border-[#E6E0D5] bg-[var(--iw-canvas)]">
                    {items.map((aspectEval) => {
                      const meta = ASPECT_META[aspectEval.aspect];
                      return (
                        <article
                          key={aspectEval.aspect}
                          className="space-y-2 p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-sm font-semibold text-[var(--iw-ink)]">
                              {meta.label}
                            </h4>
                            <span className="rounded-full border border-[#E6E0D5] bg-[var(--iw-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--iw-ink-secondary)]">
                              {TIER_LABEL[aspectEval.tier]}
                            </span>
                          </div>

                          <p className="text-xs text-[var(--iw-ink-secondary)]">
                            {sanitizeUiCopy(aspectEval.summaryLine)}
                          </p>

                          {aspectEval.mitigatedByAspect && (
                            <p className="rounded-xl border border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--iw-ok-ink)]">
                              Workaround found:{" "}
                              {ASPECT_META[aspectEval.mitigatedByAspect].label}
                            </p>
                          )}

                          {aspectEval.claims.length > 0 && (
                            <ul className="space-y-2 pt-1">
                              {aspectEval.claims.map((claim) => (
                                <li
                                  key={claim.id}
                                  className="border-l-2 border-[var(--iw-border-strong)] pl-3 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--iw-ink-muted)]">
                                    <span className="font-medium text-[var(--iw-ink-secondary)]">
                                      {formatSourceTypeLabel(claim.sourceType)}
                                      {claim.fromCommunityCache &&
                                        " · Cached"}
                                    </span>
                                    <span>
                                      {claim.observedAtUtc
                                        ? formatSingaporeTime(
                                            claim.observedAtUtc,
                                          )
                                        : "Undated"}
                                    </span>
                                  </div>

                                  <p className="mt-0.5 text-[var(--iw-ink)]">
                                    {claim.sourceType === "verbatim_quote"
                                      ? `"${claim.quoteOrNote}"`
                                      : sanitizeUiCopy(claim.quoteOrNote)}
                                  </p>

                                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                    {isPublicHttpUrl(claim.sourceRef) && (
                                      <a
                                        href={claim.sourceRef}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-0.5 font-medium text-[var(--iw-brand)] underline"
                                      >
                                        Source
                                        <ExternalLink className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                                      </a>
                                    )}

                                    {claim.bbox && !claim.videoTimestamp && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          jumpToPhotoClaim(claim.id)
                                        }
                                        className="app-press inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--iw-brand-border)] bg-[var(--iw-brand-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--iw-brand)]"
                                      >
                                        <Camera className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                                        <span>See on photo</span>
                                      </button>
                                    )}

                                    {claim.videoTimestamp && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          jumpToVideoClaim(claim.id)
                                        }
                                        className="app-press inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--iw-brand-border)] bg-[var(--iw-brand-soft)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--iw-brand)]"
                                      >
                                        <Film className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                                        <span>{claim.videoTimestamp}</span>
                                      </button>
                                    )}
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Collapsible Verbatim Gate transparency note */}
            <div className="border-t border-[#E6E0D5] pt-3">
              <button
                type="button"
                onClick={() => setShowRejectedGate((v) => !v)}
                aria-expanded={showRejectedGate}
                className="app-press-surface flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[#E6E0D5] bg-[var(--iw-canvas)] px-3.5 py-2 text-xs font-medium text-[var(--iw-ink-secondary)]"
              >
                <span className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-[var(--iw-warn)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Filtered out unverified claims (
                    {evaluation.rejectedClaims.length})
                  </span>
                </span>
                {showRejectedGate ? (
                  <ChevronUp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>

              {showRejectedGate && (
                <div className="mt-2 rounded-xl border border-[#E6E0D5] bg-[var(--iw-canvas)] p-3 text-xs text-[var(--iw-ink-secondary)]">
                  {evaluation.rejectedClaims.length === 0 ? (
                    <p>
                      Every quote, photo tag, and video note matched a real
                      source.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {evaluation.rejectedClaims.map((rej, idx) => (
                        <li
                          key={idx}
                          className="border-b border-[#E6E0D5] pb-1.5 last:border-b-0 last:pb-0"
                        >
                          <span className="font-medium text-[var(--iw-ink)]">
                            {String(rej.aspect)} ({rej.sourceType}):
                          </span>{" "}
                          <span>{sanitizeUiCopy(rej.reason)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {evidenceTab === "photos" && (
          <PhotoEvidenceViewer
            photos={evaluation.venue.photos}
            claims={evaluation.verifiedClaims}
            selectedClaimId={selectedPhotoClaimId}
            onSelectClaim={setSelectedPhotoClaimId}
          />
        )}

        {evidenceTab === "video" && (
          <VideoEvidenceCard
            youtubeUrl={youtubeUrl}
            uploadedFrames={uploadedFrames}
            claims={evaluation.verifiedClaims}
            wrongVenue={wrongVenueVideo}
            selectedClaimId={selectedVideoClaimId}
            onSelectClaim={setSelectedVideoClaimId}
          />
        )}

        {evidenceTab === "questions" && (
          <section
            aria-label="Practical questions to ask the venue"
            className="rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface)] p-4 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PhoneCall className="h-[18px] w-[18px] text-[var(--iw-brand)]" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="text-base font-semibold text-[var(--iw-ink)]">
                  Questions for the venue
                </h3>
              </div>
              {effectiveQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopyQuestions}
                  className="app-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--iw-brand-border)] bg-[var(--iw-surface)] px-3.5 py-1 text-xs font-medium text-[var(--iw-brand)]"
                >
                  {copiedQuestions ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--iw-ok)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {effectiveQuestions.length === 0 ? (
              <p className="text-sm text-[var(--iw-ink-secondary)]">
                We already have verified details for all your needs here.
              </p>
            ) : (
              <ol className="list-decimal space-y-1.5 pl-5 text-sm text-[var(--iw-ink)]">
                {effectiveQuestions.map((q, idx) => (
                  <li key={idx}>{q}</li>
                ))}
              </ol>
            )}
          </section>
        )}
      </section>

      {/* 5. Refinement Chat inside BottomSheet */}
      <BottomSheet
        open={refineSheetOpen}
        onClose={() => setRefineSheetOpen(false)}
        title="Refine this plan"
        subtitle={`Current score ${roundedScore}/100`}
        maxHeight="tall"
      >
        <RefinementChat
          inSheet
          currentJourney={evaluation.journey}
          currentRequirements={evaluation.requirements}
          currentTotalScore={evaluation.breakdown.totalScore}
          isReevaluating={isReevaluating}
          onApplyRefinement={onApplyRefinement}
        />
      </BottomSheet>
    </div>
  );
}
