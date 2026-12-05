// High-level typed AI tasks (T1..T9 + Review Media + Gemini TTS Read-Aloud)
// Built on top of src/ai/model-router.ts and src/ai/prompts.ts.
// All private companion tasks enforce ONLY_ON_DEVICE fail-closed execution.
// All cloud tasks transmit strictly anonymous venue/requirement payloads.

import {
  DEFAULT_TTS_MODEL,
  isCloudAiReady,
} from "@/ai/firebase-client";
import {
  OnDevicePrivacyError,
  runRoutedModel,
  type AiFileDataPart,
  type AiInlineDataPart,
  type AiPart,
  type AiResponseLike,
  type AiTool,
  type RunRoutedModelOptions,
} from "@/ai/model-router";
import {
  buildReviewMediaPrompt,
  buildT1MemberNotePrompt,
  buildT2DiscoverSourcesPrompt,
  buildT3TextEvidencePrompt,
  buildT4PhotoEvidencePrompt,
  buildT5VideoEvidencePrompt,
  buildT6AlternativesPrompt,
  buildT7FamilySummaryPrompt,
  buildT8VenueQuestionsPrompt,
  buildT9RefinementPrompt,
  type T3TextSourceItem,
} from "@/ai/prompts";
import {
  ASPECT_KEYS,
  type AnonymousRequirementSet,
  type AspectKey,
  type BoundingBox,
  type ClaimPolarity,
  type JourneyContext,
  type PlanRefinementDelta,
  type RawPhotoClaim,
  type RawTextClaim,
  type RawVideoClaim,
  type RequirementItem,
  type RequirementTier,
  type StayDuration,
  type TransportMode,
  type VenueEvaluationResult,
  type VenueReviewSnippet,
  type VideoModality,
} from "@/core/types";

const ASPECT_KEY_SET = new Set<string>(ASPECT_KEYS);
const REQUIREMENT_TIER_SET = new Set<string>([
  "critical_must",
  "must",
  "prefer",
]);
const TRANSPORT_MODE_SET = new Set<string>([
  "car_wheelchair",
  "car_standard",
  "taxi_grab",
  "mrt_bus",
  "walking_mobility_aid",
]);
const STAY_DURATION_SET = new Set<string>([
  "quick_under_45m",
  "meal_1_to_2h",
  "extended_3h_plus",
]);

const BANNED_WORD_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\binaccessible\b/gi, "harder to reach"],
  [/\baccessible\b/gi, "step-free"],
  [/\bunsafe\b/gi, "flagged for barriers"],
  [/\bsafe\b/gi, "well-supported"],
  [/\bunsuitable\b/gi, "less aligned"],
  [/\bsuitable\b/gi, "well-matched"],
];

/**
 * Strips/replaces InclusiWE's banned UI words ("accessible", "safe", "suitable")
 * from model-generated user-facing copy.
 */
export function sanitizeUserFacingCopy(text: string): string {
  let result = text.replace(/\s+/g, " ").trim();
  for (const [pattern, replacement] of BANNED_WORD_REPLACEMENTS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

function truncateToWordLimit(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  const trimmed = words.slice(0, maxWords).join(" ").replace(/[,;:\-]+$/, "");
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    if (Array.isArray(parsed)) {
      return { items: parsed };
    }
  } catch {
    // Fall through to balanced brace search.
  }

  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }

  return null;
}

function isAspectKey(value: unknown): value is AspectKey {
  return typeof value === "string" && ASPECT_KEY_SET.has(value);
}

function normalizeTier(value: unknown): RequirementTier {
  if (typeof value === "string" && REQUIREMENT_TIER_SET.has(value)) {
    return value as RequirementTier;
  }
  return "must";
}

function normalizePolarity(value: unknown): ClaimPolarity {
  const num = Number(value);
  if (num > 0) return 1;
  if (num < 0) return -1;
  return 0;
}

function normalizeBbox(value: unknown): BoundingBox | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  const nums = value.map((n) => Math.round(Number(n)));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const [ymin, xmin, ymax, xmax] = nums.map((n) =>
    Math.max(0, Math.min(1000, n)),
  );
  if (ymax <= ymin || xmax <= xmin) return null;
  return [ymin, xmin, ymax, xmax];
}

function normalizeTimestamp(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  const match = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const mins = Number(match[1]);
  const secs = Number(match[2]);
  if (secs > 59) return null;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function normalizeVideoModality(value: unknown): VideoModality {
  if (value === "visual" || value === "audio" || value === "audiovisual") {
    return value;
  }
  return "visual";
}

function normalizeIsoDateOrNull(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const trimmed = value.trim();
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

export function isYouTubeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return (
      host === "youtu.be" ||
      host === "youtube.com" ||
      host === "www.youtube.com" ||
      host === "m.youtube.com"
    );
  } catch {
    return false;
  }
}

function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

// ============================================================================
// T1: Strictly On-Device Private Member Note + Age Parser
// ============================================================================

export interface ParseMemberNoteInput {
  rawNote: string;
  age: number | null;
}

export interface ParseMemberNoteResult {
  requirements: RequirementItem[];
  inferenceSource: "on_device";
}

export async function parseMemberNoteOnDevice(
  input: ParseMemberNoteInput,
  routerOverrides?: Partial<
    Pick<
      RunRoutedModelOptions,
      "modelFactory" | "ledgerWriter" | "fetchImpl"
    >
  >,
): Promise<ParseMemberNoteResult> {
  const prompt = buildT1MemberNotePrompt({
    rawNote: input.rawNote,
    age: input.age,
  });

  const result = await runRoutedModel({
    taskName: "T1_parse_member_note",
    mode: "ONLY_ON_DEVICE",
    contents: prompt,
    payloadSummary: "1 private companion note parsed locally (stayed on device)",
    containedPersonalData: true,
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
    ...routerOverrides,
  });

  const parsed = extractJsonObject(result.text);
  const rawList = Array.isArray(parsed?.requirements)
    ? parsed.requirements
    : Array.isArray(parsed?.items)
      ? parsed.items
      : [];

  const deduped = new Map<AspectKey, RequirementItem>();
  const tierRank: Record<RequirementTier, number> = {
    critical_must: 3,
    must: 2,
    prefer: 1,
  };

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (!isAspectKey(obj.aspect)) continue;

    const tier = normalizeTier(obj.tier);
    const reason =
      typeof obj.reason === "string" && obj.reason.trim()
        ? sanitizeUserFacingCopy(obj.reason).slice(0, 80)
        : undefined;

    const existing = deduped.get(obj.aspect);
    if (!existing || tierRank[tier] > tierRank[existing.tier]) {
      deduped.set(obj.aspect, {
        aspect: obj.aspect,
        tier,
        ...(reason ? { reason } : {}),
      });
    }
  }

  return {
    requirements: Array.from(deduped.values()),
    inferenceSource: "on_device",
  };
}

