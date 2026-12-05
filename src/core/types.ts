// InclusiWE Shared Core Types & Contracts
// Strict TypeScript contract shared across core engine, server APIs, AI tasks, and UI.
// Privacy Invariant: FamilyGroup & GroupMember stay strictly in browser IndexedDB.
// All server / cloud payloads use AnonymousRequirementSet (zero names, ages, or notes).

export const ASPECT_KEYS = [
  "entrance_steps",
  "ramp",
  "alt_entrance",
  "building_lift",
  "station_lift",
  "toilet_accessible",
  "toilet_any",
  "baby_changing",
  "nursing_room",
  "seating",
  "aisle_space",
  "queue",
  "noise",
  "crowding",
  "quiet_corner",
  "lighting_level",
  "lighting_flashing",
  "indoor",
  "aircon",
  "walk_shelter",
  "parking_dropoff",
  "food_halal",
  "food_vegetarian",
] as const;

export type AspectKey = (typeof ASPECT_KEYS)[number];

export type RequirementTier = "critical_must" | "must" | "prefer";

export interface RequirementItem {
  aspect: AspectKey;
  tier: RequirementTier;
  /** Optional practical venue/journey detail (never personal/medical info). */
  reason?: string;
}

/**
 * Strictly anonymous merged requirements safe to send to Cloud Gemini and Server APIs.
 * Contains NO names, NO ages, and NO raw personal notes.
 */
export interface AnonymousRequirementSet {
  items: RequirementItem[];
  /** True when mobility/stamina aspects are present; adapts walking distance decay. */
  hasMobilityOrStaminaNeed: boolean;
  /** Deterministic hash of sorted requirements for anonymous evaluation history. */
  requirementHash: string;
  /** Number of selected profiles merged (aggregate count only). */
  memberCount: number;
}

