"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Film,
  MapPin,
  Mic,
  Plus,
  Search,
  Sparkles,
  Square,
  Star,
  Upload,
} from "lucide-react";
import { isFirebaseConfigured } from "@/ai/firebase-client";
import { extractReviewEvidenceFromMedia } from "@/ai/tasks";
import { BottomSheet } from "@/components/BottomSheet";
import {
  ASPECT_META,
  formatSingaporeTime,
  sanitizeUiCopy,
  SINGAPORE_DEMO_VENUES,
  type ApiResponse,
  type AspectCheckValue,
  type AspectKey,
  type CommunityMediaAttachment,
  type CommunityReviewInput,
  type CommunityReviewRecord,
  type VerifiedClaim,
} from "@/core";
import {
  extractVideoKeyFrames,
  resizeImageToDataUrl,
  startVoiceRecording,
  type ExtractedVideoKeyFrame,
  type VoiceRecordingHandle,
} from "@/lib/media-utils";

export interface ReviewsTabProps {
  initialPlaceId?: string;
  initialPlaceName?: string;
  onEvidenceSaved?: (placeId: string, storedCount: number) => void;
  onLedgerUpdated?: () => void;
}

interface VenueOption {
  placeId: string;
  name: string;
  address: string;
}

interface UploadedPhotoItem {
  dataUrl: string;
  base64: string;
  mimeType: string;
  caption: string;
}

type ReviewFilterId = "all" | "step_free" | "low_noise" | "restrooms" | "media";

const FILTER_TABS: Array<{
  id: ReviewFilterId;
  label: string;
  aspects?: AspectKey[];
}> = [
  { id: "all", label: "All" },
  {
    id: "step_free",
    label: "Step-free",
    aspects: ["entrance_steps", "ramp", "alt_entrance", "building_lift", "aisle_space"],
  },
  {
    id: "low_noise",
    label: "Low noise",
    aspects: ["noise", "crowding", "quiet_corner", "lighting_flashing"],
  },
  {
    id: "restrooms",
    label: "Restrooms",
    aspects: ["toilet_accessible", "toilet_any", "baby_changing", "nursing_room"],
  },
  { id: "media", label: "With media" },
];

const CHECKLIST_ASPECT_KEYS: AspectKey[] = [
  "entrance_steps",
  "ramp",
  "toilet_accessible",
  "aisle_space",
  "seating",
  "noise",
  "lighting_flashing",
  "quiet_corner",
  "walk_shelter",
  "parking_dropoff",
];

const CHECK_OPTIONS: Array<{
  value: AspectCheckValue;
  label: string;
  activeClasses: string;
}> = [
  {
    value: "confirmed",
    label: "Confirmed",
    activeClasses:
      "border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]",
  },
  {
    value: "barrier_found",
    label: "Barrier found",
    activeClasses:
      "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]",
  },
  {
    value: "not_checked",
    label: "Not checked",
    activeClasses:
      "border-[var(--iw-border-strong)] bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)]",
  },
];