// ============================================================================
// T2: Grounded Venue Source Discovery (Web + YouTube URLs ONLY from metadata)
// ============================================================================

export interface DiscoveredVenueSources {
  webUrls: string[];
  youtubeUrls: string[];
}

/**
 * Pure testable URL grounding filter: extracts ONLY URLs grounded in
 * groundingMetadata.groundingChunks (web.uri / maps.uri) or urlContextMetadata.
 * Any ungrounded/hallucinated URLs written only in model text are discarded.
 */
export function extractGroundedUrlsFromResponse(
  response: Pick<AiResponseLike, "candidates"> | null | undefined,
): DiscoveredVenueSources {
  const webSet = new Set<string>();
  const youtubeSet = new Set<string>();

  const candidates = response?.candidates ?? [];
  for (const candidate of candidates) {
    const chunks = candidate.groundingMetadata?.groundingChunks ?? [];
    for (const chunk of chunks) {
      const uris = [chunk.web?.uri, chunk.maps?.uri];
      for (const uri of uris) {
        if (!isSafeHttpUrl(uri)) continue;
        const normalized = uri.trim();
        if (isYouTubeUrl(normalized)) {
          youtubeSet.add(normalized);
        } else {
          webSet.add(normalized);
        }
      }
    }

    const urlEntries = candidate.urlContextMetadata?.urlMetadata ?? [];
    for (const entry of urlEntries) {
      if (!isSafeHttpUrl(entry.retrievedUrl)) continue;
      const normalized = entry.retrievedUrl.trim();
      if (isYouTubeUrl(normalized)) {
        youtubeSet.add(normalized);
      } else {
        webSet.add(normalized);
      }
    }
  }

  return {
    webUrls: Array.from(webSet).slice(0, 8),
    youtubeUrls: Array.from(youtubeSet).slice(0, 3),
  };
}

export interface DiscoverVenueSourcesInput {
  name: string;
  address: string;
  aspects: AspectKey[];
}

export async function discoverVenueSources(
  input: DiscoverVenueSourcesInput,
  routerOverrides?: Partial<
    Pick<
      RunRoutedModelOptions,
      "modelFactory" | "ledgerWriter" | "fetchImpl"
    >
  >,
): Promise<DiscoveredVenueSources> {
  const prompt = buildT2DiscoverSourcesPrompt(input);

  const result = await runRoutedModel({
    taskName: "T2_discover_venue_sources",
    mode: "ONLY_IN_CLOUD",
    contents: prompt,
    tools: [{ googleSearch: {} }, { googleMaps: {} }],
    payloadSummary: `Venue source discovery for "${input.name}" (${input.aspects.length} anonymous aspects)`,
    containedPersonalData: false,
    generationConfig: {
      temperature: 0.1,
    },
    ...routerOverrides,
  });

  return extractGroundedUrlsFromResponse(result.response);
}

// ============================================================================
// T3: Verbatim Text & Review Evidence Extraction
// ============================================================================

export interface ExtractTextEvidenceInput {
  name: string;
  address: string;
  urls?: string[];
  reviews: VenueReviewSnippet[];
  aspects: AspectKey[];
  extraSources?: T3TextSourceItem[];
}

export async function extractTextEvidence(
  input: ExtractTextEvidenceInput,
  routerOverrides?: Partial<
    Pick<
      RunRoutedModelOptions,
      "modelFactory" | "ledgerWriter" | "fetchImpl"
    >
  >,
): Promise<RawTextClaim[]> {
  const sources: T3TextSourceItem[] = [
    ...input.reviews.map((rev) => ({
      sourceId: rev.id,
      observedAtUtc: rev.publishTimeUtc,
      text: rev.text,
    })),
    ...(input.extraSources ?? []),
  ];

  const validUrls = (input.urls ?? []).filter(isSafeHttpUrl).slice(0, 5);
  if (sources.length === 0 && validUrls.length === 0) {
    return [];
  }

  const prompt = buildT3TextEvidencePrompt({
    name: input.name,
    address: input.address,
    sources,
    urls: validUrls,
    aspects: input.aspects,
  });

  const tools: AiTool[] | undefined =
    validUrls.length > 0 ? [{ urlContext: {} }] : undefined;

  const result = await runRoutedModel({
    taskName: "T3_extract_text_evidence",
    mode: "ONLY_IN_CLOUD",
    contents: prompt,
    tools,
    payloadSummary: `Text evidence extraction for "${input.name}" (${sources.length} reviews, ${validUrls.length} grounded URLs)`,
    containedPersonalData: false,
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
    ...routerOverrides,
  });

  const parsed = extractJsonObject(result.text);
  const rawClaims = Array.isArray(parsed?.claims) ? parsed.claims : [];
  const validClaims: RawTextClaim[] = [];

  for (const item of rawClaims) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (!isAspectKey(obj.aspect)) continue;

    const exactQuote =
      typeof obj.exactQuote === "string"
        ? obj.exactQuote.trim()
        : typeof obj.exact_quote === "string"
          ? obj.exact_quote.trim()
          : "";
    const sourceId =
      typeof obj.sourceId === "string"
        ? obj.sourceId.trim()
        : typeof obj.source_id === "string"
          ? obj.source_id.trim()
          : "";

    if (!exactQuote || !sourceId) continue;

    const appliesWhen =
      typeof obj.appliesWhen === "string" && obj.appliesWhen.trim()
        ? obj.appliesWhen.trim()
        : typeof obj.applies_when === "string" && obj.applies_when.trim()
          ? obj.applies_when.trim()
          : "always";

    const observedAtUtc = normalizeIsoDateOrNull(
      obj.observedAtUtc ?? obj.observed_date,
    );

    const summary =
      typeof obj.summary === "string" && obj.summary.trim()
        ? sanitizeUserFacingCopy(obj.summary)
        : undefined;

    validClaims.push({
      aspect: obj.aspect,
      polarity: normalizePolarity(obj.polarity),
      exactQuote,
      sourceId,
      sourceType: "verbatim_quote",
      appliesWhen,
      observedAtUtc,
      ...(summary ? { summary } : {}),
    });
  }

  return validClaims;
}

