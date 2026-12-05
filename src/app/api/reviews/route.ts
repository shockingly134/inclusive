import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import {
  ASPECT_KEYS,
  type AspectCheckValue,
  type AspectKey,
  type ClaimSourceType,
  type CommunityReviewInput,
  type VerifiedClaim,
} from "@/core/types";
import { fail, ok } from "@/lib/api-response";
import {
  getCachedEvidenceByPlaceId,
  insertCommunityReview,
  listCommunityReviews,
} from "@/db/pool";

const AspectKeyEnum = z.enum(ASPECT_KEYS);
const AspectCheckEnum = z.enum(["confirmed", "barrier_found", "not_checked"]);

const MediaAttachmentSchema = z.object({
  kind: z.enum(["photo", "video_keyframe"]),
  thumbnailDataUrl: z.string().min(1).max(400_000),
  videoTimestamp: z.string().max(20).optional(),
  caption: z.string().max(300).optional(),
});

const VerifiedClaimSchema = z.object({
  id: z.string().optional(),
  aspect: AspectKeyEnum,
  polarity: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
  sourceType: z.enum([
    "places_structured",
    "community_verified_media",
    "video_audiovisual",
    "photo_bbox",
    "verbatim_quote",
    "community_text",
  ]),
  quoteOrNote: z.string().trim().min(1).max(1000),
  sourceRef: z.string().max(500).optional(),
  bbox: z
    .tuple([z.number(), z.number(), z.number(), z.number()])
    .optional(),
  photoIndex: z.number().int().min(0).optional(),
  photoThumbnailData: z.string().max(400_000).optional(),
  videoTimestamp: z.string().max(20).optional(),
  videoModality: z.enum(["visual", "audio", "audiovisual"]).optional(),
  appliesWhen: z.string().max(120).optional(),
  observedAtUtc: z.string().nullable().optional(),
});

const CommunityReviewInputSchema = z.object({
  placeId: z.string().trim().min(1).max(300),
  placeName: z.string().trim().min(1).max(300),
  inclusionFitRating: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  reviewText: z.string().max(4000).default(""),
  voiceTranscript: z.string().max(4000).optional(),
  aspectChecks: z.record(AspectKeyEnum, AspectCheckEnum).default({}),
  media: z.array(MediaAttachmentSchema).max(10).default([]),
  extractedClaims: z.array(VerifiedClaimSchema).optional(),
  observedAtUtc: z.string().nullable().optional(),
});

const PostReviewBodySchema = z.object({
  review: CommunityReviewInputSchema,
  extractedClaims: z.array(VerifiedClaimSchema).optional(),
});

function aspectChecksToClaims(
  review: CommunityReviewInput,
  observedAtUtc: string
): VerifiedClaim[] {
  const hasMedia = review.media.length > 0;
  const firstMediaThumb = review.media[0]?.thumbnailDataUrl;
  const sourceType: ClaimSourceType = hasMedia
    ? "community_verified_media"
    : "community_text";

  const contextSnippet = (
    review.reviewText.trim() ||
    review.voiceTranscript?.trim() ||
    ""
  ).slice(0, 200);

  const claims: VerifiedClaim[] = [];
  for (const [aspectKey, checkValue] of Object.entries(review.aspectChecks) as Array<
    [AspectKey, AspectCheckValue]
  >) {
    if (checkValue !== "confirmed" && checkValue !== "barrier_found") {
      continue;
    }

    const polarity = checkValue === "confirmed" ? 1 : -1;
    const statusText =
      checkValue === "confirmed"
        ? `Community check confirmed ${aspectKey.replace(/_/g, " ")}`
        : `Community check flagged barrier on ${aspectKey.replace(/_/g, " ")}`;

    claims.push({
      id: randomUUID(),
      aspect: aspectKey,
      polarity,
      sourceType,
      quoteOrNote: contextSnippet
        ? `${statusText}: "${contextSnippet}"`
        : statusText,
      photoThumbnailData: firstMediaThumb,
      appliesWhen: "always",
      observedAtUtc,
    });
  }

  return claims;
}

export async function GET(req: NextRequest) {
  const placeId = req.nextUrl.searchParams.get("placeId")?.trim() || undefined;

  try {
    const [reviews, cachedEvidence] = await Promise.all([
      listCommunityReviews(placeId),
      placeId ? getCachedEvidenceByPlaceId(placeId) : Promise.resolve([]),
    ]);

    return ok({
      reviews,
      cachedEvidence,
    });
  } catch (err) {
    return fail(
      "reviews_fetch_failed",
      err instanceof Error ? err.message : "Failed to load community reviews.",
      500
    );
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("invalid_json", "Request body must be valid JSON.", 400);
  }

  const parsed = PostReviewBodySchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      "validation_error",
      parsed.error.issues.map((i) => i.message).join("; "),
      400
    );
  }

  const reviewInput: CommunityReviewInput = {
    placeId: parsed.data.review.placeId,
    placeName: parsed.data.review.placeName,
    inclusionFitRating: parsed.data.review.inclusionFitRating,
    reviewText: parsed.data.review.reviewText,
    voiceTranscript: parsed.data.review.voiceTranscript,
    aspectChecks: parsed.data.review.aspectChecks,
    media: parsed.data.review.media,
    observedAtUtc: parsed.data.review.observedAtUtc,
  };

  const observedAtUtc = reviewInput.observedAtUtc ?? new Date().toISOString();
  const checkClaims = aspectChecksToClaims(reviewInput, observedAtUtc);

  const rawProvidedClaims = [
    ...(parsed.data.extractedClaims ?? []),
    ...(parsed.data.review.extractedClaims ?? []),
  ];

  const normalizedProvidedClaims: VerifiedClaim[] = rawProvidedClaims.map(
    (c) => ({
      id: c.id || randomUUID(),
      aspect: c.aspect,
      polarity: c.polarity,
      sourceType: c.sourceType,
      quoteOrNote: c.quoteOrNote,
      sourceRef: c.sourceRef,
      bbox: c.bbox,
      photoIndex: c.photoIndex,
      photoThumbnailData:
        c.photoThumbnailData ?? reviewInput.media[0]?.thumbnailDataUrl,
      videoTimestamp: c.videoTimestamp,
      videoModality: c.videoModality,
      appliesWhen: c.appliesWhen || "always",
      observedAtUtc: c.observedAtUtc ?? observedAtUtc,
    })
  );

  // Deduplicate combined claims, preferring richer AI-extracted claims first
  const seen = new Set<string>();
  const combinedClaims: VerifiedClaim[] = [];
  for (const claim of [...normalizedProvidedClaims, ...checkClaims]) {
    const key = `${claim.aspect}|${claim.polarity}|${claim.quoteOrNote}`;
    if (!seen.has(key)) {
      seen.add(key);
      combinedClaims.push(claim);
    }
  }

  try {
    const saved = await insertCommunityReview(reviewInput, combinedClaims);
    return ok(
      {
        review: saved,
        storedEvidenceCount: combinedClaims.length,
      },
      201
    );
  } catch (err) {
    return fail(
      "review_save_failed",
      err instanceof Error ? err.message : "Failed to save community review.",
      500
    );
  }
}
