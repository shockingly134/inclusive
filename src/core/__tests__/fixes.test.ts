import { describe, expect, it } from "vitest";
import type {
  AnonymousRequirementSet,
  JourneyContext,
  VenueSnapshot,
  VerifiedClaim,
} from "../types";
import { evaluateVenue } from "../scoring";
import { generatePracticalFixes } from "../fixes";
import { assertCleanUiCopy } from "../copy-guard";

const NOW_UTC = "2026-12-05T04:00:00.000Z";

function makeSnapshot(overrides: Partial<VenueSnapshot> = {}): VenueSnapshot {
  return {
    placeId: "ChIJ-fix-test",
    name: "Tiong Bahru Market",
    address: "30 Seng Poh Rd, Singapore",
    lat: 1.285,
    lng: 103.832,
    priceLevel: "PRICE_LEVEL_MODERATE",
    accessibilityOptions: {},
    reviews: [],
    photos: [],
    nearestStation: {
      placeId: "ChIJ-mrt",
      name: "Tiong Bahru MRT",
      lat: 1.286,
      lng: 103.827,
      distanceMeters: 720,
    },
    walkingRoute: {
      distanceMeters: 720,
      durationSeconds: 600,
      originName: "Tiong Bahru MRT",
      destinationName: "Tiong Bahru Market",
    },
    fetchedAtUtc: NOW_UTC,
    ...overrides,
  };
}