// ============================================================================
// T4: Venue Photo Inspection (Numbered Photos + 0..1000 Bounding Boxes)
// ============================================================================

export interface PhotoInspectionItem {
  base64: string;
  mimeType: string;
  photoRef?: string;
  isCommunityMedia?: boolean;
}

export interface ExtractPhotoEvidenceInput {
  name: string;
  photos: PhotoInspectionItem[];
  aspects: AspectKey[];
}

export async function extractPhotoEvidence(
  input: ExtractPhotoEvidenceInput,
  routerOverrides?: Partial<
    Pick<
      RunRoutedModelOptions,
      "modelFactory" | "ledgerWriter" | "fetchImpl"
    >
  >,
): Promise<RawPhotoClaim[]> {
  if (input.photos.length === 0) return [];

  const limitedPhotos = input.photos.slice(0, 6);
  const prompt = buildT4PhotoEvidencePrompt({
    name: input.name,
    photoCount: limitedPhotos.length,
    aspects: input.aspects,
  });

  const parts: AiPart[] = [{ text: prompt }];
  limitedPhotos.forEach((photo, idx) => {
    parts.push({ text: `Photo #${idx + 1}:` });
    const imagePart: AiInlineDataPart = {
      inlineData: {
        mimeType: photo.mimeType || "image/jpeg",
        data: photo.base64,
      },
    };
    parts.push(imagePart);
  });

  const result = await runRoutedModel({
    taskName: "T4_extract_photo_evidence",
    mode: "ONLY_IN_CLOUD",
    contents: parts,
    payloadSummary: `Photo evidence inspection for "${input.name}" (${limitedPhotos.length} photos)`,
    containedPersonalData: false,
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
    ...routerOverrides,
  });

  const parsed = extractJsonObject(result.text);
  const rawClaims = Array.isArray(parsed?.claims) ? parsed.claims : [];
  const validClaims: RawPhotoClaim[] = [];

  for (const item of rawClaims) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (!isAspectKey(obj.aspect)) continue;

    const bbox = normalizeBbox(obj.bbox);
    const rawPhotoNum = Math.round(
      Number(obj.photoIndex ?? obj.photo_index ?? 0),
    );
    if (!bbox || rawPhotoNum < 1 || rawPhotoNum > limitedPhotos.length) continue;

    const label =
      typeof obj.label === "string" && obj.label.trim()
        ? sanitizeUserFacingCopy(obj.label)
        : "";
    if (!label) continue;

    const zeroBasedIndex = rawPhotoNum - 1;
    const sourcePhoto = limitedPhotos[zeroBasedIndex];
    validClaims.push({
      aspect: obj.aspect,
      polarity: normalizePolarity(obj.polarity),
      bbox,
      photoIndex: zeroBasedIndex,
      photoRef: sourcePhoto.photoRef,
      label,
      appliesWhen:
        typeof obj.applies_when === "string" && obj.applies_when.trim()
          ? obj.applies_when.trim()
          : "always",
      observedAtUtc: normalizeIsoDateOrNull(obj.observed_date),
      isCommunityMedia: sourcePhoto.isCommunityMedia,
    });
  }

  return validClaims;
}

// ============================================================================
// T5: Video Audio-Visual Inspection (YouTube URL OR Browser Key-Frames)
// ============================================================================

export interface VideoEvidenceExtractionResult {
  wrongVenue: boolean;
  claims: RawVideoClaim[];
}

function parseVideoClaimsPayload(
  rawText: string,
  videoRef?: string,
  frameThumbnailsByTs?: Map<string, string>,
  isCommunityMedia?: boolean,
): VideoEvidenceExtractionResult {
  const parsed = extractJsonObject(rawText);
  if (!parsed) {
    return { wrongVenue: false, claims: [] };
  }

  const wrongVenue = Boolean(parsed.wrong_venue ?? parsed.wrongVenue);
  if (wrongVenue) {
    return { wrongVenue: true, claims: [] };
  }

  const rawClaims = Array.isArray(parsed.claims) ? parsed.claims : [];
  const validClaims: RawVideoClaim[] = [];

  for (const item of rawClaims) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (!isAspectKey(obj.aspect)) continue;

    const timestamp = normalizeTimestamp(obj.timestamp);
    const observation =
      typeof obj.observation === "string" && obj.observation.trim()
        ? sanitizeUserFacingCopy(obj.observation)
        : "";
    if (!timestamp || !observation) continue;

    const bbox = normalizeBbox(obj.bbox) ?? undefined;

    validClaims.push({
      aspect: obj.aspect,
      polarity: normalizePolarity(obj.polarity),
      timestamp,
      modality: normalizeVideoModality(obj.modality),
      observation,
      videoRef,
      appliesWhen:
        typeof obj.applies_when === "string" && obj.applies_when.trim()
          ? obj.applies_when.trim()
          : "always",
      observedAtUtc: normalizeIsoDateOrNull(obj.observed_date),
      wrongVenue: false,
      ...(bbox ? { bbox } : {}),
      ...(frameThumbnailsByTs?.get(timestamp)
        ? { keyframeThumbnailData: frameThumbnailsByTs.get(timestamp) }
        : {}),
      ...(isCommunityMedia ? { isCommunityMedia: true } : {}),
    });
  }

  return { wrongVenue: false, claims: validClaims };
}

