import { describe, expect, it } from "vitest";
import type {
  AnonymousRequirementSet,
  JourneyContext,
  VenueEvaluationResult,
  VenueSnapshot,
} from "../types";
import { rankVenues } from "../ranking";
import { assertCleanUiCopy } from "../copy-guard";

const NOW_UTC = "2026-12-05T04:00:00.000Z";

function makeMockEvaluation(
  id: string,
  name: string,
  overrides: {
    totalScore: number;
    criticalBlockers?: VenueEvaluationResult["breakdown"]["criticalBlockers"];
    mustBlockers?: VenueEvaluationResult["breakdown"]["mustBlockers"];
    journeyScore?: number;
    evidenceScore?: number;
  }
): { snapshot: VenueSnapshot; evaluation: VenueEvaluationResult } {
  const snapshot: VenueSnapshot = {
    placeId: id,
    name,
    address: "Singapore",
    lat: 1.3,
    lng: 103.85,
    priceLevel: "PRICE_LEVEL_MODERATE",
    accessibilityOptions: {},
    reviews: [],
    photos: [],
    nearestStation: null,
    walkingRoute: null,
    fetchedAtUtc: NOW_UTC,
  };
  const requirements: AnonymousRequirementSet = {
    items: [{ aspect: "entrance_steps", tier: "critical_must" }],
    hasMobilityOrStaminaNeed: true,
    requirementHash: "hash-rank",
    memberCount: 1,
  };
  const journey: JourneyContext = {
    plannedAtUtc: NOW_UTC,
    transportMode: "mrt_bus",
    stayDuration: "meal_1_to_2h",
    maxTravelMins: 40,
    budgetPerPersonSgd: 35,
    groupSize: 2,
    expectRainOrHeat: false,
    originLabel: "Bugis",
  };
  const evaluation: VenueEvaluationResult = {
    placeId: id,
    venue: snapshot,
    requirements,
    journey,
    verdict:
      (overrides.criticalBlockers?.length ?? 0) > 0
        ? "evidence_flags_blockers"
        : "evidence_matches",
    verdictLabel: "Evidence aligns with your needs",
    breakdown: {
      venueScore: overrides.totalScore,
      journeyScore: overrides.journeyScore ?? 75,
      budgetScore: 80,
      evidenceScore: overrides.evidenceScore ?? 70,
      blockerMultiplier:
        (overrides.criticalBlockers?.length ?? 0) > 0 ? 0.45 : 1,
      totalScore: overrides.totalScore,
      criticalBlockers: overrides.criticalBlockers ?? [],
      mustBlockers: overrides.mustBlockers ?? [],
      estimatedCostPerPersonSgd: 30,
      explanationLines: [],
    },
    aspectEvaluations: [],
    verifiedClaims: [],
    rejectedClaims: [],
    fixes: [],
    communityEvidenceCount: 0,
    evaluatedAtUtc: NOW_UTC,
  };
  return { snapshot, evaluation };
}

describe("ranking", () => {
  it("ranks venues by totalScore desc, then applies lexicographic tie-breakers", () => {
    const vTop = makeMockEvaluation("v-top", "National Gallery", {
      totalScore: 88,
    });
    const vTieCritical = makeMockEvaluation("v-crit", "Old Shophouse", {
      totalScore: 70,
      criticalBlockers: ["entrance_steps"],
      journeyScore: 95,
      evidenceScore: 95,
    });
    const vTieMust = makeMockEvaluation("v-must", "Busy Cafe", {
      totalScore: 70,
      mustBlockers: ["noise"],
      journeyScore: 90,
      evidenceScore: 90,
    });
    const vTieLowJourney = makeMockEvaluation("v-low-j", "Far Garden", {
      totalScore: 70,
      journeyScore: 60,
      evidenceScore: 95,
    });
    const vTieLowEvidence = makeMockEvaluation("v-low-e", "New Bistro", {
      totalScore: 70,
      journeyScore: 85,
      evidenceScore: 50,
    });
    const vTieWinner = makeMockEvaluation("v-win", "Jewel Bistro", {
      totalScore: 70,
      journeyScore: 85,
      evidenceScore: 82,
    });

    const ranked = rankVenues([
      vTieCritical,
      vTieLowEvidence,
      vTop,
      vTieLowJourney,
      vTieMust,
      { ...vTieWinner, whySuggested: "Step-free atrium with wide aisles" },
    ]);

    expect(ranked.map((r) => r.evaluation.placeId)).toEqual([
      "v-top",
      "v-win",
      "v-low-e",
      "v-low-j",
      "v-must",
      "v-crit",
    ]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6]);

    for (const item of ranked) {
      expect(item.rankSummary.length).toBeGreaterThan(5);
      assertCleanUiCopy(item.rankSummary);
    }
  });
});
