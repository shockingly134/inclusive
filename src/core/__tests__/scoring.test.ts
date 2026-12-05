import { describe, expect, it } from "vitest";
import type {
  AnonymousRequirementSet,
  JourneyContext,
  VenueSnapshot,
  VerifiedClaim,
} from "../types";
import { VERDICT_COPY, evaluateVenue } from "../scoring";
import { assertCleanUiCopy } from "../copy-guard";

const NOW_UTC = "2026-12-05T04:00:00.000Z"; // Sat 12:00 PM SGT

function makeSnapshot(overrides: Partial<VenueSnapshot> = {}): VenueSnapshot {
  return {
    placeId: "ChIJ-venue-1",
    name: "Tiong Bahru Bistro",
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
      distanceMeters: 650,
    },
    walkingRoute: {
      distanceMeters: 650,
      durationSeconds: 540, // 9 mins
      originName: "Tiong Bahru MRT",
      destinationName: "Tiong Bahru Bistro",
    },
    fetchedAtUtc: NOW_UTC,
    ...overrides,
  };
}

function makeJourney(overrides: Partial<JourneyContext> = {}): JourneyContext {
  return {
    plannedAtUtc: "2026-12-05T11:00:00.000Z", // Sat 7:00 PM SGT (weekend evening peak)
    transportMode: "mrt_bus",
    stayDuration: "meal_1_to_2h",
    maxTravelMins: 40,
    budgetPerPersonSgd: 35,
    groupSize: 3,
    expectRainOrHeat: false,
    originLabel: "Bugis",
    ...overrides,
  };
}

function makeRequirements(
  items: AnonymousRequirementSet["items"],
  hasMobilityOrStaminaNeed = true
): AnonymousRequirementSet {
  return {
    items,
    hasMobilityOrStaminaNeed,
    requirementHash: "test-hash-0001",
    memberCount: 2,
  };
}