export interface ExtractYouTubeVideoInput {
  name: string;
  address: string;
  youtubeUrl: string;
  aspects: AspectKey[];
}

/**
 * Inspects ONE grounded YouTube walkthrough URL per call via Gemini fileData.
 */
export async function extractVideoEvidenceFromYouTube(
  input: ExtractYouTubeVideoInput,
  routerOverrides?: Partial<
    Pick<
      RunRoutedModelOptions,
      "modelFactory" | "ledgerWriter" | "fetchImpl"
    >
  >,
): Promise<VideoEvidenceExtractionResult> {
  if (!isSafeHttpUrl(input.youtubeUrl) || !isYouTubeUrl(input.youtubeUrl)) {
    return { wrongVenue: false, claims: [] };
  }

  const prompt = buildT5VideoEvidencePrompt({
    name: input.name,
    address: input.address,
    aspects: input.aspects,
    sourceKind: "youtube",
  });

  const videoPart: AiFileDataPart = {
    fileData: {
      mimeType: "video/mp4",
      fileUri: input.youtubeUrl,
    },
  };

  const result = await runRoutedModel({
    taskName: "T5_extract_youtube_video_evidence",
    mode: "ONLY_IN_CLOUD",
    contents: [{ text: prompt }, videoPart],
    payloadSummary: `YouTube audiovisual walkthrough inspection for "${input.name}" (1 public video)`,
    containedPersonalData: false,
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
    ...routerOverrides,
  });

  return parseVideoClaimsPayload(result.text, input.youtubeUrl);
}

export interface VideoKeyFrameInputItem {
  timestamp: string;
  base64: string;
  mimeType: string;
  dataUrl?: string;
}

export interface AudioClipInput {
  base64: string;
  mimeType: string;
}

export interface ExtractKeyFramesVideoInput {
  name: string;
  address: string;
  frames: VideoKeyFrameInputItem[];
  audioClip?: AudioClipInput;
  aspects: AspectKey[];
  videoRef?: string;
  isCommunityMedia?: boolean;
}

export async function extractVideoEvidenceFromKeyFrames(
  input: ExtractKeyFramesVideoInput,
  routerOverrides?: Partial<
    Pick<
      RunRoutedModelOptions,
      "modelFactory" | "ledgerWriter" | "fetchImpl"
    >
  >,
): Promise<VideoEvidenceExtractionResult> {
  if (input.frames.length === 0) {
    return { wrongVenue: false, claims: [] };
  }

  const limitedFrames = input.frames.slice(0, 8);
  const timestamps = limitedFrames.map((f) => f.timestamp);
  const thumbnailMap = new Map<string, string>();
  for (const frame of limitedFrames) {
    if (frame.dataUrl) {
      thumbnailMap.set(frame.timestamp, frame.dataUrl);
    }
  }

  const prompt = buildT5VideoEvidencePrompt({
    name: input.name,
    address: input.address,
    aspects: input.aspects,
    sourceKind: "keyframes",
    frameTimestamps: timestamps,
  });

  const parts: AiPart[] = [{ text: prompt }];
  for (const frame of limitedFrames) {
    parts.push({ text: `Video key frame at timestamp ${frame.timestamp}:` });
    parts.push({
      inlineData: {
        mimeType: frame.mimeType || "image/jpeg",
        data: frame.base64,
      },
    });
  }

  if (input.audioClip?.base64) {
    parts.push({ text: "Attached ambient audio clip from the venue video:" });
    parts.push({
      inlineData: {
        mimeType: input.audioClip.mimeType || "audio/webm",
        data: input.audioClip.base64,
      },
    });
  }

  const result = await runRoutedModel({
    taskName: "T5_extract_keyframe_video_evidence",
    mode: "ONLY_IN_CLOUD",
    contents: parts,
    payloadSummary: `Key-frame video inspection for "${input.name}" (${limitedFrames.length} frames${input.audioClip ? " + audio" : ""})`,
    containedPersonalData: false,
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
    ...routerOverrides,
  });

  return parseVideoClaimsPayload(
    result.text,
    input.videoRef ?? "uploaded_video",
    thumbnailMap,
    input.isCommunityMedia,
  );
}

// ============================================================================
// T6: Nearby Singapore Alternatives (Google Maps Grounding, Anonymous Only)
// ============================================================================

export interface SuggestAlternativesInput {
  activity: string;
  area: string;
  radiusMeters: number;
  journey: JourneyContext;
  requirements: AnonymousRequirementSet;
}

export interface SuggestedPlaceCandidate {
  name: string;
  address?: string;
  whySuggested: string;
}

export async function suggestSingaporeAlternatives(
  input: SuggestAlternativesInput,
  routerOverrides?: Partial<
    Pick<
      RunRoutedModelOptions,
      "modelFactory" | "ledgerWriter" | "fetchImpl"
    >
  >,
): Promise<SuggestedPlaceCandidate[]> {
  const prompt = buildT6AlternativesPrompt(input);

  const result = await runRoutedModel({
    taskName: "T6_suggest_singapore_alternatives",
    mode: "ONLY_IN_CLOUD",
    contents: prompt,
    tools: [{ googleMaps: {} }, { googleSearch: {} }],
    payloadSummary: `Singapore venue search for "${input.activity}" near "${input.area}" (${input.requirements.items.length} anonymous needs)`,
    containedPersonalData: false,
    generationConfig: {
      temperature: 0.2,
    },
    ...routerOverrides,
  });

  const parsed = extractJsonObject(result.text);
  const rawPlaces = Array.isArray(parsed?.places)
    ? parsed.places
    : Array.isArray(parsed?.items)
      ? parsed.items
      : [];

  const deduped = new Map<string, SuggestedPlaceCandidate>();

  for (const item of rawPlaces) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    if (!name) continue;

    const address =
      typeof obj.address === "string" && obj.address.trim()
        ? obj.address.trim()
        : undefined;
    const rawWhy =
      typeof obj.whySuggested === "string" && obj.whySuggested.trim()
        ? obj.whySuggested.trim()
        : "Worth checking for your planned layout and travel route.";

    const key = name.toLowerCase();
    if (!deduped.has(key)) {
      deduped.set(key, {
        name,
        ...(address ? { address } : {}),
        whySuggested: sanitizeUserFacingCopy(rawWhy),
      });
    }
    if (deduped.size >= 6) break;
  }

  return Array.from(deduped.values());
}

