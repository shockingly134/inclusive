import { describe, expect, it } from "vitest";
import type {
  RawPhotoClaim,
  RawTextClaim,
  RawVideoClaim,
  VenueSnapshot,
} from "../types";
import {
  extractPlacesStructuredClaims,
  gatePhotoClaim,
  gateTextClaim,
  gateVideoClaims,
  normalizeForQuoteMatch,
} from "../evidence-gate";
import { assertCleanUiCopy } from "../copy-guard";

describe("evidence-gate", () => {
  describe("normalizeForQuoteMatch", () => {
    it("lowercases, collapses whitespace, and normalizes smart quotes and dashes", () => {
      const input = "  “There’s   a\tstep–free\nentrance—no   stairs!”  ";
      expect(normalizeForQuoteMatch(input)).toBe(
        `"there's a step-free entrance-no stairs!"`
      );
    });
  });

  describe("gateTextClaim", () => {
    const allowedUrls = new Set(["https://example.sg/venue-review"]);

    it("accepts a web claim whose URL is allowed and verbatim quote (>=12 chars) matches fetched text", () => {
      const claim: RawTextClaim = {
        aspect: "entrance_steps",
        polarity: -1,
        exactQuote: "Two steep steps at the front door with no ramp",
        sourceId: "https://example.sg/venue-review",
        appliesWhen: "always",
        observedAtUtc: "2026-08-01T00:00:00.000Z",
      };
      const pageText =
        "Great kopi, however there are two steep steps at the front door with no ramp visible.";

      const res = gateTextClaim(claim, pageText, allowedUrls);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.claim.aspect).toBe("entrance_steps");
        expect(res.claim.polarity).toBe(-1);
        expect(res.claim.sourceType).toBe("verbatim_quote");
        expect(res.claim.sourceRef).toBe("https://example.sg/venue-review");
      }
    });

    it("rejects web claims with ungrounded URLs not in allowedUrls", () => {
      const claim: RawTextClaim = {
        aspect: "noise",
        polarity: -1,
        exactQuote: "Music is extremely loud on Friday evenings",
        sourceId: "https://hallucinated.example/fake",
      };
      const res = gateTextClaim(
        claim,
        "Music is extremely loud on Friday evenings",
        allowedUrls
      );
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.rejected.reason).toBe("ungrounded_url");
      }
    });

    it("rejects quotes shorter than 12 normalized characters", () => {
      const claim: RawTextClaim = {
        aspect: "noise",
        polarity: -1,
        exactQuote: "Very loud!",
        sourceId: "https://example.sg/venue-review",
      };
      const res = gateTextClaim(claim, "Very loud! Crowded too.", allowedUrls);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.rejected.reason).toBe("quote_too_short");
      }
    });

    it("rejects paraphrased quotes not present verbatim in fetched source text", () => {
      const claim: RawTextClaim = {
        aspect: "aisle_space",
        polarity: 1,
        exactQuote: "Aisles are super wide for wheelchairs",
        sourceId: "https://example.sg/venue-review",
      };
      const res = gateTextClaim(
        claim,
        "Plenty of seating near the window and pleasant staff.",
        allowedUrls
      );
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.rejected.reason).toBe("quote_not_found_verbatim");
      }
    });

    it("accepts places_review claims when verbatim quote matches review text without needing web URL allowlist", () => {
      const claim: RawTextClaim = {
        aspect: "queue",
        polarity: -1,
        exactQuote: "Waited 40 minutes standing outside on Sunday lunch",
        sourceId: "places_review:rev-12",
        sourceType: "verbatim_quote",
      };
      const reviewText =
        "Food was tasty. Waited 40 minutes standing outside on Sunday lunch though.";
      const res = gateTextClaim(claim, reviewText, new Set());
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.claim.sourceRef).toBe("places_review:rev-12");
      }
    });
  });

  describe("gatePhotoClaim", () => {
    it("accepts valid photoIndex and bounding box with area >= 2000", () => {
      const claim: RawPhotoClaim = {
        aspect: "ramp",
        polarity: 1,
        bbox: [400, 100, 650, 500], // height 250 * width 400 = 100,000 >= 2000
        photoIndex: 1,
        photoRef: "/api/places/photo?name=places/abc/photos/1",
        label: "Gentle tiled ramp beside main entrance glass door",
      };
      const res = gatePhotoClaim(claim, 3);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.claim.sourceType).toBe("photo_bbox");
        expect(res.claim.bbox).toEqual([400, 100, 650, 500]);
        expect(res.claim.photoIndex).toBe(1);
      }
    });

    it("rejects out-of-range photoIndex, inverted coordinates, or tiny bbox area (<2000)", () => {
      const badIndex: RawPhotoClaim = {
        aspect: "entrance_steps",
        polarity: -1,
        bbox: [100, 100, 300, 300],
        photoIndex: 3,
        label: "Steps at doorway",
      };
      expect(gatePhotoClaim(badIndex, 3).ok).toBe(false);

      const inverted: RawPhotoClaim = {
        aspect: "entrance_steps",
        polarity: -1,
        bbox: [500, 100, 200, 300],
        photoIndex: 0,
        label: "Steps at doorway",
      };
      expect(gatePhotoClaim(inverted, 3).ok).toBe(false);

      const tinyArea: RawPhotoClaim = {
        aspect: "entrance_steps",
        polarity: -1,
        bbox: [100, 100, 120, 150], // 20 * 50 = 1000 < 2000
        photoIndex: 0,
        label: "Tiny speck",
      };
      const tinyRes = gatePhotoClaim(tinyArea, 3);
      expect(tinyRes.ok).toBe(false);
      if (!tinyRes.ok) {
        expect(tinyRes.rejected.reason).toBe("bbox_area_too_small");
      }
    });
  });

  describe("gateVideoClaims", () => {
    const validVideoClaim: RawVideoClaim = {
      aspect: "noise",
      polarity: -1,
      timestamp: "01:24",
      modality: "audio",
      observation: "Loud bass music drowns out table conversation",
    };

    it("rejects ALL claims with reason 'wrong_venue' when wrongVenue is true", () => {
      const result = gateVideoClaims(
        [validVideoClaim],
        true,
        "https://youtube.com/watch?v=abc"
      );
      expect(result.verified).toHaveLength(0);
      expect(result.rejected).toHaveLength(1);
      expect(result.rejected[0].reason).toBe("wrong_venue");
    });

    it("validates timestamp format and modality when wrongVenue is false", () => {
      const badTimestamp: RawVideoClaim = {
        ...validVideoClaim,
        timestamp: "1m24s",
      };
      const badModality = {
        ...validVideoClaim,
        modality: "text",
      } as unknown as RawVideoClaim;

      const result = gateVideoClaims(
        [validVideoClaim, badTimestamp, badModality],
        false,
        "https://youtube.com/watch?v=abc"
      );
      expect(result.verified).toHaveLength(1);
      expect(result.verified[0].videoTimestamp).toBe("01:24");
      expect(result.verified[0].videoModality).toBe("audio");
      expect(result.verified[0].sourceType).toBe("video_audiovisual");
      expect(result.rejected).toHaveLength(2);
    });
  });

  describe("extractPlacesStructuredClaims", () => {
    it("maps Google Places accessibilityOptions booleans into clean places_structured claims", () => {
      const snapshot: VenueSnapshot = {
        placeId: "ChIJ-test",
        name: "National Gallery Singapore",
        address: "1 St Andrew's Rd, Singapore",
        lat: 1.2903,
        lng: 103.8515,
        priceLevel: "PRICE_LEVEL_MODERATE",
        accessibilityOptions: {
          wheelchairAccessibleEntrance: true,
          wheelchairAccessibleRestroom: true,
          wheelchairAccessibleSeating: false,
          wheelchairAccessibleParking: true,
        },
        reviews: [],
        photos: [],
        nearestStation: null,
        walkingRoute: null,
        fetchedAtUtc: "2026-12-05T04:00:00.000Z",
      };

      const claims = extractPlacesStructuredClaims(snapshot);
      const byAspect = new Map(claims.map((c) => [c.aspect, c]));

      expect(byAspect.get("entrance_steps")?.polarity).toBe(1);
      expect(byAspect.get("ramp")?.polarity).toBe(1);
      expect(byAspect.get("toilet_accessible")?.polarity).toBe(1);
      expect(byAspect.get("seating")?.polarity).toBe(-1);
      expect(byAspect.get("aisle_space")?.polarity).toBe(-1);
      expect(byAspect.get("parking_dropoff")?.polarity).toBe(1);

      for (const c of claims) {
        expect(c.sourceType).toBe("places_structured");
        assertCleanUiCopy(c.quoteOrNote);
      }
    });
  });
});
