import type {
  AspectKey,
  BoundingBox,
  ClaimPolarity,
  ClaimSourceType,
  RawPhotoClaim,
  RawTextClaim,
  RawVideoClaim,
  RejectedClaim,
  VenueSnapshot,
  VerifiedClaim,
  VideoModality,
} from "./types";
import { ASPECT_KEYS } from "./types";
import { deterministicHashHex } from "./anonymizer";
import { sanitizeUiCopy } from "./copy-guard";

const VALID_ASPECT_SET = new Set<string>(ASPECT_KEYS);
const VALID_POLARITIES = new Set<number>([-1, 0, 1]);
const VALID_MODALITIES = new Set<string>(["visual", "audio", "audiovisual"]);
const VIDEO_TIMESTAMP_REGEX = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const MIN_QUOTE_LENGTH = 12;
const MIN_BBOX_AREA = 2000;

function isValidAspect(aspect: unknown): aspect is AspectKey {
  return typeof aspect === "string" && VALID_ASPECT_SET.has(aspect);
}

function isValidPolarity(polarity: unknown): polarity is ClaimPolarity {
  return typeof polarity === "number" && VALID_POLARITIES.has(polarity);
}

function isWebUrl(sourceId: string): boolean {
  return /^https?:\/\//i.test(sourceId.trim());
}

function isValidTimestamp(timestamp: string): boolean {
  const match = VIDEO_TIMESTAMP_REGEX.exec(timestamp.trim());
  if (!match) return false;
  if (match[3] !== undefined) {
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    return minutes < 60 && seconds < 60;
  }
  const seconds = Number(match[2]);
  return seconds < 60;
}