// ============================================================================
// T7: Warm <=80 Word Family Summary (Strictly On-Device OR Local Template)
// ============================================================================

export interface WriteFamilySummaryInput {
  memberNames: string[];
  venueName: string;
  evaluation: VenueEvaluationResult;
}

export interface WriteFamilySummaryResult {
  summary: string;
  inferenceSource: "on_device" | "local_template";
}

function buildLocalFamilySummaryTemplate(
  input: WriteFamilySummaryInput,
): string {
  const names = input.memberNames
    .map((n) => n.trim())
    .filter(Boolean);

  const audience =
    names.length === 0
      ? "your outing"
      : names.length === 1
        ? `${names[0]}'s visit`
        : names.length === 2
          ? `${names[0]} and ${names[1]}`
          : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

  const score = Math.round(input.evaluation.breakdown.totalScore);
  const confirmedCount = input.evaluation.aspectEvaluations.filter(
    (a) => a.status === "confirmed",
  ).length;
  const concerns = input.evaluation.aspectEvaluations.filter(
    (a) => a.status === "concern" || a.status === "mixed",
  );
  const unknowns = input.evaluation.aspectEvaluations.filter(
    (a) => a.status === "unknown",
  );
  const topFix = input.evaluation.fixes[0];

  const sentences: string[] = [];
  sentences.push(
    `For ${audience} at ${input.venueName}, current evidence scores ${score}/100 (${sanitizeUserFacingCopy(input.evaluation.verdictLabel)}).`,
  );

  if (confirmedCount > 0) {
    sentences.push(
      `${confirmedCount} planned venue ${confirmedCount === 1 ? "detail is" : "details are"} confirmed by evidence.`,
    );
  }

  if (concerns.length > 0) {
    const firstConcern = sanitizeUserFacingCopy(concerns[0].summaryLine);
    sentences.push(`Watch out for: ${firstConcern}.`);
  } else if (unknowns.length > 0) {
    sentences.push(
      `${unknowns.length} venue ${unknowns.length === 1 ? "detail still needs" : "details still need"} a quick check before heading out.`,
    );
  }

  if (topFix) {
    sentences.push(`Helpful tweak: ${sanitizeUserFacingCopy(topFix.title)}.`);
  }

  return truncateToWordLimit(sanitizeUserFacingCopy(sentences.join(" ")), 80);
}

/**
 * Generates a warm <=80 word family summary using member names strictly locally.
 * Tries ONLY_ON_DEVICE Gemini Nano first; if unavailable on non-Nano browsers,
 * falls back to a deterministic in-browser template so private names NEVER
 * leave the device and ZERO banned words ("accessible", "safe", "suitable")
 * are ever emitted.
 */
export async function writeFamilySummaryOnDevice(
  input: WriteFamilySummaryInput,
  routerOverrides?: Partial<
    Pick<
      RunRoutedModelOptions,
      "modelFactory" | "ledgerWriter" | "fetchImpl"
    >
  >,
): Promise<WriteFamilySummaryResult> {
  const prompt = buildT7FamilySummaryPrompt(input);

  try {
    const result = await runRoutedModel({
      taskName: "T7_write_family_summary",
      mode: "ONLY_ON_DEVICE",
      contents: prompt,
      payloadSummary: `Family summary drafted locally for ${input.memberNames.length} member(s) (stayed on device)`,
      containedPersonalData: true,
      generationConfig: {
        temperature: 0.3,
      },
      ...routerOverrides,
    });

    const cleaned = truncateToWordLimit(sanitizeUserFacingCopy(result.text), 80);
    if (cleaned.length >= 12) {
      return {
        summary: cleaned,
        inferenceSource: "on_device",
      };
    }
  } catch (err) {
    // Strictly fail-closed: never fall back to cloud! Use local template instead.
    if (!(err instanceof OnDevicePrivacyError)) {
      // Any runtime error also stays strictly local.
    }
  }

  return {
    summary: buildLocalFamilySummaryTemplate(input),
    inferenceSource: "local_template",
  };
}

// ============================================================================
// T8: Practical Venue Questions for Unknown Aspects
// ============================================================================

const DETERMINISTIC_ASPECT_QUESTIONS: Record<AspectKey, string> = {
  entrance_steps: "Is there a completely step-free way into the main entrance?",
  ramp: "Is there a fixed or portable ramp available at the entrance?",
  alt_entrance:
    "Is there a step-free side, back, or carpark entrance guests can use?",
  building_lift: "Is the passenger lift from the lobby or carpark working today?",
  station_lift: "Which MRT exit lift leads closest to your entrance?",
  toilet_accessible:
    "Do you have a step-free restroom with grab bars on the same floor?",
  toilet_any: "Is there a guest restroom located inside the venue?",
  baby_changing: "Is there a baby changing table available on-site?",
  nursing_room: "Is there a private nursing room inside the venue or mall?",
  seating: "Are chairs with back support available without needing to stand?",
  aisle_space: "Can we request a table with wider aisle clearance?",
  queue: "Is seated waiting or advance booking available during peak hours?",
  noise: "Do you have a quieter section away from speakers and busy counters?",
  crowding: "Which hours are usually calmer and less crowded?",
  quiet_corner: "Can we reserve a table in a quieter corner of the space?",
  lighting_level: "Is the dining or seating area evenly lit without heavy glare?",
  lighting_flashing:
    "Are there any flashing lights, strobes, or flickering screens inside?",
  indoor: "Is the seating area fully indoors?",
  aircon: "Is the indoor seating area air-conditioned?",
  walk_shelter:
    "Is there a sheltered walkway from the nearest MRT or drop-off point?",
  parking_dropoff:
    "Where is the closest kerbside drop-off bay or step-free carpark lot?",
  food_halal: "Are your kitchen and menu items halal-certified?",
  food_vegetarian: "Do you offer full vegetarian main dishes on the menu?",
};

