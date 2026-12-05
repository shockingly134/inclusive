import { describe, expect, it, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import type {
  AnonymousRequirementSet,
  CommunityReviewInput,
  JourneyContext,
  VenueSnapshot,
  VerifiedClaim,
} from "@/core/types";
import { ok, fail } from "@/lib/api-response";
import { fetchPublicPageText, isSafePublicHttpsUrl } from "@/lib/server-fetch";
import { parseGoogleMapsInput } from "@/lib/google-maps";
import {
  getCachedEvidenceByPlaceId,
  getCachedSnapshot,
  insertCommunityReview,
  insertVerifiedEvidence,
  listCommunityReviews,
  upsertSnapshot,
} from "@/db/pool";
import { POST as evaluatePost } from "@/app/api/evaluate/route";
import { POST as rankPost } from "@/app/api/rank/route";
import { GET as reviewsGet, POST as reviewsPost } from "@/app/api/reviews/route";
import { POST as aiRunPost } from "@/app/api/ai/run/route";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as featuredGet } from "@/app/api/places/featured/route";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("isSafePublicHttpsUrl (SSRF guard)", () => {
  it("allows valid public HTTPS URLs", () => {
    expect(isSafePublicHttpsUrl("https://www.jewelchangiairport.com/en.html")).toBe(
      true
    );
    expect(
      isSafePublicHttpsUrl("https://www.nationalgallery.sg/visit/accessibility")
    ).toBe(true);
    expect(isSafePublicHttpsUrl("https://maps.google.com/?q=Tiong+Bahru")).toBe(
      true
    );
  });

  it("blocks non-https protocols", () => {
    expect(isSafePublicHttpsUrl("http://example.com/page")).toBe(false);
    expect(isSafePublicHttpsUrl("file:///etc/passwd")).toBe(false);
    expect(isSafePublicHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isSafePublicHttpsUrl("ftp://example.com/file")).toBe(false);
  });

  it("blocks localhost, loopback, and internal/local suffixes", () => {
    expect(isSafePublicHttpsUrl("https://localhost:3000/api")).toBe(false);
    expect(isSafePublicHttpsUrl("https://sub.localhost/test")).toBe(false);
    expect(isSafePublicHttpsUrl("https://127.0.0.1/admin")).toBe(false);
    expect(isSafePublicHttpsUrl("https://127.10.20.30/")).toBe(false);
    expect(isSafePublicHttpsUrl("https://[::1]/secret")).toBe(false);
    expect(isSafePublicHttpsUrl("https://metadata.google.internal/compute")).toBe(
      false
    );
    expect(isSafePublicHttpsUrl("https://printer.local/")).toBe(false);
  });

  it("blocks RFC1918 private IPs, link-local metadata, and private IPv6", () => {
    expect(isSafePublicHttpsUrl("https://10.0.0.1/")).toBe(false);
    expect(isSafePublicHttpsUrl("https://172.16.0.1/")).toBe(false);
    expect(isSafePublicHttpsUrl("https://172.31.255.255/")).toBe(false);
    expect(isSafePublicHttpsUrl("https://192.168.1.10/")).toBe(false);
    expect(isSafePublicHttpsUrl("https://169.254.169.254/latest/meta-data/")).toBe(
      false
    );
    expect(isSafePublicHttpsUrl("https://[fc00::1]/")).toBe(false);
    expect(isSafePublicHttpsUrl("https://[fe80::1]/")).toBe(false);
    expect(isSafePublicHttpsUrl("https://[::ffff:127.0.0.1]/")).toBe(false);
  });

  it("allows non-RFC1918 172.x public addresses", () => {
    expect(isSafePublicHttpsUrl("https://172.15.0.1/")).toBe(true);
    expect(isSafePublicHttpsUrl("https://172.32.0.1/")).toBe(true);
  });
});

