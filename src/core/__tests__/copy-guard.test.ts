import { describe, expect, it } from "vitest";
import { ASPECT_KEYS } from "../types";
import {
  BANNED_UI_REGEX,
  assertCleanUiCopy,
  findBannedUiWords,
  formatSingaporeTime,
  sanitizeUiCopy,
} from "../copy-guard";
import {
  ASPECT_META,
  DISABILITY_PRESETS,
  SINGAPORE_DEMO_VENUES,
} from "../presets";
import { VERDICT_COPY, evaluateVenue } from "../scoring";
import { generatePracticalFixes } from "../fixes";
import type { JourneyContext, VenueSnapshot } from "../types";

describe("copy-guard", () => {
  it("detects banned UI words case-insensitively on word boundaries", () => {
    expect(BANNED_UI_REGEX.test("accessible")).toBe(true);
    expect(
      findBannedUiWords("This Accessible toilet is Safe and suitable for visits.")
    ).toEqual(["Accessible", "Safe", "suitable"]);
  });

  it("ignores clean evidence-based copy and partial substrings", () => {
    const clean =
      "Step-free entry observed with grab bars; evidence aligns with your needs.";
    expect(findBannedUiWords(clean)).toEqual([]);
    expect(() => assertCleanUiCopy(clean)).not.toThrow();
  });

  it("throws when assertCleanUiCopy receives banned copy", () => {
    expect(() =>
      assertCleanUiCopy("This venue is safe and accessible.")
    ).toThrow(/banned UI word/i);
  });

  it("sanitizes banned words into clean dignity-first alternatives", () => {
    const raw =
      "Accessible entrance is safe and suitable for wheelchair users; an accessible toilet is upstairs.";
    const cleaned = sanitizeUiCopy(raw);
    expect(findBannedUiWords(cleaned)).toEqual([]);
    expect(cleaned).not.toMatch(/\b(accessible|safe|suitable)\b/i);
    expect(cleaned.toLowerCase()).toContain("step-free");
  });

  it("formats UTC ISO timestamps into Asia/Singapore (UTC+8) display time", () => {
    // 2026-06-15T10:30:00Z -> 15 Jun 2026, 6:30 pm SGT
    const formatted = formatSingaporeTime("2026-06-15T10:30:00.000Z");
    expect(formatted).toContain("15");
    expect(formatted).toContain("Jun");
    expect(formatted).toContain("2026");
    expect(formatted).toMatch(/6:30|18:30/);
    expect(formatted).toContain("SGT");
  });

  it("handles invalid date strings gracefully without throwing", () => {
    expect(formatSingaporeTime("not-a-date")).toBe("Date unknown");
  });
});

