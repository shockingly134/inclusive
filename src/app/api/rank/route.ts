import { NextRequest } from "next/server";
import { z } from "zod";
import {
  ASPECT_KEYS,
  evaluateVenue,
  extractPlacesStructuredClaims,
  generatePracticalFixes,
  rankVenues,
  type RankVenueInput,
  type VenueEvaluationResult,
  type VenueSnapshot,
  type VerifiedClaim,
} from "@/core";
import { fail, ok } from "@/lib/api-response";
import {
  getCachedEvidenceByPlaceId,
  getCachedSnapshot,
  upsertSnapshot,
} from "@/db/pool";
import {
  fetchPlaceSnapshot,
  GoogleMapsApiError,
  isMapsConfigured,
  searchSingaporePlaces,
} from "@/lib/google-maps";

const SNAPSHOT_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_RANK_CANDIDATES = 6;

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

const CandidateSchema = z.object({
  placeId: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1).max(300),
  address: z.string().trim().max(400).optional(),
  whySuggested: z.string().trim().max(500).optional(),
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

const RankRequestSchema = z
  .object({
    candidates: z.array(CandidateSchema).max(12).optional(),
    activity: z.string().trim().max(300).optional(),
    area: z.string().trim().max(200).optional(),
    radiusMeters: z.number().min(200).max(30000).optional(),
    requirements: RequirementsSchema,
    journey: JourneySchema,
  })
  .refine(
    (v) =>
      Boolean(
        (v.candidates && v.candidates.length > 0) ||
          (v.activity && v.activity.trim().length > 0) ||
          (v.area && v.area.trim().length > 0)
      ),
    {
      message: "Provide either non-empty candidates or activity/area to search.",
    }
  );

function deduplicateClaims(claims: VerifiedClaim[]): VerifiedClaim[] {
  const seen = new Set<string>();
  const out: VerifiedClaim[] = [];
  for (const claim of claims) {
    const key = `${claim.aspect}|${claim.sourceType}|${claim.polarity}|${claim.quoteOrNote}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(claim);
    }
  }
  return out;
}

async function resolveCandidateSnapshot(candidate: {
  placeId?: string;
  name: string;
  address?: string;
}): Promise<VenueSnapshot | null> {
  let resolvedPlaceId = candidate.placeId?.trim();

  if (!resolvedPlaceId) {
    if (!isMapsConfigured()) return null;
    const query = [candidate.name, candidate.address].filter(Boolean).join(" ");
    const matches = await searchSingaporePlaces(query);
    if (matches.length === 0) return null;
    resolvedPlaceId = matches[0].placeId;
  }

  const cached = await getCachedSnapshot(resolvedPlaceId);
  const ageMs = cached
    ? Date.now() - Date.parse(cached.fetchedAtUtc)
    : Number.POSITIVE_INFINITY;
  const isFresh = Number.isFinite(ageMs) && ageMs < SNAPSHOT_TTL_MS;

  if (cached && (isFresh || !isMapsConfigured())) {
    return cached;
  }

  if (!isMapsConfigured()) {
    return null;
  }

  const freshSnapshot = await fetchPlaceSnapshot(resolvedPlaceId);
  await upsertSnapshot(freshSnapshot);
  return freshSnapshot;
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("invalid_json", "Request body must be valid JSON.", 400);
  }

  const parsed = RankRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      "validation_error",
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      400
    );
  }

  const { requirements, journey, activity, area } = parsed.data;
  let candidates = (parsed.data.candidates ?? []).slice(0, MAX_RANK_CANDIDATES);

  // Server-side discovery fallback when candidates are omitted or empty
  if (candidates.length === 0) {
    if (!isMapsConfigured()) {
      return fail(
        "maps_not_configured",
        "GOOGLE_MAPS_API_KEY is not configured on the server to search Singapore places.",
        503
      );
    }
    try {
      const searchQuery = [activity?.trim(), area?.trim()]
        .filter(Boolean)
        .join(" ");
      const discovered = await searchSingaporePlaces(searchQuery || "Singapore", area);
      candidates = discovered.slice(0, MAX_RANK_CANDIDATES).map((place) => ({
        placeId: place.placeId,
        name: place.name,
        address: place.address,
        whySuggested: area
          ? `Found near ${area} via Places search`
          : "Found via Singapore Places search",
      }));
    } catch (err) {
      const status = err instanceof GoogleMapsApiError ? err.statusCode : 502;
      return fail(
        "places_search_failed",
        err instanceof Error
          ? err.message
          : "Failed to discover candidate venues in Singapore.",
        status
      );
    }
  }

  if (candidates.length === 0) {
    return fail(
      "no_candidates_resolved",
      "No matching Singapore venues found for that search.",
      404
    );
  }

  const settled = await Promise.allSettled(
    candidates.map(async (candidate): Promise<RankVenueInput | null> => {
      const snapshot = await resolveCandidateSnapshot(candidate);
      if (!snapshot) return null;

      const cachedClaims = await getCachedEvidenceByPlaceId(snapshot.placeId);
      const placesStructured = extractPlacesStructuredClaims(snapshot);
      const verifiedClaims = deduplicateClaims([
        ...cachedClaims,
        ...placesStructured,
      ]);

      const baseEvaluation = evaluateVenue({
        snapshot,
        requirements,
        journey,
        verifiedClaims,
        rejectedClaims: [],
      });

      const fixes = generatePracticalFixes({
        snapshot,
        requirements,
        journey,
        verifiedClaims,
        rejectedClaims: [],
        baseEvaluation,
      });

      const evaluation: VenueEvaluationResult = {
        ...baseEvaluation,
        fixes,
      };

      return {
        snapshot,
        evaluation,
        whySuggested: candidate.whySuggested,
      };
    })
  );

  const resolvedItems: RankVenueInput[] = [];
  for (const outcome of settled) {
    if (outcome.status === "fulfilled" && outcome.value !== null) {
      resolvedItems.push(outcome.value);
    }
  }

  if (resolvedItems.length === 0) {
    if (!isMapsConfigured()) {
      return fail(
        "maps_not_configured",
        "GOOGLE_MAPS_API_KEY is not configured on the server to resolve candidate venues.",
        503
      );
    }
    return fail(
      "no_candidates_resolved",
      "None of the candidate places could be resolved in Singapore.",
      404
    );
  }

  const ranked = rankVenues(resolvedItems);
  return ok({ ranked });
}
