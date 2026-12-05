import { NextRequest } from "next/server";
import { z } from "zod";
import {
  ASPECT_KEYS,
  extractPlacesStructuredClaims,
  evaluateVenue,
  gatePhotoClaim,
  gateTextClaim,
  gateVideoClaims,
  generatePracticalFixes,
  type RawPhotoClaim,
  type RawTextClaim,
  type RawVideoClaim,
  type RejectedClaim,
  type VenueEvaluationResult,
  type VenueSnapshot,
  type VerifiedClaim,
} from "@/core";
import { fail, ok } from "@/lib/api-response";
import {
  getCachedEvidenceByPlaceId,
  insertVerifiedEvidence,
  saveVenueEvaluation,
} from "@/db/pool";
import { fetchPublicPageText, isSafePublicHttpsUrl } from "@/lib/server-fetch";

const MAX_GROUNDED_URLS = 6;

const AspectKeyEnum = z.enum(ASPECT_KEYS);
const RequirementTierEnum = z.enum(["critical_must", "must", "prefer"]);
const TransportModeEnum = z.enum([
  "car_wheelchair",
  "car_standard",
  "taxi_grab",
  "mrt_bus",
  "walking_mobility_aid",
]);
const StayDurationEnum = z.enum([
  "quick_under_45m",
  "meal_1_to_2h",
  "extended_3h_plus",
]);

const VenueSnapshotSchema = z.object({
  placeId: z.string().trim().min(1),
  name: z.string().trim().min(1),
  address: z.string().default("Singapore"),
  lat: z.number(),
  lng: z.number(),
  priceLevel: z
    .enum([
      "PRICE_LEVEL_FREE",
      "PRICE_LEVEL_INEXPENSIVE",
      "PRICE_LEVEL_MODERATE",
      "PRICE_LEVEL_EXPENSIVE",
      "PRICE_LEVEL_VERY_EXPENSIVE",
      "PRICE_LEVEL_UNSPECIFIED",
    ])
    .nullable()
    .default(null),
  rating: z.number().nullable().optional(),
  userRatingCount: z.number().nullable().optional(),
  primaryType: z.string().nullable().optional(),
  websiteUri: z.string().nullable().optional(),
  googleMapsUri: z.string().nullable().optional(),
  accessibilityOptions: z
    .object({
      wheelchairAccessibleParking: z.boolean().optional(),
      wheelchairAccessibleEntrance: z.boolean().optional(),
      wheelchairAccessibleRestroom: z.boolean().optional(),
      wheelchairAccessibleSeating: z.boolean().optional(),
    })
    .default({}),
  reviews: z
    .array(
      z.object({
        id: z.string(),
        text: z.string(),
        rating: z.number().optional(),
        publishTimeUtc: z.string().nullable(),
        relativePublishTimeDescription: z.string().optional(),
        authorAttribution: z.string().optional(),
      })
    )
    .default([]),
  photos: z
    .array(
      z.object({
        name: z.string(),
        widthPx: z.number().optional(),
        heightPx: z.number().optional(),
        proxyUrl: z.string().optional(),
        attributions: z.array(z.string()).optional(),
      })
    )
    .default([]),
  nearestStation: z
    .object({
      placeId: z.string(),
      name: z.string(),
      lat: z.number(),
      lng: z.number(),
      distanceMeters: z.number().optional(),
    })
    .nullable()
    .default(null),
  walkingRoute: z
    .object({
      distanceMeters: z.number(),
      durationSeconds: z.number(),
      originName: z.string(),
      destinationName: z.string(),
      polyline: z.string().optional(),
    })
    .nullable()
    .default(null),
  fetchedAtUtc: z.string(),
});

const RequirementsSchema = z.object({
  items: z.array(
    z.object({
      aspect: AspectKeyEnum,
      tier: RequirementTierEnum,
      reason: z.string().optional(),
    })
  ),
  hasMobilityOrStaminaNeed: z.boolean(),
  requirementHash: z.string().min(1),
  memberCount: z.number().int().min(0),
});

const JourneySchema = z.object({
  plannedAtUtc: z.string().min(1),
  transportMode: TransportModeEnum,
  stayDuration: StayDurationEnum,
  maxTravelMins: z.number().min(1).max(300),
  budgetPerPersonSgd: z.number().min(0).nullable(),
  groupSize: z.number().int().min(1).max(50),
  expectRainOrHeat: z.boolean(),
  originLabel: z.string().default("Singapore"),
  originLat: z.number().optional(),
  originLng: z.number().optional(),
});

const EvaluateRequestSchema = z.object({
  snapshot: VenueSnapshotSchema,
  requirements: RequirementsSchema,
  journey: JourneySchema,
  rawTextClaims: z.array(z.record(z.unknown())).default([]),
  rawPhotoClaims: z.array(z.record(z.unknown())).default([]),
  rawVideoClaims: z.array(z.record(z.unknown())).default([]),
  wrongVenue: z.boolean().default(false),
  groundedUrls: z.array(z.string()).default([]),
  videoSourceUrl: z.string().optional(),
});