function validateBbox(
  bbox: unknown
): { ok: true; bbox: BoundingBox } | { ok: false; reason: string } {
  if (!Array.isArray(bbox) || bbox.length !== 4) {
    return { ok: false, reason: "invalid_bbox" };
  }
  const [ymin, xmin, ymax, xmax] = bbox;
  const nums = [ymin, xmin, ymax, xmax];
  if (
    !nums.every(
      (n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1000
    )
  ) {
    return { ok: false, reason: "invalid_bbox" };
  }
  if (ymin >= ymax || xmin >= xmax) {
    return { ok: false, reason: "invalid_bbox" };
  }
  const area = (ymax - ymin) * (xmax - xmin);
  if (area < MIN_BBOX_AREA) {
    return { ok: false, reason: "bbox_area_too_small" };
  }
  return { ok: true, bbox: [ymin, xmin, ymax, xmax] };
}

function makeClaimId(parts: Array<string | number | undefined | null>): string {
  return `clm_${deterministicHashHex(parts.map((p) => String(p ?? "")).join("|")).slice(0, 16)}`;
}

export function normalizeForQuoteMatch(text: string): string {
  return text
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "-")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function gateTextClaim(
  claim: RawTextClaim,
  fetchedSourceText: string | null,
  allowedUrls: Set<string>
): { ok: true; claim: VerifiedClaim } | { ok: false; rejected: RejectedClaim } {
  const sourceType: ClaimSourceType = claim.sourceType ?? "verbatim_quote";

  if (!isValidAspect(claim.aspect)) {
    return {
      ok: false,
      rejected: {
        aspect: String(claim.aspect),
        sourceType,
        reason: "invalid_aspect",
        rawPayload: claim,
      },
    };
  }

  if (!isValidPolarity(claim.polarity)) {
    return {
      ok: false,
      rejected: {
        aspect: claim.aspect,
        sourceType,
        reason: "invalid_polarity",
        rawPayload: claim,
      },
    };
  }

  const sourceId = (claim.sourceId ?? "").trim();
  const webSource = isWebUrl(sourceId);

  if (webSource && !allowedUrls.has(sourceId)) {
    return {
      ok: false,
      rejected: {
        aspect: claim.aspect,
        sourceType,
        reason: "ungrounded_url",
        rawPayload: claim,
      },
    };
  }

  if (!fetchedSourceText || fetchedSourceText.trim().length === 0) {
    return {
      ok: false,
      rejected: {
        aspect: claim.aspect,
        sourceType,
        reason: webSource ? "source_fetch_failed" : "source_text_missing",
        rawPayload: claim,
      },
    };
  }

  const normalizedQuote = normalizeForQuoteMatch(claim.exactQuote ?? "");
  if (normalizedQuote.length < MIN_QUOTE_LENGTH) {
    return {
      ok: false,
      rejected: {
        aspect: claim.aspect,
        sourceType,
        reason: "quote_too_short",
        rawPayload: claim,
      },
    };
  }

  const normalizedSource = normalizeForQuoteMatch(fetchedSourceText);
  if (!normalizedSource.includes(normalizedQuote)) {
    return {
      ok: false,
      rejected: {
        aspect: claim.aspect,
        sourceType,
        reason: "quote_not_found_verbatim",
        rawPayload: claim,
      },
    };
  }

  const quoteOrNote = claim.exactQuote.trim();
  const appliesWhen = claim.appliesWhen?.trim() || "always";
  const observedAtUtc = claim.observedAtUtc ?? null;

  return {
    ok: true,
    claim: {
      id: makeClaimId([
        sourceType,
        claim.aspect,
        claim.polarity,
        sourceId,
        normalizedQuote,
      ]),
      aspect: claim.aspect,
      polarity: claim.polarity,
      sourceType,
      quoteOrNote,
      sourceRef: sourceId || undefined,
      appliesWhen,
      observedAtUtc,
    },
  };
}

export function gatePhotoClaim(
  claim: RawPhotoClaim,
  photoCount: number
): { ok: true; claim: VerifiedClaim } | { ok: false; rejected: RejectedClaim } {
  const sourceType: ClaimSourceType = claim.isCommunityMedia
    ? "community_verified_media"
    : "photo_bbox";

  if (!isValidAspect(claim.aspect)) {
    return {
      ok: false,
      rejected: {
        aspect: String(claim.aspect),
        sourceType,
        reason: "invalid_aspect",
        rawPayload: claim,
      },
    };
  }

  if (!isValidPolarity(claim.polarity)) {
    return {
      ok: false,
      rejected: {
        aspect: claim.aspect,
        sourceType,
        reason: "invalid_polarity",
        rawPayload: claim,
      },
    };
  }

  if (
    !Number.isInteger(claim.photoIndex) ||
    claim.photoIndex < 0 ||
    claim.photoIndex >= photoCount
  ) {
    return {
      ok: false,
      rejected: {
        aspect: claim.aspect,
        sourceType,
        reason: "invalid_photo_index",
        rawPayload: claim,
      },
    };
  }

  const bboxCheck = validateBbox(claim.bbox);
  if (!bboxCheck.ok) {
    return {
      ok: false,
      rejected: {
        aspect: claim.aspect,
        sourceType,
        reason: bboxCheck.reason,
        rawPayload: claim,
      },
    };
  }

  const cleanedLabel = sanitizeUiCopy((claim.label ?? "").trim());
  if (cleanedLabel.length === 0) {
    return {
      ok: false,
      rejected: {
        aspect: claim.aspect,
        sourceType,
        reason: "empty_label",
        rawPayload: claim,
      },
    };
  }

  return {
    ok: true,
    claim: {
      id: makeClaimId([
        sourceType,
        claim.aspect,
        claim.polarity,
        claim.photoIndex,
        bboxCheck.bbox.join(","),
        cleanedLabel,
      ]),
      aspect: claim.aspect,
      polarity: claim.polarity,
      sourceType,
      quoteOrNote: cleanedLabel,
      sourceRef: claim.photoRef,
      bbox: bboxCheck.bbox,
      photoIndex: claim.photoIndex,
      appliesWhen: claim.appliesWhen?.trim() || "always",
      observedAtUtc: claim.observedAtUtc ?? null,
    },
  };
}

export function gateVideoClaims(
  claims: RawVideoClaim[],
  wrongVenue: boolean,
  sourceUrl?: string
): { verified: VerifiedClaim[]; rejected: RejectedClaim[] } {
  const verified: VerifiedClaim[] = [];
  const rejected: RejectedClaim[] = [];

  for (const claim of claims) {
    const sourceType: ClaimSourceType = claim.isCommunityMedia
      ? "community_verified_media"
      : "video_audiovisual";

    if (wrongVenue || claim.wrongVenue === true) {
      rejected.push({
        aspect: String(claim.aspect),
        sourceType,
        reason: "wrong_venue",
        rawPayload: claim,
      });
      continue;
    }

    if (!isValidAspect(claim.aspect)) {
      rejected.push({
        aspect: String(claim.aspect),
        sourceType,
        reason: "invalid_aspect",
        rawPayload: claim,
      });
      continue;
    }

    if (!isValidPolarity(claim.polarity)) {
      rejected.push({
        aspect: claim.aspect,
        sourceType,
        reason: "invalid_polarity",
        rawPayload: claim,
      });
      continue;
    }

    if (
      typeof claim.timestamp !== "string" ||
      !isValidTimestamp(claim.timestamp)
    ) {
      rejected.push({
        aspect: claim.aspect,
        sourceType,
        reason: "invalid_timestamp",
        rawPayload: claim,
      });
      continue;
    }

    if (
      typeof claim.modality !== "string" ||
      !VALID_MODALITIES.has(claim.modality)
    ) {
      rejected.push({
        aspect: claim.aspect,
        sourceType,
        reason: "invalid_modality",
        rawPayload: claim,
      });
      continue;
    }

    let validBbox: BoundingBox | undefined;
    if (claim.bbox !== undefined) {
      const bboxCheck = validateBbox(claim.bbox);
      if (!bboxCheck.ok) {
        rejected.push({
          aspect: claim.aspect,
          sourceType,
          reason: bboxCheck.reason,
          rawPayload: claim,
        });
        continue;
      }
      validBbox = bboxCheck.bbox;
    }

    const observation = sanitizeUiCopy((claim.observation ?? "").trim());
    if (observation.length === 0) {
      rejected.push({
        aspect: claim.aspect,
        sourceType,
        reason: "empty_observation",
        rawPayload: claim,
      });
      continue;
    }

    const timestamp = claim.timestamp.trim();
    const modality = claim.modality as VideoModality;
    const sourceRef = claim.videoRef ?? sourceUrl;

    verified.push({
      id: makeClaimId([
        sourceType,
        claim.aspect,
        claim.polarity,
        timestamp,
        modality,
        sourceRef,
        observation,
      ]),
      aspect: claim.aspect,
      polarity: claim.polarity,
      sourceType,
      quoteOrNote: observation,
      sourceRef,
      bbox: validBbox,
      photoThumbnailData: claim.keyframeThumbnailData,
      videoTimestamp: timestamp,
      videoModality: modality,
      appliesWhen: claim.appliesWhen?.trim() || "always",
      observedAtUtc: claim.observedAtUtc ?? null,
    });
  }

  return { verified, rejected };
}

export function extractPlacesStructuredClaims(
  snapshot: VenueSnapshot
): VerifiedClaim[] {
  const opts = snapshot.accessibilityOptions;
  if (!opts) return [];

  const claims: VerifiedClaim[] = [];
  const sourceRef = snapshot.googleMapsUri ?? `places/${snapshot.placeId}`;
  const observedAtUtc = snapshot.fetchedAtUtc ?? null;

  const pushClaim = (
    aspect: AspectKey,
    polarity: ClaimPolarity,
    quoteOrNote: string
  ): void => {
    claims.push({
      id: makeClaimId(["places_structured", snapshot.placeId, aspect, polarity]),
      aspect,
      polarity,
      sourceType: "places_structured",
      quoteOrNote: sanitizeUiCopy(quoteOrNote),
      sourceRef,
      appliesWhen: "always",
      observedAtUtc,
    });
  };

  if (typeof opts.wheelchairAccessibleEntrance === "boolean") {
    if (opts.wheelchairAccessibleEntrance) {
      pushClaim(
        "entrance_steps",
        1,
        "Google Places listing reports a step-free entrance."
      );
      pushClaim(
        "ramp",
        1,
        "Google Places listing reports a step-free or ramped entrance."
      );
    } else {
      pushClaim(
        "entrance_steps",
        -1,
        "Google Places listing reports the entrance is not step-free."
      );
      pushClaim(
        "ramp",
        -1,
        "Google Places listing reports no step-free or ramped entrance."
      );
    }
  }

  if (typeof opts.wheelchairAccessibleRestroom === "boolean") {
    pushClaim(
      "toilet_accessible",
      opts.wheelchairAccessibleRestroom ? 1 : -1,
      opts.wheelchairAccessibleRestroom
        ? "Google Places listing reports a step-free restroom with grab bars."
        : "Google Places listing reports no step-free restroom on site."
    );
  }

  if (typeof opts.wheelchairAccessibleSeating === "boolean") {
    pushClaim(
      "seating",
      opts.wheelchairAccessibleSeating ? 1 : -1,
      opts.wheelchairAccessibleSeating
        ? "Google Places listing reports wheelchair-usable seating."
        : "Google Places listing reports limited wheelchair-usable seating."
    );
    pushClaim(
      "aisle_space",
      opts.wheelchairAccessibleSeating ? 1 : -1,
      opts.wheelchairAccessibleSeating
        ? "Google Places listing reports seating space that accommodates wheelchairs."
        : "Google Places listing reports tight seating layout for mobility aids."
    );
  }

  if (typeof opts.wheelchairAccessibleParking === "boolean") {
    pushClaim(
      "parking_dropoff",
      opts.wheelchairAccessibleParking ? 1 : -1,
      opts.wheelchairAccessibleParking
        ? "Google Places listing reports designated step-free parking or drop-off."
        : "Google Places listing reports no designated step-free parking or drop-off."
    );
  }

  return claims;
}
