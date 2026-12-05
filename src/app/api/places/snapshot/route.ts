import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api-response";
import {
  getCachedEvidenceByPlaceId,
  getCachedSnapshot,
  listCommunityReviews,
  upsertSnapshot,
} from "@/db/pool";
import {
  fetchPlaceSnapshot,
  GoogleMapsApiError,
  isMapsConfigured,
  searchSingaporePlaces,
} from "@/lib/google-maps";

const SNAPSHOT_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

const SnapshotRequestSchema = z
  .object({
    placeId: z.string().trim().min(1).max(300).optional(),
    query: z.string().trim().min(1).max(500).optional(),
    forceRefresh: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.placeId || v.query), {
    message: "Either placeId or query is required.",
  });

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("invalid_json", "Request body must be valid JSON.", 400);
  }

  const parsed = SnapshotRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      "validation_error",
      parsed.error.issues.map((i) => i.message).join("; "),
      400
    );
  }

  try {
    let resolvedPlaceId = parsed.data.placeId;

    if (!resolvedPlaceId && parsed.data.query) {
      if (!isMapsConfigured()) {
        return fail(
          "maps_not_configured",
          "GOOGLE_MAPS_API_KEY is not configured on the server to resolve a venue query. See ENV_SETUP.md.",
          503
        );
      }
      const candidates = await searchSingaporePlaces(parsed.data.query);
      if (candidates.length === 0) {
        return fail(
          "place_not_found",
          "No matching Singapore place was found for that query.",
          404
        );
      }
      resolvedPlaceId = candidates[0].placeId;
    }

    if (!resolvedPlaceId) {
      return fail("place_not_found", "Unable to determine placeId.", 404);
    }

    const cached = await getCachedSnapshot(resolvedPlaceId);
    const cacheAgeMs = cached
      ? Date.now() - Date.parse(cached.fetchedAtUtc)
      : Number.POSITIVE_INFINITY;
    const isFresh = Number.isFinite(cacheAgeMs) && cacheAgeMs < SNAPSHOT_TTL_MS;

    let snapshot = cached;
    let fromSnapshotCache = false;

    if (cached && !parsed.data.forceRefresh && (isFresh || !isMapsConfigured())) {
      fromSnapshotCache = true;
    } else if (isMapsConfigured()) {
      snapshot = await fetchPlaceSnapshot(resolvedPlaceId);
      await upsertSnapshot(snapshot);
      fromSnapshotCache = false;
    } else {
      return fail(
        "maps_not_configured",
        "GOOGLE_MAPS_API_KEY is not configured and no cached snapshot exists for this venue.",
        503
      );
    }

    const [cachedEvidence, communityReviews] = await Promise.all([
      getCachedEvidenceByPlaceId(snapshot!.placeId),
      listCommunityReviews(snapshot!.placeId),
    ]);

    return ok({
      snapshot: snapshot!,
      cachedEvidence,
      communityReviewsCount: communityReviews.length,
      fromSnapshotCache,
    });
  } catch (err) {
    const status = err instanceof GoogleMapsApiError ? err.statusCode : 502;
    return fail(
      "snapshot_failed",
      err instanceof Error ? err.message : "Failed to load venue snapshot.",
      status
    );
  }
}
