"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Database,
  Eye,
  HelpCircle,
} from "lucide-react";
import { formatSingaporeTime, sanitizeUiCopy } from "@/core/copy-guard";
import { ASPECT_META } from "@/core/presets";
import type { VenuePhotoRef, VerifiedClaim } from "@/core/types";

export interface PhotoEvidenceViewerProps {
  photos: VenuePhotoRef[];
  claims: VerifiedClaim[];
  selectedClaimId?: string | null;
  onSelectClaim?: (claimId: string) => void;
}

interface PhotoSlide {
  key: string;
  title: string;
  imageUrl: string;
  isCommunity: boolean;
  claims: VerifiedClaim[];
  attributions?: string[];
}

function getBboxStrokeColor(polarity: VerifiedClaim["polarity"]): {
  stroke: string;
  badgeClasses: string;
  label: string;
} {
  if (polarity > 0) {
    return {
      stroke: "#34D399",
      badgeClasses:
        "bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)] border-[var(--iw-ok-border)]",
      label: "Confirmed",
    };
  }
  if (polarity < 0) {
    return {
      stroke: "#FF7A8F",
      badgeClasses:
        "bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)] border-[var(--iw-danger-border)]",
      label: "Barrier found",
    };
  }
  return {
    stroke: "#FBBF24",
    badgeClasses:
      "bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)] border-[var(--iw-warn-border)]",
    label: "Mixed",
  };
}