/** Local IndexedDB ONLY — never transmitted to server or cloud models. */
export interface FamilyGroup {
  id: string;
  name: string;
  description?: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

/** Local IndexedDB ONLY — never transmitted to server or cloud models. */
export interface GroupMember {
  id: string;
  groupId: string;
  name: string;
  age: number | null;
  rawNote: string;
  parsedRequirements: RequirementItem[];
  presetId: string | null;
  updatedAtUtc: string;
}

export type TransportMode =
  | "car_wheelchair"
  | "car_standard"
  | "taxi_grab"
  | "mrt_bus"
  | "walking_mobility_aid";

export type StayDuration =
  | "quick_under_45m"
  | "meal_1_to_2h"
  | "extended_3h_plus";

export interface JourneyContext {
  /** Planned visit time in ISO-8601 UTC string (formatted in Asia/Singapore in UI). */
  plannedAtUtc: string;
  transportMode: TransportMode;
  stayDuration: StayDuration;
  maxTravelMins: number;
  budgetPerPersonSgd: number | null;
  groupSize: number;
  expectRainOrHeat: boolean;
  originLabel: string;
  originLat?: number;
  originLng?: number;
}

export type ClaimSourceType =
  | "places_structured"
  | "community_verified_media"
  | "video_audiovisual"
  | "photo_bbox"
  | "verbatim_quote"
  | "community_text";

export type ClaimPolarity = -1 | 0 | 1;

/** Normalized bounding box [ymin, xmin, ymax, xmax] in 0..1000 coordinate space. */
export type BoundingBox = [ymin: number, xmin: number, ymax: number, xmax: number];

export type VideoModality = "visual" | "audio" | "audiovisual";

export interface RawTextClaim {
  aspect: AspectKey;
  polarity: ClaimPolarity;
  exactQuote: string;
  sourceId: string;
  sourceType?: Extract<
    ClaimSourceType,
    "verbatim_quote" | "community_text" | "places_structured"
  >;
  appliesWhen?: string;
  observedAtUtc?: string | null;
  summary?: string;
}

export interface RawPhotoClaim {
  aspect: AspectKey;
  polarity: ClaimPolarity;
  /** Normalized [ymin, xmin, ymax, xmax] coordinates, each within 0..1000. */
  bbox: BoundingBox;
  photoIndex: number;
  photoRef?: string;
  label: string;
  appliesWhen?: string;
  observedAtUtc?: string | null;
  isCommunityMedia?: boolean;
}

export interface RawVideoClaim {
  aspect: AspectKey;
  polarity: ClaimPolarity;
  /** Video timestamp in MM:SS format (e.g. "00:42"). */
  timestamp: string;
  modality: VideoModality;
  observation: string;
  videoRef?: string;
  appliesWhen?: string;
  observedAtUtc?: string | null;
  wrongVenue?: boolean;
  bbox?: BoundingBox;
  keyframeThumbnailData?: string;
  isCommunityMedia?: boolean;
}

export interface VerifiedClaim {
  id: string;
  aspect: AspectKey;
  polarity: ClaimPolarity;
  sourceType: ClaimSourceType;
  quoteOrNote: string;
  sourceRef?: string;
  bbox?: BoundingBox;
  photoIndex?: number;
  photoThumbnailData?: string;
  videoTimestamp?: string;
  videoModality?: VideoModality;
  appliesWhen: string;
  observedAtUtc: string | null;
  /** True when served from Postgres community evidence cache with zero extra search calls. */
  fromCommunityCache?: boolean;
}

export interface RejectedClaim {
  aspect: AspectKey | string;
  sourceType: ClaimSourceType | "unknown";
  reason: string;
  rawPayload: RawTextClaim | RawPhotoClaim | RawVideoClaim | Record<string, unknown>;
}

export type PriceLevel =
  | "PRICE_LEVEL_FREE"
  | "PRICE_LEVEL_INEXPENSIVE"
  | "PRICE_LEVEL_MODERATE"
  | "PRICE_LEVEL_EXPENSIVE"
  | "PRICE_LEVEL_VERY_EXPENSIVE"
  | "PRICE_LEVEL_UNSPECIFIED";

export interface PlacesAccessibilityOptions {
  wheelchairAccessibleParking?: boolean;
  wheelchairAccessibleEntrance?: boolean;
  wheelchairAccessibleRestroom?: boolean;
  wheelchairAccessibleSeating?: boolean;
}

export interface VenueReviewSnippet {
  id: string;
  text: string;
  rating?: number;
  publishTimeUtc: string | null;
  relativePublishTimeDescription?: string;
  authorAttribution?: string;
}

export interface VenuePhotoRef {
  /** Google Places photo resource name (served through server-only photo proxy). */
  name: string;
  widthPx?: number;
  heightPx?: number;
  proxyUrl?: string;
  attributions?: string[];
}

export interface NearestTransitStation {
  placeId: string;
  name: string;
  lat: number;
  lng: number;
  distanceMeters?: number;
}

export interface WalkingRouteInfo {
  distanceMeters: number;
  durationSeconds: number;
  originName: string;
  destinationName: string;
  polyline?: string;
}

export interface VenueSnapshot {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  priceLevel: PriceLevel | null;
  rating?: number | null;
  userRatingCount?: number | null;
  primaryType?: string | null;
  websiteUri?: string | null;
  googleMapsUri?: string | null;
  accessibilityOptions: PlacesAccessibilityOptions;
  reviews: VenueReviewSnippet[];
  photos: VenuePhotoRef[];
  nearestStation: NearestTransitStation | null;
  walkingRoute: WalkingRouteInfo | null;
  fetchedAtUtc: string;
}

export type AspectStatus = "confirmed" | "concern" | "mixed" | "unknown";

export interface AspectEvaluation {
  aspect: AspectKey;
  tier: RequirementTier;
  status: AspectStatus;
  /** Fused evidence score e_i in [-1, 1] (conservative negative when unknown for must/critical). */
  evidenceScore: number;
  /** Context-adjusted requirement weight w_i. */
  weight: number;
  isUnresolvedBlocker: boolean;
  mitigatedByAspect?: AspectKey;
  claims: VerifiedClaim[];
  summaryLine: string;
}

export interface ScoreBreakdown {
  venueScore: number;
  journeyScore: number;
  budgetScore: number;
  evidenceScore: number;
  blockerMultiplier: number;
  totalScore: number;
  criticalBlockers: AspectKey[];
  mustBlockers: AspectKey[];
  estimatedCostPerPersonSgd: number | null;
  explanationLines: string[];
}

export type VerdictCode =
  | "evidence_matches"
  | "workable_with_tweaks"
  | "evidence_flags_blockers"
  | "insufficient_evidence";

export interface PracticalFix {
  id: string;
  category:
    | "time_shift"
    | "transport_switch"
    | "entrance_workaround"
    | "venue_prerequest"
    | "duration_or_budget";
  title: string;
  description: string;
  /** Exact simulated score improvement (+Δ) computed via scoreVenue(). */
  scoreDelta: number;
  projectedTotalScore: number;
  targetAspect?: AspectKey;
  suggestedJourneyPatch?: Partial<JourneyContext>;
}

export interface VenueEvaluationResult {
  placeId: string;
  venue: VenueSnapshot;
  requirements: AnonymousRequirementSet;
  journey: JourneyContext;
  verdict: VerdictCode;
  verdictLabel: string;
  breakdown: ScoreBreakdown;
  aspectEvaluations: AspectEvaluation[];
  verifiedClaims: VerifiedClaim[];
  rejectedClaims: RejectedClaim[];
  fixes: PracticalFix[];
  communityEvidenceCount: number;
  evaluatedAtUtc: string;
}

export interface RankedVenueResult {
  rank: number;
  evaluation: VenueEvaluationResult;
  rankSummary: string;
}

export type AspectCheckValue = "confirmed" | "barrier_found" | "not_checked";

export interface CommunityMediaAttachment {
  kind: "photo" | "video_keyframe";
  /** Client-downscaled <200KB JPEG data URL. */
  thumbnailDataUrl: string;
  videoTimestamp?: string;
  caption?: string;
}

export interface CommunityReviewInput {
  placeId: string;
  placeName: string;
  inclusionFitRating: 1 | 2 | 3 | 4 | 5;
  reviewText: string;
  voiceTranscript?: string;
  aspectChecks: Partial<Record<AspectKey, AspectCheckValue>>;
  media: CommunityMediaAttachment[];
  extractedClaims?: VerifiedClaim[];
  observedAtUtc?: string | null;
}

export interface CommunityReviewRecord {
  id: string;
  placeId: string;
  placeName: string;
  inclusionFitRating: 1 | 2 | 3 | 4 | 5;
  reviewText: string;
  voiceTranscript: string | null;
  aspectChecks: Partial<Record<AspectKey, AspectCheckValue>>;
  media: CommunityMediaAttachment[];
  extractedClaimsCount: number;
  observedAtUtc: string | null;
  createdAtUtc: string;
}

export interface PlanRefinementDelta {
  assistantReply: string;
  addOrUpdateRequirements: RequirementItem[];
  removeAspects: AspectKey[];
  journeyPatch: Partial<JourneyContext>;
  appliedChanges: string[];
}

export type PrivacyInferenceSource =
  | "on_device"
  | "in_cloud"
  | "server_maps"
  | "server_gate"
  | "blocked_fail_closed";

export type PrivacyLedgerStatus = "allowed" | "blocked" | "error";

export interface PrivacyLedgerEntry {
  id: string;
  timestampUtc: string;
  taskName: string;
  inferenceSource: PrivacyInferenceSource;
  modelName: string;
  payloadSummary: string;
  containedPersonalData: boolean;
  status: PrivacyLedgerStatus;
}

export interface ApiSuccess<T> {
  data: T;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;