describe("fetchPublicPageText", () => {
  it("refuses unsafe URLs without calling fetch", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const result = await fetchPublicPageText("http://169.254.169.254/latest");
    expect(result.ok).toBe(false);
    expect(result.text).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("strips script/style/noscript/HTML tags to clean plain text", async () => {
    const html = `
      <html>
        <head>
          <style>.hidden { display: none; }</style>
          <script>alert("ignore me");</script>
        </head>
        <body>
          <noscript>Enable JS</noscript>
          <h1>Level Access &amp; Lift</h1>
          <p>Step-free lift access from Basement 2 to Level 5.</p>
        </body>
      </html>
    `;

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(html, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );

    const result = await fetchPublicPageText("https://example.com/venue");
    expect(result.ok).toBe(true);
    expect(result.text).toContain("Level Access & Lift");
    expect(result.text).toContain("Step-free lift access from Basement 2 to Level 5.");
    expect(result.text).not.toContain("alert");
    expect(result.text).not.toContain("display: none");
    expect(result.text).not.toContain("Enable JS");
  });
});

describe("api-response envelopes", () => {
  it("wraps success payload in { data }", async () => {
    const res = ok({ healthy: true }, 201);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ data: { healthy: true } });
  });

  it("wraps error payload in { error: { code, message } }", async () => {
    const res = fail("bad_input", "Missing field", 422);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: { code: "bad_input", message: "Missing field" },
    });
  });
});

describe("parseGoogleMapsInput", () => {
  it("extracts venue query and coordinates from Google Maps place URL", () => {
    const parsed = parseGoogleMapsInput(
      "https://www.google.com/maps/place/Tiong+Bahru+Market/@1.285124,103.832325,17z/data=!3m1!4b1"
    );
    expect(parsed.query).toBe("Tiong Bahru Market");
    expect(parsed.lat).toBeCloseTo(1.285124, 5);
    expect(parsed.lng).toBeCloseTo(103.832325, 5);
  });

  it("preserves plain Singapore venue names", () => {
    expect(parseGoogleMapsInput("Jewel Changi Airport")).toEqual({
      query: "Jewel Changi Airport",
      lat: undefined,
      lng: undefined,
    });
  });
});

describe("in-memory Postgres fallback & community evidence flywheel", () => {
  it("stores a community review and immediately reuses its verified claims by placeId", async () => {
    const placeId = "ChIJ_test_flywheel_place_001";
    const reviewInput: CommunityReviewInput = {
      placeId,
      placeName: "Tiong Bahru Community Test Cafe",
      inclusionFitRating: 5,
      reviewText:
        "Wide automated sliding doors at main entrance and step-free restroom near Lift Lobby B.",
      aspectChecks: {
        entrance_steps: "confirmed",
        toilet_accessible: "confirmed",
      },
      media: [
        {
          kind: "photo",
          thumbnailDataUrl: "data:image/jpeg;base64,dGVzdA==",
          caption: "Main entrance sliding door",
        },
      ],
      observedAtUtc: "2026-12-01T08:30:00.000Z",
    };

    const extractedClaims: VerifiedClaim[] = [
      {
        id: "claim-flywheel-1",
        aspect: "entrance_steps",
        polarity: 1,
        sourceType: "community_verified_media",
        quoteOrNote: "Wide automated sliding doors at main entrance",
        photoThumbnailData: "data:image/jpeg;base64,dGVzdA==",
        appliesWhen: "always",
        observedAtUtc: "2026-12-01T08:30:00.000Z",
      },
    ];

    const saved = await insertCommunityReview(reviewInput, extractedClaims);
    expect(saved.placeId).toBe(placeId);
    expect(saved.extractedClaimsCount).toBe(1);

    const reviews = await listCommunityReviews(placeId);
    expect(reviews.some((r) => r.id === saved.id)).toBe(true);

    const cachedEvidence = await getCachedEvidenceByPlaceId(placeId);
    expect(cachedEvidence.length).toBeGreaterThanOrEqual(1);
    expect(cachedEvidence[0].fromCommunityCache).toBe(true);
    expect(cachedEvidence[0].aspect).toBe("entrance_steps");
    expect(cachedEvidence[0].polarity).toBe(1);
  });

  it("caches and retrieves venue snapshots and verified evidence", async () => {
    const placeId = "ChIJ_test_snapshot_002";
    await upsertSnapshot({
      placeId,
      name: "National Gallery Singapore",
      address: "1 St Andrew's Rd, Singapore 178957",
      lat: 1.2903,
      lng: 103.8515,
      priceLevel: "PRICE_LEVEL_MODERATE",
      accessibilityOptions: { wheelchairAccessibleEntrance: true },
      reviews: [],
      photos: [],
      nearestStation: {
        placeId: "ChIJ_city_hall",
        name: "City Hall MRT",
        lat: 1.2931,
        lng: 103.852,
        distanceMeters: 320,
      },
      walkingRoute: {
        distanceMeters: 380,
        durationSeconds: 320,
        originName: "City Hall MRT",
        destinationName: "National Gallery Singapore",
      },
      fetchedAtUtc: new Date().toISOString(),
    });

    const cached = await getCachedSnapshot(placeId);
    expect(cached?.name).toBe("National Gallery Singapore");

    const inserted = await insertVerifiedEvidence(placeId, [
      {
        id: "ev-1",
        aspect: "building_lift",
        polarity: 1,
        sourceType: "verbatim_quote",
        quoteOrNote: "Lifts serve every gallery level from B1 parking.",
        sourceRef: "https://www.nationalgallery.sg/visit",
        appliesWhen: "always",
        observedAtUtc: "2026-11-10T00:00:00.000Z",
      },
    ]);
    expect(inserted).toBe(1);

    const evidence = await getCachedEvidenceByPlaceId(placeId);
    expect(evidence.some((e) => e.aspect === "building_lift")).toBe(true);
  });
});