export function PhotoEvidenceViewer({
  photos,
  claims,
  selectedClaimId,
  onSelectClaim,
}: PhotoEvidenceViewerProps) {
  const slides = useMemo<PhotoSlide[]>(() => {
    const photoClaims = claims.filter(
      (c) => Boolean(c.bbox) && !c.videoTimestamp,
    );

    const placeSlides: PhotoSlide[] = photos.map((photo, idx) => {
      const url =
        photo.proxyUrl ||
        `/api/places/photo?name=${encodeURIComponent(photo.name)}&maxWidthPx=800`;
      const matched = photoClaims.filter(
        (c) => c.photoIndex === idx && !c.photoThumbnailData,
      );
      return {
        key: `place-photo-${idx}`,
        title: `Photo #${idx + 1}`,
        imageUrl: url,
        isCommunity: false,
        claims: matched,
        attributions: photo.attributions,
      };
    });

    const communityByDataUrl = new Map<string, VerifiedClaim[]>();
    for (const claim of photoClaims) {
      if (!claim.photoThumbnailData) continue;
      const existing = communityByDataUrl.get(claim.photoThumbnailData) ?? [];
      existing.push(claim);
      communityByDataUrl.set(claim.photoThumbnailData, existing);
    }

    const communitySlides: PhotoSlide[] = Array.from(
      communityByDataUrl.entries(),
    ).map(([dataUrl, groupedClaims], idx) => ({
      key: `community-photo-${idx}`,
      title: `Community #${idx + 1}`,
      imageUrl: dataUrl,
      isCommunity: true,
      claims: groupedClaims,
    }));

    return [...communitySlides, ...placeSlides];
  }, [photos, claims]);

  const [manualSlideKey, setManualSlideKey] = useState<string | null>(null);
  const [internalClaimId, setInternalClaimId] = useState<string | null>(null);

  const activeClaimId = selectedClaimId ?? internalClaimId;

  const activeSlide = useMemo(() => {
    if (slides.length === 0) return null;
    if (activeClaimId) {
      const byClaim = slides.find((s) =>
        s.claims.some((c) => c.id === activeClaimId),
      );
      if (byClaim) return byClaim;
    }
    if (manualSlideKey) {
      const byManual = slides.find((s) => s.key === manualSlideKey);
      if (byManual) return byManual;
    }
    const firstWithClaims = slides.find((s) => s.claims.length > 0);
    return firstWithClaims ?? slides[0];
  }, [slides, activeClaimId, manualSlideKey]);

  const activeClaim = useMemo(() => {
    if (!activeSlide || activeSlide.claims.length === 0) return null;
    return (
      activeSlide.claims.find((c) => c.id === activeClaimId) ??
      activeSlide.claims[0]
    );
  }, [activeSlide, activeClaimId]);

  const handleSelectClaim = (claimId: string) => {
    setInternalClaimId(claimId);
    onSelectClaim?.(claimId);
  };

  if (slides.length === 0) {
    return (
      <section className="app-card p-4">
        <div className="flex items-center gap-2">
          <Camera className="h-[18px] w-[18px] text-[var(--iw-ink-secondary)]" strokeWidth={1.75} aria-hidden="true" />
          <h3 className="text-base font-semibold text-[var(--iw-ink)]">
            Photo evidence
          </h3>
        </div>
        <p className="mt-1.5 text-sm text-[var(--iw-ink-secondary)]">
          No photos for this place yet.
        </p>
      </section>
    );
  }

  const totalPhotoClaims = slides.reduce((sum, s) => sum + s.claims.length, 0);

  return (
    <section
      aria-label="Photo visual evidence with bounding boxes"
      className="app-card space-y-3 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Camera className="h-[18px] w-[18px] text-[var(--iw-brand)]" strokeWidth={1.75} aria-hidden="true" />
          <h3 className="text-base font-semibold text-[var(--iw-ink)]">
            Photo evidence
          </h3>
        </div>
        <span className="tabular-nums rounded-full border border-[var(--iw-border)] bg-[var(--iw-canvas)] px-2.5 py-0.5 text-xs font-medium text-[var(--iw-ink-secondary)]">
          {slides.length} {slides.length === 1 ? "photo" : "photos"} ·{" "}
          {totalPhotoClaims} {totalPhotoClaims === 1 ? "tag" : "tags"}
        </span>
      </div>

      {/* Horizontal touch-scroll thumbnail strip */}
      <div
        role="tablist"
        aria-label="Select venue photo"
        className="touch-rail gap-2 pb-1"
      >
        {slides.map((slide) => {
          const isSelected = activeSlide?.key === slide.key;
          return (
            <button
              key={slide.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                setManualSlideKey(slide.key);
                if (slide.claims[0]) {
                  handleSelectClaim(slide.claims[0].id);
                }
              }}
              className={`touch-rail-item app-press flex min-h-[56px] items-center gap-2 rounded-[10px] border-[1.5px] p-1.5 pr-3 text-left ${
                isSelected
                  ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)]"
                  : "border-[var(--iw-border)] bg-[var(--iw-canvas)]"
              }`}
            >
              <img
                src={slide.imageUrl}
                alt={slide.title}
                className="h-11 w-14 rounded-[6px] object-cover"
              />
              <div>
                <p className="whitespace-nowrap text-xs font-medium text-[var(--iw-ink)]">
                  {slide.title}
                </p>
                <p className="tabular-nums whitespace-nowrap text-[11px] text-[var(--iw-ink-muted)]">
                  {slide.claims.length}{" "}
                  {slide.claims.length === 1 ? "tag" : "tags"}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {activeSlide && (
        <div className="space-y-3">
          {/* Interactive Photo + SVG Bounding Boxes (0..1000 scale) */}
          <div>
            <div className="relative overflow-hidden rounded-[12px] border border-[var(--iw-border)] bg-[#14191F]">
              <img
                src={activeSlide.imageUrl}
                alt={`${activeSlide.title} with visual evidence markers`}
                className="block max-h-[300px] w-full object-contain"
              />

              {activeSlide.claims.length > 0 && (
                <svg
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  aria-label="Interactive visual bounding boxes"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  {activeSlide.claims.map((claim, idx) => {
                    if (!claim.bbox) return null;
                    const [ymin, xmin, ymax, xmax] = claim.bbox;
                    const width = Math.max(10, xmax - xmin);
                    const height = Math.max(10, ymax - ymin);
                    const style = getBboxStrokeColor(claim.polarity);
                    const isActive = activeClaim?.id === claim.id;

                    return (
                      <g
                        key={claim.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Tag ${idx + 1}: ${ASPECT_META[claim.aspect].label}: ${sanitizeUiCopy(claim.quoteOrNote)}`}
                        onClick={() => handleSelectClaim(claim.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleSelectClaim(claim.id);
                          }
                        }}
                        className="pointer-events-auto cursor-pointer"
                      >
                        <rect
                          x={xmin}
                          y={ymin}
                          width={width}
                          height={height}
                          fill={isActive ? `${style.stroke}26` : "transparent"}
                          stroke="#0E1115"
                          strokeWidth={isActive ? 12 : 8}
                          rx={8}
                        />
                        <rect
                          x={xmin}
                          y={ymin}
                          width={width}
                          height={height}
                          fill="transparent"
                          stroke={style.stroke}
                          strokeWidth={isActive ? 7 : 4}
                          strokeDasharray={isActive ? undefined : "14 6"}
                          rx={8}
                        />
                        <rect
                          x={xmin}
                          y={Math.max(0, ymin - 42)}
                          width={Math.min(240, Math.max(96, width))}
                          height={36}
                          fill="#111519"
                          rx={6}
                        />
                        <text
                          x={xmin + 10}
                          y={Math.max(24, ymin - 17)}
                          fill="#FFFEFB"
                          fontSize="22"
                          fontWeight="700"
                        >
                          #{idx + 1} {style.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>

            {activeSlide.attributions && activeSlide.attributions.length > 0 && (
              <p className="mt-1 text-[11px] text-[var(--iw-ink-muted)]">
                Photo by {activeSlide.attributions.join(", ")}
              </p>
            )}
          </div>

          {activeSlide.isCommunity && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--iw-ok-ink)]">
              <Database className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Community photo</span>
            </div>
          )}

          {/* Grounded visual facts list */}
          {activeSlide.claims.length === 0 ? (
            <div className="flex items-start gap-2 rounded-[10px] border border-dashed border-[var(--iw-border)] bg-[var(--iw-canvas)] p-3 text-xs text-[var(--iw-ink-secondary)]">
              <Eye className="mt-0.5 h-4 w-4 shrink-0 text-[var(--iw-ink-muted)]" strokeWidth={1.75} aria-hidden="true" />
              <span>
                No entrance, seating, or restroom details tagged in this photo.
              </span>
            </div>
          ) : (
            <div className="divide-y divide-[var(--iw-border)] rounded-[12px] border border-[var(--iw-border)] bg-[var(--iw-canvas)]">
              {activeSlide.claims.map((claim, idx) => {
                const style = getBboxStrokeColor(claim.polarity);
                const isActive = activeClaim?.id === claim.id;

                return (
                  <button
                    key={claim.id}
                    type="button"
                    onClick={() => handleSelectClaim(claim.id)}
                    className={`app-press-surface min-h-[56px] w-full p-3 text-left first:rounded-t-[11px] last:rounded-b-[11px] ${
                      isActive ? "bg-[var(--iw-brand-soft)]/55" : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--iw-ink)]">
                        Tag #{idx + 1} · {ASPECT_META[claim.aspect].label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${style.badgeClasses}`}
                      >
                        {claim.polarity > 0 ? (
                          <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        ) : claim.polarity < 0 ? (
                          <AlertTriangle className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <HelpCircle className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        <span>{style.label}</span>
                      </span>
                    </div>

                    <p className="mt-1 text-sm text-[var(--iw-ink)]">
                      {sanitizeUiCopy(claim.quoteOrNote)}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--iw-ink-muted)]">
                      <span>
                        Noted:{" "}
                        {claim.observedAtUtc
                          ? formatSingaporeTime(claim.observedAtUtc)
                          : "Undated photo"}
                      </span>
                      {claim.bbox && (
                        <span className="font-mono tabular-nums">
                          [{claim.bbox.join(", ")}]
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