describe("fixes engine", () => {
  it("suggests switching mrt_bus to taxi_grab and shifting off-peak with exact positive scoreDeltas", () => {
    const requirements: AnonymousRequirementSet = {
      items: [
        { aspect: "entrance_steps", tier: "critical_must" },
        { aspect: "noise", tier: "must" },
        { aspect: "queue", tier: "must" },
      ],
      hasMobilityOrStaminaNeed: true,
      requirementHash: "hash-fixes-1",
      memberCount: 2,
    };

    const journey: JourneyContext = {
      plannedAtUtc: "2026-12-05T11:00:00.000Z", // Sat 7pm SGT (weekend evening peak)
      transportMode: "mrt_bus",
      stayDuration: "meal_1_to_2h",
      maxTravelMins: 35,
      budgetPerPersonSgd: 45,
      groupSize: 3,
      expectRainOrHeat: true,
      originLabel: "Bugis",
    };

    const verifiedClaims: VerifiedClaim[] = [
      {
        id: "c1",
        aspect: "entrance_steps",
        polarity: 1,
        sourceType: "places_structured",
        quoteOrNote: "Step-free main entry confirmed.",
        appliesWhen: "always",
        observedAtUtc: NOW_UTC,
      },
      {
        id: "c2",
        aspect: "noise",
        polarity: -1,
        sourceType: "verbatim_quote",
        quoteOrNote: "Very loud and bustling during weekend evening dinner.",
        appliesWhen: "weekend evening",
        observedAtUtc: NOW_UTC,
      },
      {
        id: "c3",
        aspect: "noise",
        polarity: 1,
        sourceType: "verbatim_quote",
        quoteOrNote: "Calm and easy to chat on weekday afternoons.",
        appliesWhen: "weekday afternoon",
        observedAtUtc: NOW_UTC,
      },
      {
        id: "c4",
        aspect: "parking_dropoff",
        polarity: 1,
        sourceType: "places_structured",
        quoteOrNote: "Level drop-off bay right outside.",
        appliesWhen: "always",
        observedAtUtc: NOW_UTC,
      },
      {
        id: "c5",
        aspect: "walk_shelter",
        polarity: 1,
        sourceType: "photo_bbox",
        quoteOrNote: "Covered drop-off porch.",
        appliesWhen: "always",
        observedAtUtc: NOW_UTC,
      },
      {
        id: "c6",
        aspect: "station_lift",
        polarity: -1,
        sourceType: "verbatim_quote",
        quoteOrNote: "Station lift detour adds 4 minutes.",
        appliesWhen: "always",
        observedAtUtc: NOW_UTC,
      },
    ];

    const snapshot = makeSnapshot();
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

    expect(fixes.length).toBeGreaterThanOrEqual(2);
    expect(fixes.length).toBeLessThanOrEqual(3);

    // Ranked strictly descending by scoreDelta
    for (let i = 1; i < fixes.length; i += 1) {
      expect(fixes[i - 1].scoreDelta).toBeGreaterThanOrEqual(fixes[i].scoreDelta);
    }

    const categories = fixes.map((f) => f.category);
    expect(categories).toContain("transport_switch");
    expect(categories).toContain("time_shift");

    const grabFix = fixes.find((f) => f.category === "transport_switch")!;
    expect(grabFix.suggestedJourneyPatch?.transportMode).toBe("taxi_grab");
    expect(grabFix.scoreDelta).toBeGreaterThan(0);
    expect(grabFix.projectedTotalScore).toBe(
      baseEvaluation.breakdown.totalScore + grabFix.scoreDelta
    );

    // Verify zero banned UI words across all generated fixes
    for (const fix of fixes) {
      assertCleanUiCopy(fix.title);
      assertCleanUiCopy(fix.description);
    }
  });

  it("never suggests a fake entrance ramp workaround when no verified ramp or alt_entrance exists", () => {
    const requirements: AnonymousRequirementSet = {
      items: [{ aspect: "entrance_steps", tier: "critical_must" }],
      hasMobilityOrStaminaNeed: true,
      requirementHash: "hash-fixes-2",
      memberCount: 1,
    };
    const journey: JourneyContext = {
      plannedAtUtc: "2026-12-08T07:00:00.000Z", // Tue 3pm SGT
      transportMode: "taxi_grab",
      stayDuration: "quick_under_45m",
      maxTravelMins: 45,
      budgetPerPersonSgd: 50,
      groupSize: 2,
      expectRainOrHeat: false,
      originLabel: "Orchard",
    };
    const verifiedClaims: VerifiedClaim[] = [
      {
        id: "c-steps",
        aspect: "entrance_steps",
        polarity: -1,
        sourceType: "photo_bbox",
        quoteOrNote: "Three stone steps at the only visible entrance.",
        appliesWhen: "always",
        observedAtUtc: NOW_UTC,
      },
    ];

    const snapshot = makeSnapshot();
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

    expect(
      fixes.find((f) => f.category === "entrance_workaround")
    ).toBeUndefined();
  });

  it("suggests verified entrance_workaround when a real verified ramp claim exists alongside front steps", () => {
    const requirements: AnonymousRequirementSet = {
      items: [
        { aspect: "entrance_steps", tier: "critical_must" },
        { aspect: "ramp", tier: "must" },
      ],
      hasMobilityOrStaminaNeed: true,
      requirementHash: "hash-fixes-3",
      memberCount: 1,
    };
    const journey: JourneyContext = {
      plannedAtUtc: "2026-12-08T07:00:00.000Z",
      transportMode: "taxi_grab",
      stayDuration: "quick_under_45m",
      maxTravelMins: 45,
      budgetPerPersonSgd: 50,
      groupSize: 2,
      expectRainOrHeat: false,
      originLabel: "Orchard",
    };
    const verifiedClaims: VerifiedClaim[] = [
      {
        id: "c-steps",
        aspect: "entrance_steps",
        polarity: -1,
        sourceType: "photo_bbox",
        quoteOrNote: "Two steps at main street door.",
        appliesWhen: "always",
        observedAtUtc: NOW_UTC,
      },
      {
        id: "c-ramp",
        aspect: "ramp",
        polarity: 1,
        sourceType: "photo_bbox",
        quoteOrNote: "Step-free tiled ramp on left side corridor.",
        appliesWhen: "always",
        observedAtUtc: NOW_UTC,
      },
    ];

    const snapshot = makeSnapshot();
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

    const workaround = fixes.find((f) => f.category === "entrance_workaround");
    expect(workaround).toBeDefined();
    expect(workaround!.scoreDelta).toBeGreaterThan(0);
    assertCleanUiCopy(workaround!.title);
    assertCleanUiCopy(workaround!.description);
  });
});