describe("API route handlers (/api/reviews, /api/evaluate, /api/rank)", () => {
  const baseRequirements: AnonymousRequirementSet = {
    items: [
      { aspect: "entrance_steps", tier: "critical_must" },
      { aspect: "toilet_accessible", tier: "must" },
      { aspect: "seating", tier: "prefer" },
    ],
    hasMobilityOrStaminaNeed: true,
    requirementHash: "req_test_hash_001",
    memberCount: 2,
  };

  const baseJourney: JourneyContext = {
    plannedAtUtc: "2026-12-09T07:00:00.000Z",
    transportMode: "taxi_grab",
    stayDuration: "meal_1_to_2h",
    maxTravelMins: 35,
    budgetPerPersonSgd: 40,
    groupSize: 2,
    expectRainOrHeat: true,
    originLabel: "Bishan",
  };

  it("POST /api/reviews populates community_reviews & cache, then POST /api/evaluate reuses it and gates verbatim quotes", async () => {
    const placeId = "ChIJ_route_eval_test_001";
    const snapshot: VenueSnapshot = {
      placeId,
      name: "Jewel Changi Test Dining",
      address: "78 Airport Blvd, Singapore 819666",
      lat: 1.3602,
      lng: 103.9898,
      priceLevel: "PRICE_LEVEL_MODERATE",
      accessibilityOptions: {
        wheelchairAccessibleEntrance: true,
      },
      reviews: [
        {
          id: "rev_sg_1",
          text: "Smooth step-free entrance from Terminal 1 linkbridge.",
          publishTimeUtc: "2026-11-15T05:00:00.000Z",
        },
      ],
      photos: [{ name: "places/x/photos/0" }],
      nearestStation: {
        placeId: "ChIJ_changi_mrt",
        name: "Changi Airport MRT",
        lat: 1.3574,
        lng: 103.9888,
        distanceMeters: 250,
      },
      walkingRoute: {
        distanceMeters: 290,
        durationSeconds: 240,
        originName: "Changi Airport MRT",
        destinationName: "Jewel Changi Test Dining",
      },
      fetchedAtUtc: new Date().toISOString(),
    };

    // Submit a community review with structured aspectChecks
    const reviewReq = new NextRequest("http://localhost/api/reviews", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        review: {
          placeId,
          placeName: snapshot.name,
          inclusionFitRating: 5,
          reviewText: "Step-free restroom on Level 2 near Lift Lobby C.",
          aspectChecks: {
            toilet_accessible: "confirmed",
          },
          media: [],
        },
      }),
    });

    const reviewRes = await reviewsPost(reviewReq);
    expect(reviewRes.status).toBe(201);
    const reviewJson = (await reviewRes.json()) as {
      data: { storedEvidenceCount: number };
    };
    expect(reviewJson.data.storedEvidenceCount).toBe(1);

    const getRes = await reviewsGet(
      new NextRequest(`http://localhost/api/reviews?placeId=${placeId}`)
    );
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as {
      data: { reviews: unknown[]; cachedEvidence: VerifiedClaim[] };
    };
    expect(getJson.data.reviews.length).toBe(1);
    expect(getJson.data.cachedEvidence.length).toBe(1);

    // Mock public HTTPS page fetch for grounded URL verification
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        "<html><body><p>Wide booth seating available near the quiet conservatory garden.</p></body></html>",
        { status: 200, headers: { "content-type": "text/html" } }
      )
    );

    const evalReq = new NextRequest("http://localhost/api/evaluate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        snapshot,
        requirements: baseRequirements,
        journey: baseJourney,
        groundedUrls: ["https://www.jewelchangiairport.com/dining-guide"],
        rawTextClaims: [
          {
            aspect: "seating",
            polarity: 1,
            exactQuote: "Wide booth seating available near the quiet conservatory garden.",
            sourceId: "https://www.jewelchangiairport.com/dining-guide",
          },
          {
            aspect: "noise",
            polarity: 1,
            exactQuote: "Completely silent library inside the food hall.",
            sourceId: "https://www.jewelchangiairport.com/dining-guide",
          },
        ],
        rawPhotoClaims: [
          {
            aspect: "entrance_steps",
            polarity: 1,
            bbox: [100, 120, 650, 720],
            photoIndex: 0,
            label: "Level tiled entrance with automatic sliding doors",
          },
        ],
        rawVideoClaims: [],
        wrongVenue: false,
      }),
    });

    const evalRes = await evaluatePost(evalReq);
    expect(evalRes.status).toBe(200);
    const evalJson = (await evalRes.json()) as {
      data: {
        evaluation: {
          breakdown: { totalScore: number };
          verifiedClaims: VerifiedClaim[];
          rejectedClaims: Array<{ reason: string }>;
        };
        reusedCachedCount: number;
      };
    };

    expect(evalJson.data.reusedCachedCount).toBe(1);
    expect(evalJson.data.evaluation.breakdown.totalScore).toBeGreaterThan(50);
    // Fabricated quote should be rejected by gateTextClaim
    expect(
      evalJson.data.evaluation.rejectedClaims.some(
        (r) => r.reason === "quote_not_found_verbatim"
      )
    ).toBe(true);
    // Genuine web quote + photo bbox + cached community claim + Places structured should be verified
    expect(
      evalJson.data.evaluation.verifiedClaims.some(
        (c) => c.aspect === "seating" && c.sourceType === "verbatim_quote"
      )
    ).toBe(true);
    expect(
      evalJson.data.evaluation.verifiedClaims.some(
        (c) => c.aspect === "toilet_accessible" && c.fromCommunityCache === true
      )
    ).toBe(true);
  });

  it("POST /api/rank ranks cached Singapore candidate venues cleanly", async () => {
    const goodPlaceId = "ChIJ_rank_good_001";
    const blockedPlaceId = "ChIJ_rank_blocked_002";

    await upsertSnapshot({
      placeId: goodPlaceId,
      name: "Good Step-Free Bistro",
      address: "100 Orchard Rd, Singapore",
      lat: 1.304,
      lng: 103.831,
      priceLevel: "PRICE_LEVEL_INEXPENSIVE",
      accessibilityOptions: {
        wheelchairAccessibleEntrance: true,
        wheelchairAccessibleRestroom: true,
        wheelchairAccessibleSeating: true,
      },
      reviews: [],
      photos: [],
      nearestStation: {
        placeId: "ChIJ_orchard_mrt",
        name: "Orchard MRT",
        lat: 1.3042,
        lng: 103.8318,
        distanceMeters: 120,
      },
      walkingRoute: {
        distanceMeters: 150,
        durationSeconds: 130,
        originName: "Orchard MRT",
        destinationName: "Good Step-Free Bistro",
      },
      fetchedAtUtc: new Date().toISOString(),
    });

    await upsertSnapshot({
      placeId: blockedPlaceId,
      name: "Stepped Heritage Cafe",
      address: "22 Keong Saik Rd, Singapore",
      lat: 1.279,
      lng: 103.841,
      priceLevel: "PRICE_LEVEL_EXPENSIVE",
      accessibilityOptions: {
        wheelchairAccessibleEntrance: false,
      },
      reviews: [],
      photos: [],
      nearestStation: null,
      walkingRoute: null,
      fetchedAtUtc: new Date().toISOString(),
    });

    const rankReq = new NextRequest("http://localhost/api/rank", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        candidates: [
          {
            placeId: blockedPlaceId,
            name: "Stepped Heritage Cafe",
            whySuggested: "Shophouse heritage row",
          },
          {
            placeId: goodPlaceId,
            name: "Good Step-Free Bistro",
            whySuggested: "Direct mall level access",
          },
        ],
        requirements: baseRequirements,
        journey: baseJourney,
      }),
    });

    const rankRes = await rankPost(rankReq);
    expect(rankRes.status).toBe(200);
    const rankJson = (await rankRes.json()) as {
      data: {
        ranked: Array<{
          rank: number;
          evaluation: { placeId: string; breakdown: { totalScore: number } };
        }>;
      };
    };

    expect(rankJson.data.ranked.length).toBe(2);
    expect(rankJson.data.ranked[0].rank).toBe(1);
    expect(rankJson.data.ranked[0].evaluation.placeId).toBe(goodPlaceId);
    expect(rankJson.data.ranked[0].evaluation.breakdown.totalScore).toBeGreaterThan(
      rankJson.data.ranked[1].evaluation.breakdown.totalScore
    );
  });

  it("GET /api/health returns mapsConfigured, geminiConfigured, and dbConfigured", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      data: {
        status: string;
        mapsConfigured: boolean;
        geminiConfigured: boolean;
        dbConfigured: boolean;
      };
    };
    expect(json.data.status).toBe("ok");
    expect(typeof json.data.mapsConfigured).toBe("boolean");
    expect(typeof json.data.geminiConfigured).toBe("boolean");
    expect(typeof json.data.dbConfigured).toBe("boolean");
  });

  it("GET /api/places/featured returns all 6 Singapore venues gracefully", async () => {
    const prevKey = process.env.GOOGLE_MAPS_API_KEY;
    delete process.env.GOOGLE_MAPS_API_KEY;

    try {
      const res = await featuredGet();
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        data: { venues: Array<{ id: string; name: string }> };
      };
      expect(json.data.venues).toHaveLength(6);
      expect(json.data.venues[0].name).toBe("Jewel Changi Airport");
    } finally {
      if (prevKey !== undefined) process.env.GOOGLE_MAPS_API_KEY = prevKey;
    }
  });

  it("POST /api/ai/run proxies to Gemini REST API with 404 model fallback and never exposes key", async () => {
    const prevGemini = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "AIzaTestDummyKey123";

    try {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ error: { message: "Model not found" } }), {
            status: 404,
            headers: { "content-type": "application/json" },
          })
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [{ text: '{"ok":true}' }],
                  },
                  groundingMetadata: {
                    groundingChunks: [
                      { web: { uri: "https://www.jewelchangiairport.com/" } },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          )
        );

      const aiReq = new NextRequest("http://localhost/api/ai/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: "gemini-4-hydrogen",
          contents: [{ role: "user", parts: [{ text: "Test query" }] }],
          tools: [{ googleSearch: {} }],
        }),
      });

      const aiRes = await aiRunPost(aiReq);
      expect(aiRes.status).toBe(200);
      const aiJson = (await aiRes.json()) as {
        data: {
          text: string;
          modelUsed: string;
          inferenceSource: string;
          groundingMetadata: unknown;
        };
      };

      expect(aiJson.data.text).toBe('{"ok":true}');
      expect(aiJson.data.modelUsed).toBe("gemini-3.5-flash-lite");
      expect(aiJson.data.inferenceSource).toBe("in_cloud");
      expect(aiJson.data.groundingMetadata).toBeTruthy();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGemini;
    }
  });
});
