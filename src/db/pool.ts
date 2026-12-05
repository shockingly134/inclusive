import { randomUUID } from "node:crypto";
import { Pool, type PoolConfig } from "pg";
import {
  ASPECT_KEYS,
  type AspectKey,
  type BoundingBox,
  type ClaimPolarity,
  type ClaimSourceType,
  type CommunityReviewInput,
  type CommunityReviewRecord,
  type JourneyContext,
  type NearestTransitStation,
  type PlacesAccessibilityOptions,
  type PriceLevel,
  type VenueEvaluationResult,
  type VenuePhotoRef,
  type VenueReviewSnippet,
  type VenueSnapshot,
  type VerifiedClaim,
  type VideoModality,
  type WalkingRouteInfo,
} from "@/core/types";

const VALID_ASPECTS = new Set<string>(ASPECT_KEYS);
const VALID_SOURCE_TYPES = new Set<ClaimSourceType>([
  "places_structured",
  "community_verified_media",
  "video_audiovisual",
  "photo_bbox",
  "verbatim_quote",
  "community_text",
]);

interface InMemoryStore {
  snapshots: Map<string, VenueSnapshot>;
  evidenceByPlace: Map<string, VerifiedClaim[]>;
  reviews: CommunityReviewRecord[];
  evaluations: Array<{
    id: string;
    placeId: string;
    requirementHash: string;
    journey: JourneyContext;
    evaluation: VenueEvaluationResult;
    createdAtUtc: string;
  }>;
}

const memoryStore: InMemoryStore = {
  snapshots: new Map(),
  evidenceByPlace: new Map(),
  reviews: [],
  evaluations: [],
};

let poolInstance: Pool | null = null;
let fallbackWarned = false;
let forceMemoryFallback = false;

function warnMemoryFallbackOnce(reason: string): void {
  if (fallbackWarned) return;
  fallbackWarned = true;
  console.warn(
    `[inclusiwe-db] Using in-memory store fallback (${reason}). Set DATABASE_URL or INSTANCE_CONNECTION_NAME for Postgres persistence.`
  );
}

function isPlaceholderValue(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return (
    trimmed.includes("your-db-password") ||
    trimmed.includes("your-gcp-project") ||
    trimmed.includes("your-project-id")
  );
}

export function isDbConfigured(): boolean {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl && !isPlaceholderValue(databaseUrl)) {
    return true;
  }

  const instanceConnectionName = process.env.INSTANCE_CONNECTION_NAME?.trim();
  const dbUser = process.env.DB_USER?.trim();
  const dbPass = process.env.DB_PASS?.trim();
  const dbName = process.env.DB_NAME?.trim();

  return Boolean(
    instanceConnectionName &&
      !isPlaceholderValue(instanceConnectionName) &&
      dbUser &&
      dbPass &&
      !isPlaceholderValue(dbPass) &&
      dbName
  );
}