export interface GenerateVenueQuestionsInput {
  venueName: string;
  unknownAspects: AspectKey[];
}

export async function generateVenueQuestions(
  input: GenerateVenueQuestionsInput,
  routerOverrides?: Partial<
    Pick<
      RunRoutedModelOptions,
      "modelFactory" | "ledgerWriter" | "fetchImpl"
    >
  >,
): Promise<string[]> {
  const uniqueAspects = Array.from(new Set(input.unknownAspects)).slice(0, 6);
  if (uniqueAspects.length === 0) return [];

  const deterministicFallback = uniqueAspects.map(
    (aspect) => DETERMINISTIC_ASPECT_QUESTIONS[aspect],
  );

  try {
    const prompt = buildT8VenueQuestionsPrompt({
      venueName: input.venueName,
      unknownAspects: uniqueAspects,
    });

    const result = await runRoutedModel({
      taskName: "T8_generate_venue_questions",
      mode: "PREFER_ON_DEVICE",
      contents: prompt,
      payloadSummary: `Drafted venue questions for "${input.venueName}" (${uniqueAspects.length} unverified aspects)`,
      containedPersonalData: false,
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
      ...routerOverrides,
    });

    const parsed = extractJsonObject(result.text);
    const rawQuestions = Array.isArray(parsed?.questions)
      ? parsed.questions
      : [];

    const cleaned = rawQuestions
      .filter((q): q is string => typeof q === "string" && q.trim().length > 5)
      .map((q) => sanitizeUserFacingCopy(q))
      .slice(0, 6);

    if (cleaned.length > 0) {
      return cleaned;
    }
  } catch {
    // Graceful deterministic fallback.
  }

  return deterministicFallback;
}

// ============================================================================
// T9: Conversational Plan Refinement (Text OR Gemini Audio -> Delta JSON)
// ============================================================================

export interface ParseConversationalRefinementInput {
  text?: string;
  audio?: AudioClipInput;
  currentJourney: JourneyContext;
  currentRequirements: AnonymousRequirementSet;
}

export async function parseConversationalRefinement(
  input: ParseConversationalRefinementInput,
  routerOverrides?: Partial<
    Pick<
      RunRoutedModelOptions,
      "modelFactory" | "ledgerWriter" | "fetchImpl"
    >
  >,
): Promise<PlanRefinementDelta> {
  const hasText = Boolean(input.text && input.text.trim());
  const hasAudio = Boolean(input.audio?.base64);

  if (!hasText && !hasAudio) {
    return {
      assistantReply:
        "Tell or speak what you'd like to adjust — transport, budget, timing, or venue features.",
      addOrUpdateRequirements: [],
      removeAspects: [],
      journeyPatch: {},
      appliedChanges: [],
    };
  }

  const prompt = buildT9RefinementPrompt({
    userText: input.text,
    hasAudio,
    currentJourney: input.currentJourney,
    currentRequirements: input.currentRequirements,
  });

  const parts: AiPart[] = [{ text: prompt }];
  if (hasAudio && input.audio) {
    parts.push({
      inlineData: {
        mimeType: input.audio.mimeType || "audio/webm",
        data: input.audio.base64,
      },
    });
  }

  const result = await runRoutedModel({
    taskName: "T9_conversational_refinement",
    mode: "ONLY_IN_CLOUD",
    contents: parts,
    payloadSummary: `Conversational plan refinement (${hasAudio ? "Gemini Audio + " : ""}${hasText ? "text" : "voice only"}, anonymous constraints)`,
    containedPersonalData: false,
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
    ...routerOverrides,
  });

  const parsed = extractJsonObject(result.text) ?? {};

  const addOrUpdateRequirements: RequirementItem[] = [];
  if (Array.isArray(parsed.addOrUpdateRequirements)) {
    for (const item of parsed.addOrUpdateRequirements) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      if (!isAspectKey(obj.aspect)) continue;
      addOrUpdateRequirements.push({
        aspect: obj.aspect,
        tier: normalizeTier(obj.tier),
        ...(typeof obj.reason === "string" && obj.reason.trim()
          ? { reason: sanitizeUserFacingCopy(obj.reason).slice(0, 80) }
          : {}),
      });
    }
  }

  const removeAspects: AspectKey[] = Array.isArray(parsed.removeAspects)
    ? parsed.removeAspects.filter(isAspectKey)
    : [];

  const journeyPatch: Partial<JourneyContext> = {};
  if (parsed.journeyPatch && typeof parsed.journeyPatch === "object") {
    const jp = parsed.journeyPatch as Record<string, unknown>;
    if (
      typeof jp.transportMode === "string" &&
      TRANSPORT_MODE_SET.has(jp.transportMode)
    ) {
      journeyPatch.transportMode = jp.transportMode as TransportMode;
    }
    if (
      typeof jp.stayDuration === "string" &&
      STAY_DURATION_SET.has(jp.stayDuration)
    ) {
      journeyPatch.stayDuration = jp.stayDuration as StayDuration;
    }
    if (
      typeof jp.maxTravelMins === "number" &&
      Number.isFinite(jp.maxTravelMins) &&
      jp.maxTravelMins >= 5 &&
      jp.maxTravelMins <= 180
    ) {
      journeyPatch.maxTravelMins = Math.round(jp.maxTravelMins);
    }
    if (jp.budgetPerPersonSgd === null) {
      journeyPatch.budgetPerPersonSgd = null;
    } else if (
      typeof jp.budgetPerPersonSgd === "number" &&
      Number.isFinite(jp.budgetPerPersonSgd) &&
      jp.budgetPerPersonSgd >= 0
    ) {
      journeyPatch.budgetPerPersonSgd = Math.round(jp.budgetPerPersonSgd);
    }
    if (
      typeof jp.groupSize === "number" &&
      Number.isFinite(jp.groupSize) &&
      jp.groupSize >= 1 &&
      jp.groupSize <= 50
    ) {
      journeyPatch.groupSize = Math.round(jp.groupSize);
    }
    if (typeof jp.expectRainOrHeat === "boolean") {
      journeyPatch.expectRainOrHeat = jp.expectRainOrHeat;
    }
    if (typeof jp.originLabel === "string" && jp.originLabel.trim()) {
      journeyPatch.originLabel = jp.originLabel.trim().slice(0, 120);
    }
    if (typeof jp.plannedAtUtc === "string") {
      const iso = normalizeIsoDateOrNull(jp.plannedAtUtc);
      if (iso) journeyPatch.plannedAtUtc = iso;
    }
  }

  const appliedChanges = Array.isArray(parsed.appliedChanges)
    ? parsed.appliedChanges
        .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        .map((s) => sanitizeUserFacingCopy(s))
    : [];

  const assistantReply =
    typeof parsed.assistantReply === "string" && parsed.assistantReply.trim()
      ? sanitizeUserFacingCopy(parsed.assistantReply)
      : appliedChanges.length > 0
        ? `Updated your outing plan: ${appliedChanges.join("; ")}.`
        : "I kept your current outing plan as-is. Let me know which travel or venue detail to change.";

  return {
    assistantReply,
    addOrUpdateRequirements,
    removeAspects,
    journeyPatch,
    appliedChanges,
  };
}