describe("presets & banned-word audit", () => {
  it("defines complete metadata for all 23 aspect keys with zero banned words", () => {
    expect(Object.keys(ASPECT_META).sort()).toEqual([...ASPECT_KEYS].sort());
    for (const key of ASPECT_KEYS) {
      const meta = ASPECT_META[key];
      expect(meta.label.length).toBeGreaterThan(2);
      expect(meta.category.length).toBeGreaterThan(2);
      expect(meta.positiveHint.length).toBeGreaterThan(4);
      expect(meta.negativeHint.length).toBeGreaterThan(4);
      expect(meta.questionTemplate.length).toBeGreaterThan(8);
      assertCleanUiCopy(meta.label);
      assertCleanUiCopy(meta.category);
      assertCleanUiCopy(meta.positiveHint);
      assertCleanUiCopy(meta.negativeHint);
      assertCleanUiCopy(meta.questionTemplate);
    }
  });

  it("defines exactly 4 Singapore disability presets with expected requirements and zero banned words", () => {
    expect(DISABILITY_PRESETS).toHaveLength(4);
    expect(DISABILITY_PRESETS.map((p) => p.id)).toEqual([
      "wheelchair_power",
      "older_adult_fatigue",
      "sensory_neurodivergent",
      "hearing_low_vision",
    ]);

    const wheelchair = DISABILITY_PRESETS.find(
      (p) => p.id === "wheelchair_power"
    )!;
    expect(wheelchair.requirements).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          aspect: "entrance_steps",
          tier: "critical_must",
        }),
        expect.objectContaining({
          aspect: "toilet_accessible",
          tier: "critical_must",
        }),
        expect.objectContaining({
          aspect: "parking_dropoff",
          tier: "prefer",
        }),
      ])
    );

    for (const preset of DISABILITY_PRESETS) {
      assertCleanUiCopy(preset.label);
      assertCleanUiCopy(preset.description);
      for (const req of preset.requirements) {
        expect(req.aspect).not.toBe("food_halal");
        expect(req.aspect).not.toBe("food_vegetarian");
        if (req.reason) assertCleanUiCopy(req.reason);
      }
    }
  });

  it("defines 4 Singapore demo starter venues with clean copy", () => {
    expect(SINGAPORE_DEMO_VENUES).toHaveLength(4);
    expect(SINGAPORE_DEMO_VENUES.map((v) => v.name)).toEqual([
      "Jewel Changi Airport",
      "Tiong Bahru Market",
      "National Gallery Singapore",
      "Lau Pa Sat",
    ]);
    for (const venue of SINGAPORE_DEMO_VENUES) {
      expect(venue.query.length).toBeGreaterThan(4);
      expect(venue.area.length).toBeGreaterThan(2);
      assertCleanUiCopy(venue.name);
      assertCleanUiCopy(venue.query);
      assertCleanUiCopy(venue.area);
      assertCleanUiCopy(venue.tagline);
    }
  });

  it("scans all VERDICT_COPY and generated PracticalFix strings for zero banned words", () => {
    for (const entry of Object.values(VERDICT_COPY)) {
      assertCleanUiCopy(entry.label);
      assertCleanUiCopy(entry.summary);
    }

    const snapshot: VenueSnapshot = {
      placeId: "ChIJ-audit",
      name: "Audit Venue",
      address: "1 Orchard Rd, Singapore",
      lat: 1.3,
      lng: 103.83,
      priceLevel: "PRICE_LEVEL_EXPENSIVE",
      accessibilityOptions: {},
      reviews: [],
      photos: [],
      nearestStation: {
        placeId: "ChIJ-mrt",
        name: "Orchard MRT",
        lat: 1.304,
        lng: 103.831,
        distanceMeters: 700,
      },
      walkingRoute: {
        distanceMeters: 700,
        durationSeconds: 600,
        originName: "Orchard MRT",
        destinationName: "Audit Venue",
      },
      fetchedAtUtc: "2026-12-05T04:00:00.000Z",
    };
    const journey: JourneyContext = {
      plannedAtUtc: "2026-12-05T11:00:00.000Z",
      transportMode: "mrt_bus",
      stayDuration: "extended_3h_plus",
      maxTravelMins: 30,
      budgetPerPersonSgd: 25,
      groupSize: 2,
      expectRainOrHeat: true,
      originLabel: "Bugis",
    };
    const requirements = {
      items: [
        { aspect: "entrance_steps" as const, tier: "critical_must" as const },
        { aspect: "noise" as const, tier: "must" as const },
        { aspect: "quiet_corner" as const, tier: "must" as const },
      ],
      hasMobilityOrStaminaNeed: true,
      requirementHash: "audit-hash",
      memberCount: 2,
    };
    const claims = [
      {
        id: "a1",
        aspect: "entrance_steps" as const,
        polarity: -1 as const,
        sourceType: "photo_bbox" as const,
        quoteOrNote: "Steps at main entrance",
        appliesWhen: "always",
        observedAtUtc: "2026-12-05T04:00:00.000Z",
      },
      {
        id: "a2",
        aspect: "ramp" as const,
        polarity: 1 as const,
        sourceType: "photo_bbox" as const,
        quoteOrNote: "Side ramp clearly marked",
        appliesWhen: "always",
        observedAtUtc: "2026-12-05T04:00:00.000Z",
      },
      {
        id: "a3",
        aspect: "noise" as const,
        polarity: -1 as const,
        sourceType: "verbatim_quote" as const,
        quoteOrNote: "Very loud on weekend evenings",
        appliesWhen: "weekend evening",
        observedAtUtc: "2026-12-05T04:00:00.000Z",
      },
      {
        id: "a4",
        aspect: "parking_dropoff" as const,
        polarity: 1 as const,
        sourceType: "places_structured" as const,
        quoteOrNote: "Step-free kerbside drop-off available",
        appliesWhen: "always",
        observedAtUtc: "2026-12-05T04:00:00.000Z",
      },
    ];

    const baseEvaluation = evaluateVenue({
      snapshot,
      requirements,
      journey,
      verifiedClaims: claims,
      rejectedClaims: [],
    });
    const fixes = generatePracticalFixes({
      snapshot,
      requirements,
      journey,
      verifiedClaims: claims,
      rejectedClaims: [],
      baseEvaluation,
    });

    expect(fixes.length).toBeGreaterThan(0);
    for (const line of baseEvaluation.breakdown.explanationLines) {
      assertCleanUiCopy(line);
    }
    for (const fix of fixes) {
      assertCleanUiCopy(fix.title);
      assertCleanUiCopy(fix.description);
    }
  });
});