function getPool(): Pool | null {
  if (forceMemoryFallback || !isDbConfigured()) {
    warnMemoryFallbackOnce(
      forceMemoryFallback
        ? "Postgres unavailable in current environment"
        : "DATABASE_URL and INSTANCE_CONNECTION_NAME not configured"
    );
    return null;
  }

  if (poolInstance) {
    return poolInstance;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  let config: PoolConfig;

  if (databaseUrl && !isPlaceholderValue(databaseUrl)) {
    config = {
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 3_000,
    };
  } else {
    const instanceConnectionName = process.env.INSTANCE_CONNECTION_NAME!.trim();
    config = {
      host: `/cloudsql/${instanceConnectionName}`,
      user: process.env.DB_USER!.trim(),
      password: process.env.DB_PASS!.trim(),
      database: process.env.DB_NAME!.trim(),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 3_000,
    };
  }

  poolInstance = new Pool(config);
  poolInstance.on("error", (err) => {
    warnMemoryFallbackOnce(err.message);
  });
  return poolInstance;
}

async function runWithDbOrMemory<T>(
  dbFn: (pool: Pool) => Promise<T>,
  memoryFn: () => T | Promise<T>
): Promise<T> {
  const pool = getPool();
  if (!pool) {
    return memoryFn();
  }

  try {
    return await dbFn(pool);
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown_db_error";
    forceMemoryFallback = true;
    warnMemoryFallbackOnce(`Postgres query failed: ${message}`);
    return memoryFn();
  }
}

function toIsoUtc(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export async function getCachedSnapshot(
  placeId: string
): Promise<VenueSnapshot | null> {
  if (!placeId) return null;

  return runWithDbOrMemory(
    async (pool) => {
      const res = await pool.query<{
        place_id: string;
        name: string;
        address: string;
        lat: number;
        lng: number;
        price_level: PriceLevel | null;
        rating: number | null;
        user_rating_count: number | null;
        primary_type: string | null;
        website_uri: string | null;
        google_maps_uri: string | null;
        accessibility_options_json: PlacesAccessibilityOptions | null;
        reviews_json: VenueReviewSnippet[] | null;
        photos_json: VenuePhotoRef[] | null;
        nearest_station_json: NearestTransitStation | null;
        walking_route_json: WalkingRouteInfo | null;
        fetched_at: Date | string;
      }>(
        `SELECT place_id, name, address, lat, lng, price_level, rating, user_rating_count,
                primary_type, website_uri, google_maps_uri, accessibility_options_json,
                reviews_json, photos_json, nearest_station_json, walking_route_json, fetched_at
         FROM venue_snapshots
         WHERE place_id = $1
         LIMIT 1`,
        [placeId]
      );

      if (res.rowCount === 0) return null;
      const row = res.rows[0];
      return {
        placeId: row.place_id,
        name: row.name,
        address: row.address,
        lat: Number(row.lat),
        lng: Number(row.lng),
        priceLevel: row.price_level ?? null,
        rating: row.rating !== null ? Number(row.rating) : null,
        userRatingCount:
          row.user_rating_count !== null ? Number(row.user_rating_count) : null,
        primaryType: row.primary_type ?? null,
        websiteUri: row.website_uri ?? null,
        googleMapsUri: row.google_maps_uri ?? null,
        accessibilityOptions: row.accessibility_options_json ?? {},
        reviews: Array.isArray(row.reviews_json) ? row.reviews_json : [],
        photos: Array.isArray(row.photos_json) ? row.photos_json : [],
        nearestStation: row.nearest_station_json ?? null,
        walkingRoute: row.walking_route_json ?? null,
        fetchedAtUtc: toIsoUtc(row.fetched_at) ?? new Date().toISOString(),
      };
    },
    () => memoryStore.snapshots.get(placeId) ?? null
  );
}

export async function upsertSnapshot(snapshot: VenueSnapshot): Promise<void> {
  await runWithDbOrMemory(
    async (pool) => {
      await pool.query(
        `INSERT INTO venue_snapshots (
           place_id, name, address, lat, lng, price_level, rating, user_rating_count,
           primary_type, website_uri, google_maps_uri, accessibility_options_json,
           reviews_json, photos_json, nearest_station_json, walking_route_json,
           fetched_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8,
           $9, $10, $11, $12::jsonb,
           $13::jsonb, $14::jsonb, $15::jsonb, $16::jsonb,
           $17::timestamptz, NOW()
         )
         ON CONFLICT (place_id) DO UPDATE SET
           name = EXCLUDED.name,
           address = EXCLUDED.address,
           lat = EXCLUDED.lat,
           lng = EXCLUDED.lng,
           price_level = EXCLUDED.price_level,
           rating = EXCLUDED.rating,
           user_rating_count = EXCLUDED.user_rating_count,
           primary_type = EXCLUDED.primary_type,
           website_uri = EXCLUDED.website_uri,
           google_maps_uri = EXCLUDED.google_maps_uri,
           accessibility_options_json = EXCLUDED.accessibility_options_json,
           reviews_json = EXCLUDED.reviews_json,
           photos_json = EXCLUDED.photos_json,
           nearest_station_json = EXCLUDED.nearest_station_json,
           walking_route_json = EXCLUDED.walking_route_json,
           fetched_at = EXCLUDED.fetched_at,
           updated_at = NOW()`,
        [
          snapshot.placeId,
          snapshot.name,
          snapshot.address,
          snapshot.lat,
          snapshot.lng,
          snapshot.priceLevel ?? null,
          snapshot.rating ?? null,
          snapshot.userRatingCount ?? null,
          snapshot.primaryType ?? null,
          snapshot.websiteUri ?? null,
          snapshot.googleMapsUri ?? null,
          JSON.stringify(snapshot.accessibilityOptions ?? {}),
          JSON.stringify(snapshot.reviews ?? []),
          JSON.stringify(snapshot.photos ?? []),
          snapshot.nearestStation ? JSON.stringify(snapshot.nearestStation) : null,
          snapshot.walkingRoute ? JSON.stringify(snapshot.walkingRoute) : null,
          snapshot.fetchedAtUtc || new Date().toISOString(),
        ]
      );
      memoryStore.snapshots.set(snapshot.placeId, snapshot);
    },
    () => {
      memoryStore.snapshots.set(snapshot.placeId, snapshot);
    }
  );
}

function sanitizeClaimForStorage(claim: VerifiedClaim): VerifiedClaim | null {
  if (!VALID_ASPECTS.has(claim.aspect)) return null;
  if (!VALID_SOURCE_TYPES.has(claim.sourceType)) return null;
  if (claim.polarity !== -1 && claim.polarity !== 0 && claim.polarity !== 1) {
    return null;
  }
  const quoteOrNote = (claim.quoteOrNote ?? "").trim();
  if (!quoteOrNote) return null;

  return {
    ...claim,
    id: claim.id || randomUUID(),
    quoteOrNote,
    appliesWhen: claim.appliesWhen || "always",
    observedAtUtc: claim.observedAtUtc ?? null,
  };
}

export async function getCachedEvidenceByPlaceId(
  placeId: string
): Promise<VerifiedClaim[]> {
  if (!placeId) return [];

  return runWithDbOrMemory(
    async (pool) => {
      const res = await pool.query<{
        id: string;
        source_type: ClaimSourceType;
        aspect_key: AspectKey;
        polarity: number;
        quote_or_note: string;
        source_ref: string | null;
        photo_thumbnail_data: string | null;
        bbox_json: BoundingBox | null;
        video_timestamp: string | null;
        video_modality: VideoModality | null;
        applies_when: string;
        observed_at: Date | string | null;
      }>(
        `SELECT id, source_type, aspect_key, polarity, quote_or_note, source_ref,
                photo_thumbnail_data, bbox_json, video_timestamp, video_modality,
                applies_when, observed_at
         FROM venue_evidence_cache
         WHERE place_id = $1
         ORDER BY created_at DESC
         LIMIT 200`,
        [placeId]
      );

      return res.rows.map((row) => ({
        id: row.id,
        aspect: row.aspect_key,
        polarity: (row.polarity === 1 ? 1 : row.polarity === -1 ? -1 : 0) as ClaimPolarity,
        sourceType: row.source_type,
        quoteOrNote: row.quote_or_note,
        sourceRef: row.source_ref ?? undefined,
        photoThumbnailData: row.photo_thumbnail_data ?? undefined,
        bbox: Array.isArray(row.bbox_json) ? row.bbox_json : undefined,
        videoTimestamp: row.video_timestamp ?? undefined,
        videoModality: row.video_modality ?? undefined,
        appliesWhen: row.applies_when || "always",
        observedAtUtc: toIsoUtc(row.observed_at),
        fromCommunityCache: true,
      }));
    },
    () => {
      const stored = memoryStore.evidenceByPlace.get(placeId) ?? [];
      return stored.map((claim) => ({
        ...claim,
        fromCommunityCache: true,
      }));
    }
  );
}

function appendClaimsToMemory(placeId: string, claims: VerifiedClaim[]): void {
  const existing = memoryStore.evidenceByPlace.get(placeId) ?? [];
  const seenKeys = new Set(
    existing.map(
      (c) => `${c.aspect}|${c.sourceType}|${c.polarity}|${c.quoteOrNote}`
    )
  );

  const additions: VerifiedClaim[] = [];
  for (const claim of claims) {
    const key = `${claim.aspect}|${claim.sourceType}|${claim.polarity}|${claim.quoteOrNote}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      additions.push({
        ...claim,
        fromCommunityCache: true,
      });
    }
  }

  memoryStore.evidenceByPlace.set(placeId, [...additions, ...existing].slice(0, 200));
}

export async function insertVerifiedEvidence(
  placeId: string,
  claims: VerifiedClaim[],
  reviewId?: string
): Promise<number> {
  const sanitized = claims
    .map(sanitizeClaimForStorage)
    .filter((c): c is VerifiedClaim => c !== null);

  if (!placeId || sanitized.length === 0) return 0;

  return runWithDbOrMemory(
    async (pool) => {
      let inserted = 0;
      for (const claim of sanitized) {
        // Avoid duplicating identical cached claims for the same venue
        const dupCheck = await pool.query<{ id: string }>(
          `SELECT id FROM venue_evidence_cache
           WHERE place_id = $1
             AND aspect_key = $2
             AND source_type = $3
             AND polarity = $4
             AND quote_or_note = $5
           LIMIT 1`,
          [
            placeId,
            claim.aspect,
            claim.sourceType,
            claim.polarity,
            claim.quoteOrNote,
          ]
        );
        if ((dupCheck.rowCount ?? 0) > 0) continue;

        await pool.query(
          `INSERT INTO venue_evidence_cache (
             place_id, review_id, source_type, aspect_key, polarity, quote_or_note,
             source_ref, photo_thumbnail_data, bbox_json, video_timestamp,
             video_modality, applies_when, observed_at
           ) VALUES (
             $1, $2::uuid, $3, $4, $5, $6,
             $7, $8, $9::jsonb, $10,
             $11, $12, $13::timestamptz
           )`,
          [
            placeId,
            reviewId ?? null,
            claim.sourceType,
            claim.aspect,
            claim.polarity,
            claim.quoteOrNote,
            claim.sourceRef ?? null,
            claim.photoThumbnailData ?? null,
            claim.bbox ? JSON.stringify(claim.bbox) : null,
            claim.videoTimestamp ?? null,
            claim.videoModality ?? null,
            claim.appliesWhen || "always",
            claim.observedAtUtc ?? null,
          ]
        );
        inserted += 1;
      }
      appendClaimsToMemory(placeId, sanitized);
      return inserted;
    },
    () => {
      const before = (memoryStore.evidenceByPlace.get(placeId) ?? []).length;
      appendClaimsToMemory(placeId, sanitized);
      const after = (memoryStore.evidenceByPlace.get(placeId) ?? []).length;
      return Math.max(0, after - before);
    }
  );
}

export async function listCommunityReviews(
  placeId?: string
): Promise<CommunityReviewRecord[]> {
  return runWithDbOrMemory(
    async (pool) => {
      const params: string[] = [];
      const whereClause = placeId ? "WHERE r.place_id = $1" : "";
      if (placeId) params.push(placeId);

      const res = await pool.query<{
        id: string;
        place_id: string;
        place_name: string;
        inclusion_fit_rating: number;
        review_text: string;
        voice_transcript: string | null;
        aspect_checks_json: CommunityReviewRecord["aspectChecks"];
        media_thumbnails_json: CommunityReviewRecord["media"];
        observed_at: Date | string | null;
        created_at: Date | string;
        claims_count: string | number;
      }>(
        `SELECT r.id, r.place_id, r.place_name, r.inclusion_fit_rating, r.review_text,
                r.voice_transcript, r.aspect_checks_json, r.media_thumbnails_json,
                r.observed_at, r.created_at,
                COUNT(e.id)::int AS claims_count
         FROM community_reviews r
         LEFT JOIN venue_evidence_cache e ON e.review_id = r.id
         ${whereClause}
         GROUP BY r.id
         ORDER BY r.created_at DESC
         LIMIT 100`,
        params
      );

      return res.rows.map((row) => ({
        id: row.id,
        placeId: row.place_id,
        placeName: row.place_name,
        inclusionFitRating: row.inclusion_fit_rating as 1 | 2 | 3 | 4 | 5,
        reviewText: row.review_text,
        voiceTranscript: row.voice_transcript ?? null,
        aspectChecks: row.aspect_checks_json ?? {},
        media: Array.isArray(row.media_thumbnails_json)
          ? row.media_thumbnails_json
          : [],
        extractedClaimsCount: Number(row.claims_count ?? 0),
        observedAtUtc: toIsoUtc(row.observed_at),
        createdAtUtc: toIsoUtc(row.created_at) ?? new Date().toISOString(),
      }));
    },
    () => {
      const filtered = placeId
        ? memoryStore.reviews.filter((r) => r.placeId === placeId)
        : memoryStore.reviews;
      return [...filtered].sort((a, b) =>
        b.createdAtUtc.localeCompare(a.createdAtUtc)
      );
    }
  );
}

export async function insertCommunityReview(
  input: CommunityReviewInput,
  extractedClaims: VerifiedClaim[]
): Promise<CommunityReviewRecord> {
  const nowIso = new Date().toISOString();
  const sanitizedClaims = extractedClaims
    .map(sanitizeClaimForStorage)
    .filter((c): c is VerifiedClaim => c !== null);

  return runWithDbOrMemory(
    async (pool) => {
      const reviewRes = await pool.query<{ id: string; created_at: Date | string }>(
        `INSERT INTO community_reviews (
           place_id, place_name, inclusion_fit_rating, review_text, voice_transcript,
           aspect_checks_json, media_thumbnails_json, observed_at
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6::jsonb, $7::jsonb, $8::timestamptz
         )
         RETURNING id, created_at`,
        [
          input.placeId,
          input.placeName,
          input.inclusionFitRating,
          input.reviewText ?? "",
          input.voiceTranscript ?? null,
          JSON.stringify(input.aspectChecks ?? {}),
          JSON.stringify(input.media ?? []),
          input.observedAtUtc ?? nowIso,
        ]
      );

      const reviewId = reviewRes.rows[0].id;
      const createdAtUtc = toIsoUtc(reviewRes.rows[0].created_at) ?? nowIso;

      for (const claim of sanitizedClaims) {
        await pool.query(
          `INSERT INTO venue_evidence_cache (
             place_id, review_id, source_type, aspect_key, polarity, quote_or_note,
             source_ref, photo_thumbnail_data, bbox_json, video_timestamp,
             video_modality, applies_when, observed_at
           ) VALUES (
             $1, $2::uuid, $3, $4, $5, $6,
             $7, $8, $9::jsonb, $10,
             $11, $12, $13::timestamptz
           )`,
          [
            input.placeId,
            reviewId,
            claim.sourceType,
            claim.aspect,
            claim.polarity,
            claim.quoteOrNote,
            claim.sourceRef ?? `community_review:${reviewId}`,
            claim.photoThumbnailData ?? null,
            claim.bbox ? JSON.stringify(claim.bbox) : null,
            claim.videoTimestamp ?? null,
            claim.videoModality ?? null,
            claim.appliesWhen || "always",
            claim.observedAtUtc ?? input.observedAtUtc ?? nowIso,
          ]
        );
      }

      const record: CommunityReviewRecord = {
        id: reviewId,
        placeId: input.placeId,
        placeName: input.placeName,
        inclusionFitRating: input.inclusionFitRating,
        reviewText: input.reviewText ?? "",
        voiceTranscript: input.voiceTranscript ?? null,
        aspectChecks: input.aspectChecks ?? {},
        media: input.media ?? [],
        extractedClaimsCount: sanitizedClaims.length,
        observedAtUtc: input.observedAtUtc ?? nowIso,
        createdAtUtc,
      };
      memoryStore.reviews.unshift(record);
      appendClaimsToMemory(input.placeId, sanitizedClaims);
      return record;
    },
    () => {
      const reviewId = randomUUID();
      const taggedClaims = sanitizedClaims.map((c) => ({
        ...c,
        sourceRef: c.sourceRef ?? `community_review:${reviewId}`,
        observedAtUtc: c.observedAtUtc ?? input.observedAtUtc ?? nowIso,
      }));
      const record: CommunityReviewRecord = {
        id: reviewId,
        placeId: input.placeId,
        placeName: input.placeName,
        inclusionFitRating: input.inclusionFitRating,
        reviewText: input.reviewText ?? "",
        voiceTranscript: input.voiceTranscript ?? null,
        aspectChecks: input.aspectChecks ?? {},
        media: input.media ?? [],
        extractedClaimsCount: taggedClaims.length,
        observedAtUtc: input.observedAtUtc ?? nowIso,
        createdAtUtc: nowIso,
      };
      memoryStore.reviews.unshift(record);
      appendClaimsToMemory(input.placeId, taggedClaims);
      return record;
    }
  );
}

export async function saveVenueEvaluation(
  placeId: string,
  requirementHash: string,
  journey: JourneyContext,
  evaluation: VenueEvaluationResult
): Promise<void> {
  const nowIso = new Date().toISOString();
  await runWithDbOrMemory(
    async (pool) => {
      await pool.query(
        `INSERT INTO venue_evaluations (
           place_id, place_name, requirement_hash, journey_json,
           verdict_code, total_score, breakdown_json
         ) VALUES (
           $1, $2, $3, $4::jsonb, $5, $6, $7::jsonb
         )`,
        [
          placeId,
          evaluation.venue?.name ?? "",
          requirementHash,
          JSON.stringify(journey),
          evaluation.verdict,
          evaluation.breakdown.totalScore,
          JSON.stringify(evaluation.breakdown),
        ]
      );
    },
    () => {
      memoryStore.evaluations.unshift({
        id: randomUUID(),
        placeId,
        requirementHash,
        journey,
        evaluation,
        createdAtUtc: nowIso,
      });
      if (memoryStore.evaluations.length > 200) {
        memoryStore.evaluations.length = 200;
      }
    }
  );
}