// ============================================================================
// Community Review Multimodal Claim Extractor (for Postgres Evidence Cache)
// ============================================================================

export interface ExtractReviewEvidenceInput {
  venueName: string;
  text?: string;
  audio?: AudioClipInput;
  photos: PhotoInspectionItem[];
  videoFrames: VideoKeyFrameInputItem[];
}

export interface ExtractReviewEvidenceResult {
  transcript?: string;
  textClaims: RawTextClaim[];
  photoClaims: RawPhotoClaim[];
  videoClaims: RawVideoClaim[];
}

export async function extractReviewEvidenceFromMedia(
  input: ExtractReviewEvidenceInput,
  routerOverrides?: Partial<
    Pick<
      RunRoutedModelOptions,
      "modelFactory" | "ledgerWriter" | "fetchImpl"
    >
  >,
): Promise<ExtractReviewEvidenceResult> {
  const limitedPhotos = input.photos.slice(0, 5);
  const limitedFrames = input.videoFrames.slice(0, 6);
  const hasText = Boolean(input.text && input.text.trim());
  const hasAudio = Boolean(input.audio?.base64);

  if (
    !hasText &&
    !hasAudio &&
    limitedPhotos.length === 0 &&
    limitedFrames.length === 0
  ) {
    return { textClaims: [], photoClaims: [], videoClaims: [] };
  }

  const prompt = buildReviewMediaPrompt({
    venueName: input.venueName,
    reviewText: input.text,
    hasAudio,
    photoCount: limitedPhotos.length,
    videoFrameTimestamps: limitedFrames.map((f) => f.timestamp),
  });

  const parts: AiPart[] = [{ text: prompt }];

  if (hasAudio && input.audio) {
    parts.push({ text: "Community voice review audio clip:" });
    parts.push({
      inlineData: {
        mimeType: input.audio.mimeType || "audio/webm",
        data: input.audio.base64,
      },
    });
  }

  limitedPhotos.forEach((photo, idx) => {
    parts.push({ text: `Community photo #${idx + 1}:` });
    parts.push({
      inlineData: {
        mimeType: photo.mimeType || "image/jpeg",
        data: photo.base64,
      },
    });
  });

  const frameThumbMap = new Map<string, string>();
  for (const frame of limitedFrames) {
    if (frame.dataUrl) {
      frameThumbMap.set(frame.timestamp, frame.dataUrl);
    }
    parts.push({ text: `Community video key frame at ${frame.timestamp}:` });
    parts.push({
      inlineData: {
        mimeType: frame.mimeType || "image/jpeg",
        data: frame.base64,
      },
    });
  }

  const result = await runRoutedModel({
    taskName: "ReviewMedia_extract_community_claims",
    mode: "ONLY_IN_CLOUD",
    contents: parts,
    payloadSummary: `Community review extraction for "${input.venueName}" (${limitedPhotos.length} photos, ${limitedFrames.length} video frames${hasAudio ? ", voice audio" : ""})`,
    containedPersonalData: false,
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
    ...routerOverrides,
  });

  const parsed = extractJsonObject(result.text) ?? {};
  const transcript =
    typeof parsed.transcript === "string" && parsed.transcript.trim()
      ? parsed.transcript.trim()
      : undefined;

  const nowUtc = new Date().toISOString();

  const textClaims: RawTextClaim[] = [];
  if (Array.isArray(parsed.textClaims)) {
    for (const item of parsed.textClaims) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      if (!isAspectKey(obj.aspect)) continue;
      const exactQuote =
        typeof obj.exactQuote === "string" ? obj.exactQuote.trim() : "";
      if (!exactQuote) continue;
      textClaims.push({
        aspect: obj.aspect,
        polarity: normalizePolarity(obj.polarity),
        exactQuote,
        sourceId: "community_review",
        sourceType: "community_text",
        appliesWhen:
          typeof obj.applies_when === "string" && obj.applies_when.trim()
            ? obj.applies_when.trim()
            : "always",
        observedAtUtc: nowUtc,
      });
    }
  }

  const photoClaims: RawPhotoClaim[] = [];
  if (Array.isArray(parsed.photoClaims)) {
    for (const item of parsed.photoClaims) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      if (!isAspectKey(obj.aspect)) continue;
      const bbox = normalizeBbox(obj.bbox);
      const rawPhotoNum = Math.round(Number(obj.photoIndex ?? 0));
      const label =
        typeof obj.label === "string" && obj.label.trim()
          ? sanitizeUserFacingCopy(obj.label)
          : "";
      if (!bbox || !label || rawPhotoNum < 1 || rawPhotoNum > limitedPhotos.length) {
        continue;
      }
      const zeroBasedIndex = rawPhotoNum - 1;
      photoClaims.push({
        aspect: obj.aspect,
        polarity: normalizePolarity(obj.polarity),
        bbox,
        photoIndex: zeroBasedIndex,
        photoRef:
          limitedPhotos[zeroBasedIndex].photoRef ??
          `community_photo_${rawPhotoNum}`,
        label,
        appliesWhen:
          typeof obj.applies_when === "string" && obj.applies_when.trim()
            ? obj.applies_when.trim()
            : "always",
        observedAtUtc: nowUtc,
        isCommunityMedia: true,
      });
    }
  }

  const videoClaims: RawVideoClaim[] = [];
  if (Array.isArray(parsed.videoClaims)) {
    for (const item of parsed.videoClaims) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      if (!isAspectKey(obj.aspect)) continue;
      const timestamp = normalizeTimestamp(obj.timestamp);
      const observation =
        typeof obj.observation === "string" && obj.observation.trim()
          ? sanitizeUserFacingCopy(obj.observation)
          : "";
      if (!timestamp || !observation) continue;
      const bbox = normalizeBbox(obj.bbox) ?? undefined;

      videoClaims.push({
        aspect: obj.aspect,
        polarity: normalizePolarity(obj.polarity),
        timestamp,
        modality: normalizeVideoModality(obj.modality),
        observation,
        videoRef: "community_video",
        appliesWhen:
          typeof obj.applies_when === "string" && obj.applies_when.trim()
            ? obj.applies_when.trim()
            : "always",
        observedAtUtc: nowUtc,
        wrongVenue: false,
        ...(bbox ? { bbox } : {}),
        ...(frameThumbMap.get(timestamp)
          ? { keyframeThumbnailData: frameThumbMap.get(timestamp) }
          : {}),
        isCommunityMedia: true,
      });
    }
  }

  return {
    ...(transcript ? { transcript } : {}),
    textClaims,
    photoClaims,
    videoClaims,
  };
}