function deduplicateClaims(claims: VerifiedClaim[]): VerifiedClaim[] {
  const seen = new Set<string>();
  const result: VerifiedClaim[] = [];
  for (const claim of claims) {
    const key = `${claim.aspect}|${claim.sourceType}|${claim.polarity}|${claim.quoteOrNote}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(claim);
    }
  }
  return result;
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("invalid_json", "Request body must be valid JSON.", 400);
  }

  const parsed = EvaluateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      "validation_error",
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      400
    );
  }

  const snapshot = parsed.data.snapshot as VenueSnapshot;
  const {
    requirements,
    journey,
    rawTextClaims,
    rawPhotoClaims,
    rawVideoClaims,
    wrongVenue,
    groundedUrls,
    videoSourceUrl,
  } = parsed.data;

  // 1. Independently fetch each unique safe grounded URL in parallel (max 6)
  const uniqueSafeUrls = Array.from(
    new Set(
      groundedUrls
        .map((u) => u.trim())
        .filter((u) => isSafePublicHttpsUrl(u))
    )
  ).slice(0, MAX_GROUNDED_URLS);

  const allowedUrls = new Set<string>(uniqueSafeUrls);
  const fetchedEntries = await Promise.all(
    uniqueSafeUrls.map(async (url) => {
      const res = await fetchPublicPageText(url);
      return [url, res.ok ? res.text : null] as const;
    })
  );
  const fetchedTextByUrl = new Map<string, string | null>(fetchedEntries);

  // Build map of Google Places reviews for verbatim review quote verification
  const reviewById = new Map(
    snapshot.reviews.map((rev) => [rev.id.trim(), rev])
  );

  const verifiedThisRun: VerifiedClaim[] = [];
  const rejectedClaims: RejectedClaim[] = [];

  // 2. Gate raw text claims (web URLs & Places reviews)
  for (const rawItem of rawTextClaims) {
    const rawClaim = rawItem as unknown as RawTextClaim;
    const sourceId =
      typeof rawClaim.sourceId === "string" ? rawClaim.sourceId.trim() : "";

    let sourceText: string | null = null;
    if (/^https?:\/\//i.test(sourceId)) {
      sourceText = fetchedTextByUrl.get(sourceId) ?? null;
    } else if (sourceId) {
      const matchedReview = reviewById.get(sourceId);
      if (matchedReview) {
        sourceText = matchedReview.text;
        if (!rawClaim.observedAtUtc && matchedReview.publishTimeUtc) {
          rawClaim.observedAtUtc = matchedReview.publishTimeUtc;
        }
      }
    }

    const gated = gateTextClaim(rawClaim, sourceText, allowedUrls);
    if (gated.ok) {
      verifiedThisRun.push(gated.claim);
    } else {
      rejectedClaims.push(gated.rejected);
    }
  }

  // 3. Gate raw photo claims against snapshot photo count
  const photoCount = snapshot.photos.length;
  for (const rawItem of rawPhotoClaims) {
    const rawPhoto = rawItem as unknown as RawPhotoClaim;
    const gated = gatePhotoClaim(rawPhoto, photoCount);
    if (gated.ok) {
      verifiedThisRun.push(gated.claim);
    } else {
      rejectedClaims.push(gated.rejected);
    }
  }

  // 4. Gate raw video claims (supports wrongVenue fail-closed rejection)
  const gatedVideo = gateVideoClaims(
    rawVideoClaims as unknown as RawVideoClaim[],
    wrongVenue,
    videoSourceUrl
  );
  verifiedThisRun.push(...gatedVideo.verified);
  rejectedClaims.push(...gatedVideo.rejected);

  // 5. Extract structured Google Places accessibility flags
  const placesStructured = extractPlacesStructuredClaims(snapshot);

  // 6. Merge cached community & previously verified evidence from Postgres/memory
  const cachedClaims = await getCachedEvidenceByPlaceId(snapshot.placeId);
  const reusedCachedCount = cachedClaims.length;

  // Persist newly verified non-places_structured claims into venue_evidence_cache
  const claimsToCache = verifiedThisRun.filter(
    (c) => c.sourceType !== "places_structured"
  );
  if (claimsToCache.length > 0) {
    await insertVerifiedEvidence(snapshot.placeId, claimsToCache);
  }

  const mergedVerifiedClaims = deduplicateClaims([
    ...cachedClaims,
    ...placesStructured,
    ...verifiedThisRun,
  ]);

  // 7. Pure-math scoring & deterministic practical fixes
  const baseEvaluation = evaluateVenue({
    snapshot,
    requirements,
    journey,
    verifiedClaims: mergedVerifiedClaims,
    rejectedClaims,
  });

  const fixes = generatePracticalFixes({
    snapshot,
    requirements,
    journey,
    verifiedClaims: mergedVerifiedClaims,
    rejectedClaims,
    baseEvaluation,
  });

  const evaluation: VenueEvaluationResult = {
    ...baseEvaluation,
    fixes,
  };

  await saveVenueEvaluation(
    snapshot.placeId,
    requirements.requirementHash,
    journey,
    evaluation
  );

  return ok({
    evaluation,
    fixes,
    reusedCachedCount,
  });
}
