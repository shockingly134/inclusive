"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  ExternalLink,
  Heart,
  List as ListIcon,
  Map as MapIcon,
  MapPin,
  OctagonAlert,
  Star,
  TrainFront,
} from "lucide-react";
import {
  SingaporeMapView,
  type SingaporeMapPin,
} from "@/components/SingaporeMapView";
import { sanitizeUiCopy } from "@/core/copy-guard";
import { ASPECT_META } from "@/core/presets";
import type {
  RankedVenueResult,
  VenueSnapshot,
  VerdictCode,
} from "@/core/types";

export interface PlacePhotoHeaderProps {
  photoUrl?: string | null;
  alt: string;
  heightClass?: string;
  variantSeed?: number;
  topLeftBadge?: React.ReactNode;
  topRightBadges?: React.ReactNode;
}

/**
 * Shared photo header with graceful fallback to warm Singapore-inspired
 * geometric cover art (paper, Peranakan Teal, terracotta) if no Places photo
 * is available or an image fails to load.
 */
export function PlacePhotoHeader({
  photoUrl,
  alt,
  heightClass = "h-36",
  variantSeed = 0,
  topLeftBadge,
  topRightBadges,
}: PlacePhotoHeaderProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showPhoto = Boolean(photoUrl && !imgFailed);

  const archColors = [
    { bg: "#EDE6D8", primary: "#0B5D66", accent: "#C67D3B", soft: "#D7EAEB" },
    { bg: "#ECE7DD", primary: "#0E6844", accent: "#B45309", soft: "#DDF0E7" },
    { bg: "#EFE8DC", primary: "#1D469E", accent: "#0B5D66", soft: "#E2EAFB" },
  ];
  const palette = archColors[Math.abs(variantSeed) % archColors.length];

  return (
    <div
      className={`relative w-full overflow-hidden bg-[var(--iw-surface-alt)] ${heightClass}`}
    >
      {showPhoto ? (
        <img
          src={photoUrl!}
          alt={alt}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <svg
          viewBox="0 0 400 180"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          className="h-full w-full"
        >
          <rect width="400" height="180" fill={palette.bg} />
          <circle cx="330" cy="42" r="56" fill={palette.soft} opacity="0.9" />
          <circle
            cx="65"
            cy="155"
            r="72"
            fill={palette.accent}
            opacity="0.16"
          />
          <path
            d="M 140 180 L 140 96 C 140 58, 220 58, 220 96 L 220 180 Z"
            fill={palette.primary}
            opacity="0.18"
          />
          <path
            d="M 210 180 L 210 112 C 210 82, 276 82, 276 112 L 276 180 Z"
            fill={palette.primary}
            opacity="0.28"
          />
          <path
            d="M 28 134 Q 110 92 200 132 T 376 118"
            fill="none"
            stroke={palette.primary}
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.35"
          />
          <circle
            cx="330"
            cy="42"
            r="14"
            fill={palette.accent}
            opacity="0.45"
          />
        </svg>
      )}

      {showPhoto && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/30 to-transparent"
        />
      )}

      {(topLeftBadge || topRightBadges) && (
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="pointer-events-auto">{topLeftBadge}</div>
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
            {topRightBadges}
          </div>
        </div>
      )}
    </div>
  );
}

export interface InclusiWEMeterBarProps {
  score: number;
  hasCriticalBlocker?: boolean;
  size?: "card" | "hero";
}

export function getInclusiWEMeterStatus(
  score: number,
  hasCriticalBlocker = false,
): {
  label: "Recommended" | "Workable with tweaks" | "Not recommended";
  textClass: string;
  barClass: string;
} {
  const rounded = Math.round(score);
  if (!hasCriticalBlocker && rounded >= 75) {
    return {
      label: "Recommended",
      textClass: "text-[var(--iw-ok-ink)]",
      barClass: "bg-[var(--iw-ok)]",
    };
  }
  if (!hasCriticalBlocker && rounded >= 55) {
    return {
      label: "Workable with tweaks",
      textClass: "text-[var(--iw-warn-ink)]",
      barClass: "bg-[var(--iw-warn)]",
    };
  }
  return {
    label: "Not recommended",
    textClass: "text-[var(--iw-danger-ink)]",
    barClass: "bg-[var(--iw-danger)]",
  };
}