// ============================================================================
// Voice Read-Aloud: Gemini TTS with Instant Browser SpeechSynthesis Fallback
// ============================================================================

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Wraps raw 16-bit signed linear PCM (e.g. audio/L16;rate=24000) in a standard
 * WAV container so HTMLAudioElement can play it directly in every browser.
 */
function wrapPcm16AsWav(pcmBytes: Uint8Array, sampleRate = 24000): Blob {
  const buffer = new ArrayBuffer(44 + pcmBytes.byteLength);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcmBytes.byteLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, pcmBytes.byteLength, true);
  new Uint8Array(buffer, 44).set(pcmBytes);

  return new Blob([buffer], { type: "audio/wav" });
}

function speakWithBrowserSynthesis(text: string): { stop: () => void } {
  if (
    typeof window === "undefined" ||
    typeof window.speechSynthesis === "undefined" ||
    typeof SpeechSynthesisUtterance === "undefined"
  ) {
    return { stop: () => {} };
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-SG";
    utterance.rate = 0.98;
    window.speechSynthesis.speak(utterance);
    return {
      stop: () => {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore synthesis stop errors.
        }
      },
    };
  } catch {
    return { stop: () => {} };
  }
}

export interface SpeakTextReadAloudOptions {
  /**
   * When true (e.g., family summary containing local member names), strictly
   * skips Cloud Gemini TTS and uses browser-local Web Speech Synthesis so
   * personal data never leaves the device.
   */
  containsPersonalData?: boolean;
}

/**
 * Reads text aloud using Gemini TTS (`gemini-3.8-flash-lite-tts` via Firebase
 * AI Logic) for anonymous venue copy when configured, falling back
 * instantaneously to browser Web Speech Synthesis. When `containsPersonalData`
 * is true, skips Cloud TTS completely so private names never leave the device.
 */
export async function speakTextReadAloud(
  text: string,
  options?: SpeakTextReadAloudOptions,
): Promise<{ stop: () => void }> {
  const cleanText = sanitizeUserFacingCopy(text);
  if (!cleanText) {
    return { stop: () => {} };
  }

  if (typeof window === "undefined") {
    return { stop: () => {} };
  }

  if (options?.containsPersonalData) {
    return speakWithBrowserSynthesis(cleanText);
  }

  if (isCloudAiReady()) {
    try {
      const result = await runRoutedModel({
        taskName: "TTS_read_aloud",
        mode: "ONLY_IN_CLOUD",
        modelOverride: DEFAULT_TTS_MODEL,
        contents: `Read the following outing guidance clearly and warmly:\n\n${cleanText}`,
        payloadSummary: "Voice read-aloud synthesis via Gemini TTS (anonymous venue summary)",
        containedPersonalData: false,
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: "Kore",
              },
            },
          },
        },
      });

      const audioPart = result.response
        .inlineDataParts?.()
        ?.find((p) => p.inlineData.mimeType.startsWith("audio/"));

      if (audioPart?.inlineData.data) {
        const mime = audioPart.inlineData.mimeType;
        const rawBytes = base64ToUint8Array(audioPart.inlineData.data);
        const rateMatch = mime.match(/rate=(\d+)/i);
        const isRawPcm = /audio\/(l16|pcm)/i.test(mime);
        const blob = isRawPcm
          ? wrapPcm16AsWav(rawBytes, rateMatch ? Number(rateMatch[1]) : 24000)
          : new Blob([rawBytes.buffer as ArrayBuffer], { type: mime });

        const audioUrl = URL.createObjectURL(blob);
        const audio = new Audio(audioUrl);
        let stopped = false;

        const cleanup = () => {
          URL.revokeObjectURL(audioUrl);
        };

        audio.addEventListener("ended", cleanup, { once: true });
        audio.addEventListener("error", cleanup, { once: true });

        await audio.play();

        return {
          stop: () => {
            if (stopped) return;
            stopped = true;
            audio.pause();
            audio.currentTime = 0;
            cleanup();
          },
        };
      }
    } catch {
      // Instant fallback to browser SpeechSynthesis below.
    }
  }

  return speakWithBrowserSynthesis(cleanText);
}