function stripDataUrlPrefix(dataUrl: string): string {
  const idx = dataUrl.indexOf(",");
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

export function ReviewsTab({
  initialPlaceId,
  initialPlaceName,
  onEvidenceSaved,
  onLedgerUpdated,
}: ReviewsTabProps) {
  const [searchQuery, setSearchQuery] = useState(initialPlaceName ?? "");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<VenueOption[]>([]);
  const [activeFilter, setActiveFilter] = useState<ReviewFilterId>("all");

  const [selectedVenue, setSelectedVenue] = useState<VenueOption | null>(
    initialPlaceId && initialPlaceName
      ? {
          placeId: initialPlaceId,
          name: initialPlaceName,
          address: "Singapore",
        }
      : null,
  );

  const [loadingReviews, setLoadingReviews] = useState(false);
  const [existingReviews, setExistingReviews] = useState<
    CommunityReviewRecord[]
  >([]);
  const [cachedEvidence, setCachedEvidence] = useState<VerifiedClaim[]>([]);

  // Add Review BottomSheet state
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [verdictChoice, setVerdictChoice] = useState<
    "yes" | "tweaks" | "barriers"
  >("yes");
  const [inclusionFitRating, setInclusionFitRating] = useState<
    1 | 2 | 3 | 4 | 5
  >(5);
  const [aspectChecks, setAspectChecks] = useState<
    Partial<Record<AspectKey, AspectCheckValue>>
  >({});
  const [reviewText, setReviewText] = useState("");
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [uploadedPhotos, setUploadedPhotos] = useState<UploadedPhotoItem[]>([]);
  const [uploadedFrames, setUploadedFrames] = useState<
    ExtractedVideoKeyFrame[]
  >([]);

  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const recordingHandleRef = useRef<VoiceRecordingHandle | null>(null);
  const [voiceClip, setVoiceClip] = useState<{
    base64: string;
    mimeType: string;
  } | null>(null);

  const [processingMedia, setProcessingMedia] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [showChecklist, setShowChecklist] = useState(false);

  const loadVenueReviews = useCallback(async (placeId: string) => {
    setLoadingReviews(true);
    try {
      const res = await fetch(
        `/api/reviews?placeId=${encodeURIComponent(placeId)}`,
      );
      const json = (await res.json()) as ApiResponse<{
        reviews: CommunityReviewRecord[];
        cachedEvidence: VerifiedClaim[];
      }>;
      if ("data" in json) {
        setExistingReviews(json.data.reviews);
        setCachedEvidence(json.data.cachedEvidence);
      }
    } catch {
      // Keep UI resilient if API unreachable
    } finally {
      setLoadingReviews(false);
    }
  }, []);

  useEffect(() => {
    if (selectedVenue?.placeId) {
      void loadVenueReviews(selectedVenue.placeId);
    }
  }, [selectedVenue?.placeId, loadVenueReviews]);

  const runPlaceSearch = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) return;
    setSearching(true);
    setSearchError(null);
    setSavedBanner(null);
    try {
      const res = await fetch("/api/places/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed }),
      });
      const json = (await res.json()) as ApiResponse<{
        places?: VenueOption[];
        results?: VenueOption[];
      }>;
      if ("error" in json) {
        setSearchError(json.error.message);
        setSearchResults([]);
        return;
      }
      const list = json.data.places ?? json.data.results ?? [];
      setSearchResults(list);
      if (list.length === 1) {
        setSelectedVenue(list[0]);
      } else if (list.length === 0) {
        setSearchError(
          "No matching places found. Try a shorter name.",
        );
      }
    } catch {
      setSearchError(
        "Couldn't reach place search. Check Setup in Profile.",
      );
    } finally {
      setSearching(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runPlaceSearch(searchQuery);
  };

  const handleAspectCheckChange = (
    aspect: AspectKey,
    value: AspectCheckValue,
  ) => {
    setAspectChecks((prev) => ({
      ...prev,
      [aspect]: value,
    }));
  };

  const handleToggleVoiceRecording = async () => {
    setSubmitError(null);
    if (isRecordingVoice && recordingHandleRef.current) {
      try {
        const audio = await recordingHandleRef.current.stop();
        recordingHandleRef.current = null;
        setIsRecordingVoice(false);
        setVoiceClip({ base64: audio.base64, mimeType: audio.mimeType });

        if (selectedVenue && isFirebaseConfigured()) {
          setProcessingMedia(true);
          try {
            const extracted = await extractReviewEvidenceFromMedia({
              venueName: selectedVenue.name,
              audio: { base64: audio.base64, mimeType: audio.mimeType },
              photos: [],
              videoFrames: [],
            });
            onLedgerUpdated?.();
            if (extracted.transcript) {
              setVoiceTranscript(extracted.transcript);
              setReviewText((prev) =>
                prev.trim()
                  ? `${prev.trim()}\n${extracted.transcript}`
                  : extracted.transcript ?? "",
              );
            }
          } catch {
            // Audio clip remains attached for submit retry
          } finally {
            setProcessingMedia(false);
          }
        }
      } catch (err) {
        recordingHandleRef.current = null;
        setIsRecordingVoice(false);
        setSubmitError(
          err instanceof Error ? err.message : "Couldn't stop the recording.",
        );
      }
      return;
    }

    try {
      const handle = await startVoiceRecording();
      recordingHandleRef.current = handle;
      setIsRecordingVoice(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Mic access isn't available in this browser.",
      );
    }
  };

  const handlePhotoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    setProcessingMedia(true);
    setSubmitError(null);
    try {
      const added: UploadedPhotoItem[] = [];
      for (const file of Array.from(files).slice(0, 5)) {
        const resized = await resizeImageToDataUrl(file, 800);
        added.push({
          dataUrl: resized.dataUrl,
          base64: resized.base64,
          mimeType: resized.mimeType,
          caption: file.name,
        });
      }
      setUploadedPhotos((prev) => [...prev, ...added].slice(0, 5));
    } catch {
      setSubmitError("Couldn't read one of those photos. Try another image.");
    } finally {
      setProcessingMedia(false);
      event.target.value = "";
    }
  };

  const handleVideoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setProcessingMedia(true);
    setSubmitError(null);
    try {
      const frames = await extractVideoKeyFrames(file, 6);
      setUploadedFrames(frames);
    } catch {
      setSubmitError("Couldn't read frames from that video.");
    } finally {
      setProcessingMedia(false);
      event.target.value = "";
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVenue) {
      setSubmitError("Pick a place first before posting.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setSavedBanner(null);

    try {
      const mediaAttachments: CommunityMediaAttachment[] = [
        ...uploadedPhotos.map((p) => ({
          kind: "photo" as const,
          thumbnailDataUrl: p.dataUrl,
          caption: p.caption,
        })),
        ...uploadedFrames.map((f) => ({
          kind: "video_keyframe" as const,
          thumbnailDataUrl: f.dataUrl,
          videoTimestamp: f.timestamp,
          caption: `Video frame at ${f.timestamp}`,
        })),
      ];

      let extractedClaims: VerifiedClaim[] = [];
      let finalTranscript = voiceTranscript.trim();

      if (
        isFirebaseConfigured() &&
        (reviewText.trim() ||
          voiceClip ||
          uploadedPhotos.length > 0 ||
          uploadedFrames.length > 0)
      ) {
        try {
          const aiResult = await extractReviewEvidenceFromMedia({
            venueName: selectedVenue.name,
            text: reviewText.trim() || undefined,
            audio: voiceClip ?? undefined,
            photos: uploadedPhotos.map((p, idx) => ({
              base64: p.base64 || stripDataUrlPrefix(p.dataUrl),
              mimeType: p.mimeType,
              photoRef: `community_photo_${idx + 1}`,
              isCommunityMedia: true,
            })),
            videoFrames: uploadedFrames.map((f) => ({
              timestamp: f.timestamp,
              base64: f.base64,
              mimeType: f.mimeType,
              dataUrl: f.dataUrl,
            })),
          });
          onLedgerUpdated?.();

          if (aiResult.transcript && !finalTranscript) {
            finalTranscript = aiResult.transcript;
          }

          const nowUtc = new Date().toISOString();

          const mappedText: VerifiedClaim[] = aiResult.textClaims.map(
            (c, i) => ({
              id: `comm_txt_${Date.now()}_${i}`,
              aspect: c.aspect,
              polarity: c.polarity,
              sourceType: "community_text",
              quoteOrNote: sanitizeUiCopy(c.exactQuote),
              sourceRef: "community_review",
              appliesWhen: c.appliesWhen || "always",
              observedAtUtc: c.observedAtUtc ?? nowUtc,
              fromCommunityCache: true,
            }),
          );

          const mappedPhotos: VerifiedClaim[] = aiResult.photoClaims.map(
            (c, i) => ({
              id: `comm_img_${Date.now()}_${i}`,
              aspect: c.aspect,
              polarity: c.polarity,
              sourceType: "community_verified_media",
              quoteOrNote: sanitizeUiCopy(c.label),
              bbox: c.bbox,
              photoIndex: c.photoIndex,
              photoThumbnailData: uploadedPhotos[c.photoIndex]?.dataUrl,
              sourceRef: c.photoRef ?? "community_photo",
              appliesWhen: c.appliesWhen || "always",
              observedAtUtc: c.observedAtUtc ?? nowUtc,
              fromCommunityCache: true,
            }),
          );

          const mappedVideos: VerifiedClaim[] = aiResult.videoClaims.map(
            (c, i) => ({
              id: `comm_vid_${Date.now()}_${i}`,
              aspect: c.aspect,
              polarity: c.polarity,
              sourceType: "community_verified_media",
              quoteOrNote: sanitizeUiCopy(c.observation),
              bbox: c.bbox,
              photoThumbnailData: c.keyframeThumbnailData,
              videoTimestamp: c.timestamp,
              videoModality: c.modality,
              sourceRef: c.videoRef ?? "community_video",
              appliesWhen: c.appliesWhen || "always",
              observedAtUtc: c.observedAtUtc ?? nowUtc,
              fromCommunityCache: true,
            }),
          );

          extractedClaims = [...mappedText, ...mappedPhotos, ...mappedVideos];
        } catch {
          // Structured aspectChecks still persist cleanly via /api/reviews
        }
      }

      const payload: CommunityReviewInput = {
        placeId: selectedVenue.placeId,
        placeName: selectedVenue.name,
        inclusionFitRating,
        reviewText: reviewText.trim(),
        voiceTranscript: finalTranscript || undefined,
        aspectChecks,
        media: mediaAttachments,
        extractedClaims,
        observedAtUtc: new Date().toISOString(),
      };

      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ review: payload, extractedClaims }),
      });

      const json = (await res.json()) as ApiResponse<{
        review: CommunityReviewRecord;
        storedEvidenceCount: number;
      }>;

      if ("error" in json) {
        setSubmitError(json.error.message);
        return;
      }

      const count = json.data.storedEvidenceCount;
      setSavedBanner(
        `Thanks for sharing! Saved ${count} ${
          count === 1 ? "detail" : "details"
        } to help future visitors.`,
      );
      setReviewText("");
      setVoiceTranscript("");
      setVoiceClip(null);
      setUploadedPhotos([]);
      setUploadedFrames([]);
      setAspectChecks({});
      setAddSheetOpen(false);
      await loadVenueReviews(selectedVenue.placeId);
      onEvidenceSaved?.(selectedVenue.placeId, count);
    } catch {
      setSubmitError("Couldn't save your review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const activeFilterAspects = useMemo(() => {
    const tab = FILTER_TABS.find((t) => t.id === activeFilter);
    return tab?.aspects ?? null;
  }, [activeFilter]);

  const filteredReviews = useMemo(() => {
    if (activeFilter === "media") {
      return existingReviews.filter((rev) => rev.media.length > 0);
    }
    if (!activeFilterAspects) return existingReviews;
    return existingReviews.filter((rev) =>
      activeFilterAspects.some((aspect) => {
        const val = rev.aspectChecks?.[aspect];
        return val === "confirmed" || val === "barrier_found";
      }),
    );
  }, [existingReviews, activeFilter, activeFilterAspects]);

  const filteredCachedEvidence = useMemo(() => {
    if (activeFilter === "media") {
      return cachedEvidence.filter(
        (c) => Boolean(c.photoThumbnailData) || Boolean(c.bbox),
      );
    }
    if (!activeFilterAspects) return cachedEvidence;
    return cachedEvidence.filter((claim) =>
      activeFilterAspects.includes(claim.aspect),
    );
  }, [cachedEvidence, activeFilter, activeFilterAspects]);

  const venueCommunityMeter = useMemo(() => {
    if (existingReviews.length === 0) return null;
    const sum = existingReviews.reduce(
      (acc, r) => acc + r.inclusionFitRating,
      0,
    );
    const avgStars = sum / existingReviews.length;
    const score = Math.round((avgStars / 5) * 100);
    if (score >= 75) {
      return {
        score,
        label: "Recommended",
        barColor: "bg-[var(--iw-ok)]",
        pillClasses:
          "border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]",
      };
    }
    if (score >= 55) {
      return {
        score,
        label: "Workable with tweaks",
        barColor: "bg-[var(--iw-warn)]",
        pillClasses:
          "border-[var(--iw-warn-border)] bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)]",
      };
    }
    return {
      score,
      label: "Needs attention",
      barColor: "bg-[var(--iw-danger)]",
      pillClasses:
        "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]",
    };
  }, [existingReviews]);

  return (
    <div className="space-y-6 pb-8">
      {/* Clean Title Header + Top-Right Circular Peranakan Teal + */}
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[30px] leading-tight font-semibold tracking-tight text-[var(--iw-ink)]">
            Reviews
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--iw-ink-muted)]">
            Real notes from visitors, saved for future checks
          </p>
        </div>

        <button
          type="button"
          disabled={!selectedVenue}
          onClick={() => {
            setSubmitError(null);
            setAddSheetOpen(true);
          }}
          aria-label={
            selectedVenue
              ? `Add review for ${selectedVenue.name}`
              : "Select a venue to add a review"
          }
          className="app-press inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--iw-brand)] text-[var(--iw-brand-ink)] shadow-sm hover:bg-[var(--iw-brand-hover)] disabled:opacity-45"
        >
          <Plus className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
        </button>
      </header>

      {/* Pill Search Bar + Quick SG Venue Chips */}
      <div className="space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[var(--iw-ink-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search a place in Singapore..."
              aria-label="Search Singapore venue to review"
              className="min-h-[48px] w-full rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface-alt)] py-2.5 pr-4 pl-11 text-base text-[var(--iw-ink)] placeholder:text-[var(--iw-ink-muted)]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="app-press min-h-[48px] shrink-0 rounded-2xl bg-[var(--iw-ink)] px-5 text-sm font-semibold text-[var(--iw-ink-inverse)] disabled:opacity-60"
          >
            {searching ? "..." : "Find"}
          </button>
        </form>

        <div className="touch-rail -mx-4 px-4 md:mx-0 md:px-0">
          {SINGAPORE_DEMO_VENUES.map((demo) => (
            <button
              key={demo.id}
              type="button"
              onClick={() => {
                setSearchQuery(demo.query);
                void runPlaceSearch(demo.query);
              }}
              className="touch-rail-item app-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--iw-border)] bg-[var(--iw-surface)] px-3.5 text-[13px] font-semibold text-[var(--iw-ink)]"
            >
              <MapPin
                className="h-3.5 w-3.5 text-[var(--iw-brand)]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{demo.name}</span>
            </button>
          ))}
        </div>

        {searchError && (
          <p className="rounded-2xl border border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] px-4 py-2.5 text-sm font-medium text-[var(--iw-danger-ink)]">
            {searchError}
          </p>
        )}

        {searchResults.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {searchResults.slice(0, 4).map((place) => {
              const isSelected = selectedVenue?.placeId === place.placeId;
              return (
                <button
                  key={place.placeId}
                  type="button"
                  onClick={() => setSelectedVenue(place)}
                  className={`app-press-surface rounded-2xl border p-3.5 text-left ${
                    isSelected
                      ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)]/40"
                      : "border-[var(--iw-border)] bg-[var(--iw-surface)]"
                  }`}
                >
                  <p className="text-[15px] font-semibold text-[var(--iw-ink)]">
                    {place.name}
                  </p>
                  <p className="mt-0.5 truncate text-[13px] text-[var(--iw-ink-muted)]">
                    {place.address}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Venue Summary & Reviews Feed */}
      {selectedVenue ? (
        <section aria-label="Venue community reviews" className="space-y-4">
          {/* Selected Venue Header + InclusiWE Meter Card */}
          <div className="space-y-3 rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="font-serif text-[20px] font-semibold text-[var(--iw-ink)]">
                  {selectedVenue.name}
                </h2>
                <p className="truncate text-[13px] text-[var(--iw-ink-muted)]">
                  {selectedVenue.address}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--iw-ok-soft)] px-3 py-1 font-mono text-xs font-semibold text-[var(--iw-ok-ink)] tabular-nums">
                  <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{cachedEvidence.length} cached</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitError(null);
                    setAddSheetOpen(true);
                  }}
                  className="app-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--iw-brand)] px-4 text-xs font-semibold text-[var(--iw-brand-ink)] hover:bg-[var(--iw-brand-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Add review</span>
                </button>
              </div>
            </div>

            {venueCommunityMeter ? (
              <div className="rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface-alt)]/60 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold text-[var(--iw-ink)]">
                      InclusiWE meter
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${venueCommunityMeter.pillClasses}`}
                    >
                      {venueCommunityMeter.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                    <span className="font-bold text-[var(--iw-ink)]">
                      {venueCommunityMeter.score} / 100
                    </span>
                    <span className="text-[var(--iw-ink-muted)]">
                      · {existingReviews.length}{" "}
                      {existingReviews.length === 1 ? "review" : "reviews"}
                    </span>
                  </div>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#DFD9CC]">
                  <div
                    className={`h-full rounded-full transition-all ${venueCommunityMeter.barColor}`}
                    style={{ width: `${venueCommunityMeter.score}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-xl bg-[var(--iw-surface-alt)]/60 px-3.5 py-2.5 text-xs text-[var(--iw-ink-secondary)]">
                <span>InclusiWE meter · No community reviews yet</span>
                <span className="font-mono font-semibold text-[var(--iw-ink-muted)]">
                  — / 100
                </span>
              </div>
            )}
          </div>

          {savedBanner && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-2xl border border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] p-3.5 text-sm font-semibold text-[var(--iw-ok-ink)]"
            >
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{savedBanner}</span>
            </div>
          )}

          {/* Filter Chips */}
          <div
            role="tablist"
            aria-label="Filter reviews"
            className="touch-rail -mx-4 px-4 md:mx-0 md:px-0"
          >
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`touch-rail-item app-press min-h-[40px] shrink-0 rounded-full border px-4 text-[13px] font-semibold ${
                    active
                      ? "border-[var(--iw-ink)] bg-[var(--iw-ink)] text-[var(--iw-ink-inverse)]"
                      : "border-[var(--iw-border)] bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Airy White Rounded-2xl Review Cards */}
          {loadingReviews ? (
            <div className="rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)] p-6 text-center text-sm text-[var(--iw-ink-muted)]">
              Loading reviews...
            </div>
          ) : filteredReviews.length === 0 && filteredCachedEvidence.length === 0 ? (
            <div className="rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)] p-6 text-center">
              <p className="text-[15px] font-semibold text-[var(--iw-ink)]">
                No reviews under this filter yet
              </p>
              <p className="mt-1 text-[13px] text-[var(--iw-ink-secondary)]">
                Tap Add review to share photos, a quick clip, or a voice note.
              </p>
            </div>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {filteredReviews.map((rev) => {
                const checkedEntries = Object.entries(rev.aspectChecks ?? {}).filter(
                  ([, val]) => val === "confirmed" || val === "barrier_found",
                ) as Array<[AspectKey, AspectCheckValue]>;
                const verdictBadge =
                  rev.inclusionFitRating >= 4
                    ? {
                        label: "InclusiWE",
                        classes:
                          "border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]",
                      }
                    : rev.inclusionFitRating === 3
                      ? {
                          label: "With tweaks",
                          classes:
                            "border-[var(--iw-warn-border)] bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)]",
                        }
                      : {
                          label: "Barriers noted",
                          classes:
                            "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]",
                        };

                return (
                  <li
                    key={rev.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)] p-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${verdictBadge.classes}`}
                          >
                            {verdictBadge.label}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--iw-warn-soft)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--iw-warn-ink)] tabular-nums">
                            <Star
                              className="h-3 w-3 fill-current"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span>{rev.inclusionFitRating.toFixed(1)}</span>
                          </span>
                        </div>
                        <time
                          dateTime={rev.createdAtUtc}
                          className="font-mono text-xs text-[var(--iw-ink-muted)] tabular-nums"
                        >
                          {formatSingaporeTime(rev.createdAtUtc)}
                        </time>
                      </div>

                      <p className="font-serif text-[16px] font-semibold text-[var(--iw-ink)]">
                        {rev.placeName}
                      </p>

                      {rev.reviewText && (
                        <p className="text-sm leading-relaxed text-[var(--iw-ink-secondary)]">
                          {sanitizeUiCopy(rev.reviewText)}
                        </p>
                      )}

                      {checkedEntries.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {checkedEntries.slice(0, 5).map(([aspect, val]) => (
                            <span
                              key={aspect}
                              className={`rounded-lg border px-2 py-0.5 text-xs font-semibold ${
                                val === "confirmed"
                                  ? "border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]"
                                  : "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]"
                              }`}
                            >
                              {ASPECT_META[aspect].label}
                            </span>
                          ))}
                        </div>
                      )}

                      {rev.media.length > 0 && (
                        <div className="touch-rail -mx-1 px-1 pt-1">
                          {rev.media.map((m, idx) => (
                            <img
                              key={idx}
                              src={m.thumbnailDataUrl}
                              alt={m.caption ?? "Community observation"}
                              className="touch-rail-item h-20 w-28 shrink-0 rounded-xl border border-[var(--iw-border)] object-cover"
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <p className="font-mono text-xs text-[var(--iw-ink-muted)] tabular-nums">
                      {rev.extractedClaimsCount}{" "}
                      {rev.extractedClaimsCount === 1 ? "detail" : "details"}{" "}
                      saved
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : (
        <div className="rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)] p-6 text-center">
          <p className="text-[15px] font-semibold text-[var(--iw-ink)]">
            Pick a place above
          </p>
          <p className="mt-1 text-[13px] text-[var(--iw-ink-secondary)]">
            Tap a popular spot or search by name to read and share real visit
            notes.
          </p>
        </div>
      )}

      {/* Add Review BottomSheet */}
      <BottomSheet
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="Share a visit note"
        subtitle={selectedVenue ? selectedVenue.name : undefined}
        maxHeight="tall"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddSheetOpen(false)}
              className="app-press min-h-[48px] rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface)] px-4 text-sm font-semibold text-[var(--iw-ink-secondary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-review-sheet-form"
              disabled={submitting || processingMedia}
              className="app-press inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[var(--iw-brand)] px-5 text-sm font-semibold text-[var(--iw-brand-ink)] hover:bg-[var(--iw-brand-hover)] disabled:opacity-60"
            >
              <Upload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{submitting ? "Saving..." : "Post review"}</span>
            </button>
          </div>
        }
      >
        <form
          id="add-review-sheet-form"
          onSubmit={handleSubmitReview}
          className="space-y-5"
        >
          {submitError && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] p-3 text-sm font-semibold text-[var(--iw-danger-ink)]"
            >
              {submitError}
            </div>
          )}

          {/* Step 1: Is this place InclusiWE? + 1-5 Star Row */}
          <div className="space-y-3">
            <div>
              <p className="text-sm font-semibold text-[var(--iw-ink)]">
                Is this place InclusiWE?
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: "yes",
                      label: "Yes, InclusiWE",
                      stars: 5 as const,
                      active:
                        "border-[var(--iw-ok)] bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]",
                    },
                    {
                      id: "tweaks",
                      label: "With tweaks",
                      stars: 3 as const,
                      active:
                        "border-[var(--iw-warn)] bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)]",
                    },
                    {
                      id: "barriers",
                      label: "Barriers found",
                      stars: 1 as const,
                      active:
                        "border-[var(--iw-danger)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]",
                    },
                  ] as const
                ).map((opt) => {
                  const selected = verdictChoice === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setVerdictChoice(opt.id);
                        setInclusionFitRating(opt.stars);
                      }}
                      className={`app-press min-h-[48px] rounded-2xl border-[1.5px] px-2.5 text-xs font-semibold ${
                        selected
                          ? opt.active
                          : "border-[var(--iw-border)] bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Inclusion Fit Rating"
              className="grid grid-cols-5 gap-2"
            >
              {([1, 2, 3, 4, 5] as const).map((star) => {
                const active = inclusionFitRating === star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => {
                      setInclusionFitRating(star);
                      setVerdictChoice(
                        star >= 4 ? "yes" : star === 3 ? "tweaks" : "barriers",
                      );
                    }}
                    aria-checked={active}
                    role="radio"
                    className={`app-press inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border font-mono text-sm font-semibold tabular-nums ${
                      active
                        ? "border-[var(--iw-brand)] bg-[var(--iw-brand)] text-[var(--iw-brand-ink)]"
                        : "border-[var(--iw-border)] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                    }`}
                  >
                    <Star
                      className={`h-4 w-4 ${
                        star <= inclusionFitRating
                          ? "fill-current"
                          : "opacity-35"
                      }`}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>{star}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Written or Spoken Observations */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="sheet-review-notes"
                className="text-sm font-semibold text-[var(--iw-ink)]"
              >
                Your notes
              </label>
              <button
                type="button"
                onClick={() => void handleToggleVoiceRecording()}
                className={`app-press inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                  isRecordingVoice
                    ? "border-[var(--iw-danger)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]"
                    : "border-[var(--iw-border-strong)] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                }`}
              >
                {isRecordingVoice ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>Stop voice</span>
                  </>
                ) : (
                  <>
                    <Mic
                      className="h-4 w-4 text-[var(--iw-brand)]"
                      strokeWidth={1.75}
                    />
                    <span>Voice review</span>
                  </>
                )}
              </button>
            </div>

            <textarea
              id="sheet-review-notes"
              rows={3}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Mention steps, lifts, grab bars, noise levels, or sheltered drop-offs..."
              className="w-full rounded-xl border border-[var(--iw-border-strong)] bg-[var(--iw-surface)] p-3 text-base text-[var(--iw-ink)]"
            />

            {voiceTranscript && (
              <p className="rounded-xl border border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] px-3 py-2 text-xs text-[var(--iw-ink)]">
                <strong>Voice transcript:</strong> {voiceTranscript}
              </p>
            )}
            {voiceClip && !voiceTranscript && (
              <p className="text-xs font-medium text-[var(--iw-ok-ink)]">
                Voice clip attached. We&apos;ll transcribe it when you post.
              </p>
            )}
          </div>

          {/* Photo & Short Video Upload */}
          <div className="space-y-2.5 rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface-alt)]/60 p-3.5">
            <p className="text-sm font-semibold text-[var(--iw-ink)]">
              Photos or a short clip
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="app-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface)] px-3 text-xs font-semibold text-[var(--iw-ink)]">
                <Camera
                  className="h-4 w-4 text-[var(--iw-brand)]"
                  strokeWidth={1.75}
                />
                <span>Photos</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => void handlePhotoUpload(e)}
                  className="sr-only"
                />
              </label>

              <label className="app-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface)] px-3 text-xs font-semibold text-[var(--iw-ink)]">
                <Film
                  className="h-4 w-4 text-[var(--iw-brand)]"
                  strokeWidth={1.75}
                />
                <span>Video clip</span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => void handleVideoUpload(e)}
                  className="sr-only"
                />
              </label>
            </div>

            {processingMedia && (
              <p className="text-xs font-semibold text-[var(--iw-brand)]">
                Preparing photos and video...
              </p>
            )}

            {(uploadedPhotos.length > 0 || uploadedFrames.length > 0) && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                {uploadedPhotos.map((photo, idx) => (
                  <div
                    key={`photo-${idx}`}
                    className="overflow-hidden rounded-lg border border-[var(--iw-border)] bg-[var(--iw-surface)]"
                  >
                    <img
                      src={photo.dataUrl}
                      alt={photo.caption || `Uploaded photo ${idx + 1}`}
                      className="h-16 w-full object-cover"
                    />
                    <div className="flex items-center justify-between px-1.5 py-1 text-[11px] font-semibold text-[var(--iw-ink-secondary)]">
                      <span>Photo {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setUploadedPhotos((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="text-[var(--iw-danger-ink)] underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
                {uploadedFrames.map((frame, idx) => (
                  <div
                    key={`frame-${frame.timestamp}-${idx}`}
                    className="overflow-hidden rounded-lg border border-[var(--iw-border)] bg-[var(--iw-surface)]"
                  >
                    <img
                      src={frame.dataUrl}
                      alt={`Video key frame at ${frame.timestamp}`}
                      className="h-16 w-full object-cover"
                    />
                    <div className="flex items-center justify-between px-1.5 py-1 font-mono text-[11px] font-semibold text-[var(--iw-ink-secondary)] tabular-nums">
                      <span>{frame.timestamp}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setUploadedFrames((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="font-sans text-[var(--iw-danger-ink)] underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Observed Place Checklist (Progressive Disclosure) */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setShowChecklist((prev) => !prev)}
              aria-expanded={showChecklist}
              className="app-press inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[var(--iw-border-strong)] bg-[var(--iw-surface)] px-3.5 text-xs font-semibold text-[var(--iw-brand)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>
                {showChecklist
                  ? "Hide place checklist"
                  : "Add place checklist (optional)"}
              </span>
            </button>

            {showChecklist && (
              <div className="space-y-2">
                {CHECKLIST_ASPECT_KEYS.map((key) => {
                  const current = aspectChecks[key] ?? "not_checked";
                  return (
                    <div
                      key={key}
                      className="space-y-2 rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface)] p-3"
                    >
                      <p className="text-[13px] font-semibold text-[var(--iw-ink)]">
                        {ASPECT_META[key].label}
                      </p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {CHECK_OPTIONS.map((opt) => {
                          const selected = current === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                handleAspectCheckChange(key, opt.value)
                              }
                              className={`app-press min-h-[40px] rounded-lg border px-2 text-xs font-semibold ${
                                selected
                                  ? opt.activeClasses
                                  : "border-[var(--iw-border)] bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