export function InclusiWEMeterBar({
  score,
  hasCriticalBlocker = false,
  size = "card",
}: InclusiWEMeterBarProps) {
  const rounded = Math.min(100, Math.max(0, Math.round(score)));
  const status = getInclusiWEMeterStatus(rounded, hasCriticalBlocker);
  const isHero = size === "hero";

  return (
    <div className={isHero ? "space-y-2" : "space-y-1.5 border-t border-[#D5CEC0]/80 pt-2.5"}>
      <div className="flex items-baseline justify-between gap-2">
        <span className={isHero ? "text-sm font-semibold text-[var(--iw-ink)]" : "text-xs font-medium text-[var(--iw-ink)]"}>
          InclusiWE meter ·{" "}
          <span className={`font-semibold ${status.textClass}`}>
            {status.label}
          </span>
        </span>
        <span
          className={`tabular-nums shrink-0 font-mono font-semibold text-[var(--iw-ink)] ${
            isHero ? "text-lg font-bold" : "text-xs"
          }`}
        >
          {rounded}{" "}
          <span className="font-normal text-[var(--iw-ink-muted)]">/ 100</span>
        </span>
      </div>
      <div
        className={`w-full overflow-hidden rounded-full bg-[#DFD9CC] ${
          isHero ? "h-2.5" : "h-1.5"
        }`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ease-out ${status.barClass}`}
          style={{ width: `${rounded}%` }}
        />
      </div>
    </div>
  );
}

export interface TrivagoRatingBadgeProps {
  score: number;
  hasCriticalBlocker?: boolean;
}

export function TrivagoRatingBadge({
  score,
  hasCriticalBlocker = false,
}: TrivagoRatingBadgeProps) {
  const rounded = Math.min(100, Math.max(0, Math.round(score)));
  const isOk = !hasCriticalBlocker && rounded >= 75;
  const isWarn = !hasCriticalBlocker && rounded >= 55 && rounded < 75;
  const bgClass = isOk
    ? "bg-[#0E6844]"
    : isWarn
      ? "bg-[#8A5200]"
      : "bg-[#9E1824]";
  const microLabel = isOk
    ? "Recommended"
    : isWarn
      ? "With tweaks"
      : "Barriers";

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <span
        className={`tabular-nums inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-mono text-sm font-bold text-white shadow-xs ${bgClass}`}
      >
        <Star
          className="h-3.5 w-3.5 fill-current"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span>{rounded}</span>
      </span>
      <span className="text-[11px] font-medium leading-none text-[var(--iw-ink-secondary)]">
        {microLabel}
      </span>
    </div>
  );
}

export interface RankedAlternativesListProps {
  ranked: RankedVenueResult[];
  areaLabel?: string;
  onDeepVet: (venue: VenueSnapshot) => void;
  onBackToPlans?: () => void;
}

function getVerdictDotClass(verdict: VerdictCode): string {
  switch (verdict) {
    case "evidence_matches":
      return "bg-[var(--iw-ok)]";
    case "workable_with_tweaks":
      return "bg-[var(--iw-warn)]";
    case "evidence_flags_blockers":
      return "bg-[var(--iw-danger)]";
    case "insufficient_evidence":
      return "bg-[var(--iw-unknown)]";
  }
}

function getShortVerdictLabel(verdict: VerdictCode): string {
  switch (verdict) {
    case "evidence_matches":
      return "Good match";
    case "workable_with_tweaks":
      return "Workable";
    case "evidence_flags_blockers":
      return "Has snags";
    case "insufficient_evidence":
      return "Check more";
  }
}

export function RankedAlternativesList({
  ranked,
  areaLabel,
  onDeepVet,
  onBackToPlans,
}: RankedAlternativesListProps) {
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  const mapPins = useMemo<SingaporeMapPin[]>(
    () =>
      ranked.map((item) => {
        const { evaluation } = item;
        const { venue, breakdown } = evaluation;
        const firstPhoto = venue.photos[0];
        const photoUrl = firstPhoto
          ? firstPhoto.proxyUrl ||
            `/api/places/photo?name=${encodeURIComponent(firstPhoto.name)}&maxWidthPx=900`
          : null;
        return {
          id: venue.placeId,
          name: venue.name,
          address: venue.address,
          lat: venue.lat,
          lng: venue.lng,
          photoUrl,
          matrixScore: Math.round(breakdown.totalScore),
          verdict: evaluation.verdict,
          verdictLabel: getShortVerdictLabel(evaluation.verdict),
          starRating: venue.rating ? venue.rating.toFixed(1) : null,
          highlight: sanitizeUiCopy(item.rankSummary),
        };
      }),
    [ranked],
  );

  if (ranked.length === 0) {
    return (
      <section className="rounded-[20px] border-[1.5px] border-[#C9C1B2] bg-[#EFEAE0] p-6 text-center shadow-xs space-y-3">
        <p className="font-serif text-xl font-medium text-[var(--iw-ink)]">
          No places matched yet.
        </p>
        <p className="text-sm text-[var(--iw-ink-secondary)]">
          Try a nearby neighbourhood or different activity.
        </p>
        {onBackToPlans && (
          <button
            type="button"
            onClick={onBackToPlans}
            className="app-press inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#8E8677] bg-[#FAF8F4] px-4 text-xs font-medium text-[var(--iw-brand)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Back to plans</span>
          </button>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="Ranked Singapore venue alternatives"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {onBackToPlans && (
            <button
              type="button"
              onClick={onBackToPlans}
              className="app-press inline-flex min-h-[40px] items-center gap-1 rounded-full border border-[#B8B0A0] bg-[var(--iw-surface)] px-3.5 text-xs font-medium text-[var(--iw-ink)] shadow-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Plans</span>
            </button>
          )}
          <div>
            <h2 className="font-serif text-xl font-medium tracking-[-0.015em] text-[var(--iw-ink)]">
              Ranked places{areaLabel ? ` near ${areaLabel}` : ""}
            </h2>
            <p className="text-xs text-[var(--iw-ink-muted)]">
              Sorted by matrix score, barriers, and travel time
            </p>
          </div>
        </div>
        <span className="tabular-nums rounded-full border border-[#C9C1B2] bg-[#FAF8F4] px-3 py-1 font-mono text-xs font-medium text-[var(--iw-ink)]">
          {ranked.length} {ranked.length === 1 ? "place" : "places"}
        </span>
      </div>

      {viewMode === "list" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {ranked.map((item, idx) => {
            const { evaluation } = item;
            const { breakdown, venue } = evaluation;
            const hasBlockers =
              breakdown.criticalBlockers.length > 0 ||
              breakdown.mustBlockers.length > 0;
            const isSaved = Boolean(savedIds[venue.placeId]);

            const firstPhoto = venue.photos[0];
            const photoUrl = firstPhoto
              ? firstPhoto.proxyUrl ||
                `/api/places/photo?name=${encodeURIComponent(firstPhoto.name)}&maxWidthPx=900`
              : null;

            const confirmedAspects = evaluation.aspectEvaluations
              .filter((a) => a.status === "confirmed")
              .slice(0, 3);

            const miniBars = [
              {
                label: "Venue",
                value: Math.round(breakdown.venueScore),
                color: "bg-[var(--iw-brand)]",
              },
              {
                label: "Journey",
                value: Math.round(breakdown.journeyScore),
                color: "bg-[var(--iw-ok)]",
              },
              {
                label: "Budget",
                value: Math.round(breakdown.budgetScore),
                color: "bg-[var(--iw-cloud)]",
              },
              {
                label: "Evidence",
                value: Math.round(breakdown.evidenceScore),
                color: "bg-[var(--iw-warn)]",
              },
            ];

            return (
              <article
                key={`${venue.placeId}-${item.rank}`}
                className={`flex flex-col justify-between rounded-[20px] border-[1.5px] bg-[#EFEAE0] p-3.5 shadow-xs ${
                  item.rank === 1
                    ? "border-[var(--iw-brand)] ring-1 ring-[var(--iw-brand)]/20"
                    : "border-[#C9C1B2]"
                }`}
              >
                <div className="space-y-3">
                  {/* Inset Rounded Photo */}
                  <div className="overflow-hidden rounded-xl border border-[#D5CEC0]/80">
                    <PlacePhotoHeader
                      photoUrl={photoUrl}
                      alt={venue.name}
                      heightClass="h-36"
                      variantSeed={idx}
                      topLeftBadge={
                        <span className="tabular-nums inline-flex items-center rounded-full border border-[#D5CEC0] bg-[#FAF8F4]/95 px-2.5 py-1 font-mono text-xs font-semibold text-[var(--iw-ink)] shadow-xs backdrop-blur-sm">
                          #{item.rank}
                        </span>
                      }
                      topRightBadges={
                        <button
                          type="button"
                          onClick={() =>
                            setSavedIds((prev) => ({
                              ...prev,
                              [venue.placeId]: !prev[venue.placeId],
                            }))
                          }
                          aria-label={
                            isSaved
                              ? `Remove ${venue.name} from saved`
                              : `Save ${venue.name}`
                          }
                          aria-pressed={isSaved}
                          className="app-press inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D5CEC0] bg-[#FAF8F4]/95 text-[var(--iw-brand)] shadow-xs backdrop-blur-sm"
                        >
                          <Heart
                            className={`h-4 w-4 ${isSaved ? "fill-current" : ""}`}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </button>
                      }
                    />
                  </div>

                  {/* Title & Address + Right-side Trivago-style Rating Badge */}
                  <div className="flex items-start justify-between gap-3 px-0.5">
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="font-serif text-[20px] font-medium leading-snug tracking-[0.01em] text-[var(--iw-ink)]">
                        {venue.name}
                      </h3>
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--iw-ink-secondary)]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--iw-ink-muted)]" strokeWidth={1.75} aria-hidden="true" />
                        <span className="truncate">{venue.address}</span>
                        {venue.googleMapsUri && (
                          <a
                            href={venue.googleMapsUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 font-medium text-[var(--iw-brand)] underline"
                          >
                            Maps
                            <ExternalLink className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          </a>
                        )}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--iw-ink-secondary)]">
                        {venue.rating && (
                          <span className="tabular-nums inline-flex items-center gap-1 font-medium text-[var(--iw-warn-ink)]">
                            <Star className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} aria-hidden="true" />
                            <span>{venue.rating.toFixed(1)}</span>
                          </span>
                        )}
                        {venue.nearestStation && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--iw-ink-muted)]">
                            <TrainFront className="h-3.5 w-3.5 text-[var(--iw-brand)]" strokeWidth={1.75} aria-hidden="true" />
                            <span>
                              {venue.nearestStation.name}
                              {venue.walkingRoute
                                ? ` · ${venue.walkingRoute.distanceMeters}m walk`
                                : ""}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    <TrivagoRatingBadge
                      score={breakdown.totalScore}
                      hasCriticalBlocker={
                        breakdown.criticalBlockers.length > 0
                      }
                    />
                  </div>

                  {(hasBlockers || evaluation.communityEvidenceCount > 0) && (
                    <div className="flex flex-wrap gap-1.5 px-0.5">
                      {evaluation.communityEvidenceCount > 0 && (
                        <span className="tabular-nums inline-flex items-center gap-1 rounded-full border border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--iw-ok-ink)]">
                          <Database className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          <span>
                            {evaluation.communityEvidenceCount} cached
                          </span>
                        </span>
                      )}
                      {hasBlockers && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--iw-danger-ink)]">
                          <OctagonAlert className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          <span>
                            {[
                              ...breakdown.criticalBlockers,
                              ...breakdown.mustBlockers,
                            ]
                              .slice(0, 2)
                              .map((k) => ASPECT_META[k].label)
                              .join(", ")}
                          </span>
                        </span>
                      )}
                    </div>
                  )}

                  {confirmedAspects.length > 0 && (
                    <div className="touch-rail gap-1.5 px-0.5 pb-0.5">
                      {confirmedAspects.map((a) => (
                        <span
                          key={a.aspect}
                          className="touch-rail-item inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[var(--iw-ok-border)] bg-[var(--iw-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--iw-ok-ink)]"
                        >
                          <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          {ASPECT_META[a.aspect].label}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Compact 4-bar breakdown */}
                  <div className="grid grid-cols-4 gap-1.5 border-t border-[#D5CEC0]/80 px-0.5 pt-2.5">
                    {miniBars.map((bar) => (
                      <div
                        key={bar.label}
                        className="rounded-xl border border-[#D5CEC0] bg-[#FAF8F4] px-2 py-1.5"
                      >
                        <div className="flex items-center justify-between text-[10px] text-[var(--iw-ink-secondary)]">
                          <span>{bar.label}</span>
                          <span className="tabular-nums font-mono font-semibold text-[var(--iw-ink)]">
                            {bar.value}
                          </span>
                        </div>
                        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--iw-surface-alt)]">
                          <div
                            className={`h-full rounded-full ${bar.color}`}
                            style={{
                              width: `${Math.min(100, Math.max(0, bar.value))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Bottom row: rationale + editorial outlined Vet pill */}
                <div className="mt-3 flex items-center justify-between gap-3 px-0.5 pt-1">
                  <p className="min-w-0 flex-1 text-xs leading-snug text-[var(--iw-ink-secondary)]">
                    {sanitizeUiCopy(item.rankSummary)}
                  </p>

                  <button
                    type="button"
                    onClick={() => onDeepVet(venue)}
                    className="app-press shrink-0 rounded-full border border-[#8E8677] bg-[#FAF8F4]/70 px-4 py-2 text-xs font-medium text-[var(--iw-brand)] hover:bg-[#FFFEFB]"
                  >
                    {breakdown.estimatedCostPerPersonSgd !== null
                      ? `~S$${Math.round(breakdown.estimatedCostPerPersonSgd)} · Vet →`
                      : "Vet →"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <SingaporeMapView
          pins={mapPins}
          onVetPlace={(pin) => {
            const matched = ranked.find((r) => r.evaluation.placeId === pin.id);
            if (matched) onDeepVet(matched.evaluation.venue);
          }}
        />
      )}

      {/* Floating Deep-Teal [ List | Map ] Toggle Pill */}
      <div className="sticky bottom-20 z-20 mx-auto w-fit md:bottom-6">
        <div
          role="group"
          aria-label="Ranked view mode"
          className="inline-flex items-center gap-1 rounded-full bg-[var(--iw-brand)] p-1 text-[var(--iw-brand-ink)] shadow-lg"
        >
          <button
            type="button"
            onClick={() => setViewMode("list")}
            aria-pressed={viewMode === "list"}
            className={`app-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-medium ${
              viewMode === "list"
                ? "bg-[#FAF8F4] text-[var(--iw-brand)]"
                : "text-[var(--iw-brand-ink)]"
            }`}
          >
            <ListIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>List</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode("map")}
            aria-pressed={viewMode === "map"}
            className={`app-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-medium ${
              viewMode === "map"
                ? "bg-[#FAF8F4] text-[var(--iw-brand)]"
                : "text-[var(--iw-brand-ink)]"
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Map</span>
          </button>
        </div>
      </div>
    </section>
  );
}