function makeClaim(overrides: Partial<VerifiedClaim>): VerifiedClaim {
  return {
    id: `c-${overrides.aspect ?? "gen"}-${overrides.polarity ?? 1}-${overrides.sourceType ?? "places_structured"}`,
    aspect: "entrance_steps",
    polarity: 1,
    sourceType: "places_structured",
    quoteOrNote: "Verified observation",
    appliesWhen: "always",
    observedAtUtc: "2026-11-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("pure-math scoring engine", () => {
  it("keeps VERDICT_COPY completely free of banned UI words", () => {
    for (const entry of Object.values(VERDICT_COPY)) {
      assertCleanUiCopy(entry.label);
      assertCleanUiCopy(entry.summary);
    }
  });

  it("tanks total score via 0.45 blocker multiplier when an unmitigated critical_must blocker is flagged", () => {
    const requirements = makeRequirements([
      { aspect: "entrance_steps", tier: "critical_must" },
      { aspect: "toilet_accessible", tier: "critical_must" },
      { aspect: "seating", tier: "must" },
    ]);

    const goodClaims: VerifiedClaim[] = [
      makeClaim({ aspect: "entrance_steps", polarity: 1 }),
      makeClaim({ aspect: "toilet_accessible", polarity: 1 }),
      makeClaim({ aspect: "seating", polarity: 1, sourceType: "photo_bbox" }),
      makeClaim({ aspect: "parking_dropoff", polarity: 1 }),
      makeClaim({ aspect: "walk_shelter", polarity: 1 }),
    ];

    const blockedClaims: VerifiedClaim[] = [
      makeClaim({
        aspect: "entrance_steps",
        polarity: -1,
        sourceType: "photo_bbox",
        quoteOrNote: "Two concrete steps at main door",
      }),
      makeClaim({ aspect: "toilet_accessible", polarity: 1 }),
      makeClaim({ aspect: "seating", polarity: 1, sourceType: "photo_bbox" }),
      makeClaim({ aspect: "parking_dropoff", polarity: 1 }),
      makeClaim({ aspect: "walk_shelter", polarity: 1 }),
    ];

    const journey = makeJourney({ transportMode: "taxi_grab" });
    const snapshot = makeSnapshot();

    const clearResult = evaluateVenue({
      snapshot,
      requirements,
      journey,
      verifiedClaims: goodClaims,
      rejectedClaims: [],
    });
    const blockedResult = evaluateVenue({
      snapshot,
      requirements,
      journey,
      verifiedClaims: blockedClaims,
      rejectedClaims: [],
    });

    expect(clearResult.verdict).toBe("evidence_matches");
    expect(clearResult.breakdown.blockerMultiplier).toBe(1);
    expect(clearResult.breakdown.totalScore).toBeGreaterThanOrEqual(78);

    expect(blockedResult.verdict).toBe("evidence_flags_blockers");
    expect(blockedResult.breakdown.criticalBlockers).toEqual(["entrance_steps"]);
    expect(blockedResult.breakdown.blockerMultiplier).toBeCloseTo(0.45, 2);
    expect(blockedResult.breakdown.totalScore).toBeLessThan(40);
    expect(clearResult.breakdown.totalScore - blockedResult.breakdown.totalScore).toBeGreaterThan(40);

    for (const line of blockedResult.breakdown.explanationLines) {
      assertCleanUiCopy(line);
    }
    for (const ae of blockedResult.aspectEvaluations) {
      assertCleanUiCopy(ae.summaryLine);
    }
  });

  it("mitigates entrance_steps=-1 when a verified ramp=+1 or alt_entrance=+1 exists", () => {
    const requirements = makeRequirements([
      { aspect: "entrance_steps", tier: "critical_must" },
      { aspect: "seating", tier: "must" },
    ]);

    const claims: VerifiedClaim[] = [
      makeClaim({ aspect: "entrance_steps", polarity: -1, sourceType: "photo_bbox" }),
      makeClaim({ aspect: "ramp", polarity: 1, sourceType: "photo_bbox" }),
      makeClaim({ aspect: "seating", polarity: 1, sourceType: "places_structured" }),
    ];

    const res = evaluateVenue({
      snapshot: makeSnapshot(),
      requirements,
      journey: makeJourney({ transportMode: "taxi_grab" }),
      verifiedClaims: claims,
      rejectedClaims: [],
    });

    expect(res.breakdown.criticalBlockers).toEqual([]);
    expect(res.breakdown.blockerMultiplier).toBe(1);
    const stepsEval = res.aspectEvaluations.find((a) => a.aspect === "entrance_steps");
    expect(stepsEval?.isUnresolvedBlocker).toBe(false);
    expect(stepsEval?.mitigatedByAspect).toBe("ramp");
  });

  it("changes journeyScore and totalScore across transport modes (long MRT walk vs taxi_grab drop-off)", () => {
    const requirements = makeRequirements([
      { aspect: "entrance_steps", tier: "critical_must" },
      { aspect: "seating", tier: "must" },
    ]);
    const claims: VerifiedClaim[] = [
      makeClaim({ aspect: "entrance_steps", polarity: 1 }),
      makeClaim({ aspect: "seating", polarity: 1 }),
      makeClaim({ aspect: "parking_dropoff", polarity: 1 }),
      makeClaim({ aspect: "walk_shelter", polarity: 1 }),
      makeClaim({ aspect: "station_lift", polarity: -1, sourceType: "verbatim_quote" }),
    ];

    const snapshot = makeSnapshot({
      walkingRoute: {
        distanceMeters: 750,
        durationSeconds: 660,
        originName: "Tiong Bahru MRT",
        destinationName: "Tiong Bahru Bistro",
      },
    });

    const mrtEval = evaluateVenue({
      snapshot,
      requirements,
      journey: makeJourney({ transportMode: "mrt_bus", maxTravelMins: 35 }),
      verifiedClaims: claims,
      rejectedClaims: [],
    });
    const grabEval = evaluateVenue({
      snapshot,
      requirements,
      journey: makeJourney({ transportMode: "taxi_grab", maxTravelMins: 35 }),
      verifiedClaims: claims,
      rejectedClaims: [],
    });

    expect(grabEval.breakdown.journeyScore).toBeGreaterThan(
      mrtEval.breakdown.journeyScore + 25
    );
    expect(grabEval.breakdown.totalScore).toBeGreaterThan(
      mrtEval.breakdown.totalScore
    );
  });

  it("reflects budgetPerPersonSgd cap against venue priceLevel and split transport cost", () => {
    const requirements = makeRequirements([
      { aspect: "entrance_steps", tier: "must" },
    ]);
    const claims = [makeClaim({ aspect: "entrance_steps", polarity: 1 })];
    const expensiveSnapshot = makeSnapshot({
      priceLevel: "PRICE_LEVEL_EXPENSIVE", // $55/pax
    });

    const tightBudget = evaluateVenue({
      snapshot: expensiveSnapshot,
      requirements,
      journey: makeJourney({ budgetPerPersonSgd: 25, transportMode: "mrt_bus" }),
      verifiedClaims: claims,
      rejectedClaims: [],
    });
    const generousBudget = evaluateVenue({
      snapshot: expensiveSnapshot,
      requirements,
      journey: makeJourney({ budgetPerPersonSgd: 70, transportMode: "mrt_bus" }),
      verifiedClaims: claims,
      rejectedClaims: [],
    });

    // $55 venue + $2 MRT = $57/pax
    expect(tightBudget.breakdown.estimatedCostPerPersonSgd).toBe(57);
    expect(generousBudget.breakdown.budgetScore).toBe(100);
    expect(tightBudget.breakdown.budgetScore).toBeLessThan(20);
    expect(generousBudget.breakdown.totalScore).toBeGreaterThan(
      tightBudget.breakdown.totalScore
    );
  });

  it("escalates weights for extended_3h_plus stays and expectRainOrHeat weather", () => {
    const requirements = makeRequirements([
      { aspect: "toilet_accessible", tier: "must" },
      { aspect: "walk_shelter", tier: "must" },
      { aspect: "noise", tier: "must" },
    ]);
    const claims = [
      makeClaim({ aspect: "toilet_accessible", polarity: 1 }),
      makeClaim({ aspect: "walk_shelter", polarity: 1 }),
      makeClaim({ aspect: "noise", polarity: -1, sourceType: "video_audiovisual" }),
    ];

    const quickDry = evaluateVenue({
      snapshot: makeSnapshot(),
      requirements,
      journey: makeJourney({
        stayDuration: "quick_under_45m",
        expectRainOrHeat: false,
      }),
      verifiedClaims: claims,
      rejectedClaims: [],
    });
    const longRainy = evaluateVenue({
      snapshot: makeSnapshot(),
      requirements,
      journey: makeJourney({
        stayDuration: "extended_3h_plus",
        expectRainOrHeat: true,
      }),
      verifiedClaims: claims,
      rejectedClaims: [],
    });

    const toiletQuick = quickDry.aspectEvaluations.find(
      (a) => a.aspect === "toilet_accessible"
    )!;
    const toiletLong = longRainy.aspectEvaluations.find(
      (a) => a.aspect === "toilet_accessible"
    )!;
    const shelterDry = quickDry.aspectEvaluations.find(
      (a) => a.aspect === "walk_shelter"
    )!;
    const shelterRain = longRainy.aspectEvaluations.find(
      (a) => a.aspect === "walk_shelter"
    )!;

    expect(toiletLong.weight).toBeCloseTo(toiletQuick.weight * 1.4, 2);
    expect(shelterRain.weight).toBeCloseTo(shelterDry.weight * 1.3, 2);
    expect(longRainy.breakdown.venueScore).toBeGreaterThan(
      quickDry.breakdown.venueScore
    );
  });

  it("weights temporal-matching claims higher (1.5x) than off-window claims (0.4x) in Asia/Singapore time", () => {
    const requirements = makeRequirements(
      [{ aspect: "noise", tier: "must" }],
      false
    );
    const claims: VerifiedClaim[] = [
      makeClaim({
        id: "c-peak",
        aspect: "noise",
        polarity: -1,
        sourceType: "verbatim_quote",
        appliesWhen: "weekend evening",
      }),
      makeClaim({
        id: "c-offpeak",
        aspect: "noise",
        polarity: 1,
        sourceType: "verbatim_quote",
        appliesWhen: "weekday afternoon",
      }),
    ];

    // Saturday 7:00 PM SGT -> 2026-12-05T11:00:00Z
    const satEvening = evaluateVenue({
      snapshot: makeSnapshot(),
      requirements,
      journey: makeJourney({ plannedAtUtc: "2026-12-05T11:00:00.000Z" }),
      verifiedClaims: claims,
      rejectedClaims: [],
    });

    // Tuesday 3:00 PM SGT -> 2026-12-08T07:00:00Z
    const tueAfternoon = evaluateVenue({
      snapshot: makeSnapshot(),
      requirements,
      journey: makeJourney({ plannedAtUtc: "2026-12-08T07:00:00.000Z" }),
      verifiedClaims: claims,
      rejectedClaims: [],
    });

    expect(tueAfternoon.breakdown.venueScore).toBeGreaterThan(
      satEvening.breakdown.venueScore + 25
    );
  });

  it("returns insufficient_evidence when required aspects lack verified claims", () => {
    const requirements = makeRequirements([
      { aspect: "entrance_steps", tier: "critical_must" },
      { aspect: "toilet_accessible", tier: "critical_must" },
      { aspect: "seating", tier: "must" },
    ]);

    const res = evaluateVenue({
      snapshot: makeSnapshot(),
      requirements,
      journey: makeJourney(),
      verifiedClaims: [],
      rejectedClaims: [],
    });

    expect(res.verdict).toBe("insufficient_evidence");
    expect(res.breakdown.evidenceScore).toBe(0);
    // Conservative unknown penalty (-0.25) keeps venueScore < 50
    expect(res.breakdown.venueScore).toBeLessThan(50);
  });
});
