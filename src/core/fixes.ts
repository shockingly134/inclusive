import type {
  AnonymousRequirementSet,
  AspectKey,
  JourneyContext,
  PracticalFix,
  RejectedClaim,
  VenueEvaluationResult,
  VenueSnapshot,
  VerifiedClaim,
} from "./types";
import { ASPECT_META } from "./presets";
import { sanitizeUiCopy } from "./copy-guard";
import { evaluateVenue } from "./scoring";

export interface GeneratePracticalFixesInput {
  snapshot: VenueSnapshot;
  requirements: AnonymousRequirementSet;
  journey: JourneyContext;
  verifiedClaims: VerifiedClaim[];
  rejectedClaims: RejectedClaim[];
  baseEvaluation: VenueEvaluationResult;
}

function toWeekdayOffPeakSingaporeUtc(plannedAtUtc: string): string {
  const base = new Date(plannedAtUtc);
  const valid = Number.isNaN(base.getTime())
    ? new Date("2026-12-08T07:00:00.000Z")
    : new Date(base.getTime());

  // Move to a Tuesday (day 2 in UTC / SGT) at 07:00 UTC = 15:00 SGT (weekday off-peak)
  const currentDay = valid.getUTCDay();
  const daysUntilTue = (2 - currentDay + 7) % 7 || 7;
  const shifted = new Date(
    Date.UTC(
      valid.getUTCFullYear(),
      valid.getUTCMonth(),
      valid.getUTCDate() + daysUntilTue,
      7,
      0,
      0,
      0
    )
  );
  return shifted.toISOString();
}

export function generatePracticalFixes(
  input: GeneratePracticalFixesInput
): PracticalFix[] {
  const {
    snapshot,
    requirements,
    journey,
    verifiedClaims,
    rejectedClaims,
    baseEvaluation,
  } = input;

  const baseTotal = baseEvaluation.breakdown.totalScore;
  const referenceUtc = baseEvaluation.evaluatedAtUtc;
  const candidates: PracticalFix[] = [];

  const simulateJourney = (
    patchedJourney: JourneyContext
  ): VenueEvaluationResult =>
    evaluateVenue({
      snapshot,
      requirements,
      journey: patchedJourney,
      verifiedClaims,
      rejectedClaims,
      nowUtc: referenceUtc,
    });

  // 1. Time shift to off-peak weekday afternoon (Asia/Singapore)
  const offPeakUtc = toWeekdayOffPeakSingaporeUtc(journey.plannedAtUtc);
  if (offPeakUtc !== journey.plannedAtUtc) {
    const patchedJourney: JourneyContext = {
      ...journey,
      plannedAtUtc: offPeakUtc,
    };
    const sim = simulateJourney(patchedJourney);
    const delta = sim.breakdown.totalScore - baseTotal;
    if (delta > 0) {
      const targetAspect = baseEvaluation.aspectEvaluations.find(
        (a) =>
          (a.aspect === "noise" ||
            a.aspect === "crowding" ||
            a.aspect === "queue") &&
          a.status !== "confirmed"
      )?.aspect;

      candidates.push({
        id: "fix-time-shift-offpeak",
        category: "time_shift",
        title: "Visit on a weekday afternoon",
        description: sanitizeUiCopy(
          "Heading down around 3pm on a weekday avoids peak-hour noise, crowds, and long waits."
        ),
        scoreDelta: delta,
        projectedTotalScore: sim.breakdown.totalScore,
        targetAspect,
        suggestedJourneyPatch: { plannedAtUtc: offPeakUtc },
      });
    }
  }

  // 2. Transport mode switch (e.g. MRT/Bus or walking -> Grab/Taxi drop-off, or reverse for budget)
  if (
    journey.transportMode === "mrt_bus" ||
    journey.transportMode === "walking_mobility_aid" ||
    (journey.transportMode === "car_standard" &&
      requirements.hasMobilityOrStaminaNeed)
  ) {
    const patchedJourney: JourneyContext = {
      ...journey,
      transportMode: "taxi_grab",
    };
    const sim = simulateJourney(patchedJourney);
    const delta = sim.breakdown.totalScore - baseTotal;
    if (delta > 0) {
      const walkMeters = snapshot.walkingRoute?.distanceMeters;
      const walkDetail = walkMeters
        ? `skips the ~${Math.round(walkMeters)}m walk from the station`
        : "cuts down walking and lift detours from the station";
      candidates.push({
        id: "fix-transport-grab",
        category: "transport_switch",
        title: "Take a Taxi or Grab to the door",
        description: sanitizeUiCopy(
          `Dropping off at the kerb ${walkDetail} and saves travel time.`
        ),
        scoreDelta: delta,
        projectedTotalScore: sim.breakdown.totalScore,
        targetAspect: "parking_dropoff",
        suggestedJourneyPatch: { transportMode: "taxi_grab" },
      });
    }
  } else if (
    journey.transportMode === "taxi_grab" &&
    baseEvaluation.breakdown.budgetScore < 85
  ) {
    const patchedJourney: JourneyContext = {
      ...journey,
      transportMode: "mrt_bus",
    };
    const sim = simulateJourney(patchedJourney);
    const delta = sim.breakdown.totalScore - baseTotal;
    if (delta > 0) {
      candidates.push({
        id: "fix-transport-mrt",
        category: "transport_switch",
        title: "Take MRT or Bus to save on travel",
        description: sanitizeUiCopy(
          "Taking public transport lowers the cost per person while keeping the walk short."
        ),
        scoreDelta: delta,
        projectedTotalScore: sim.breakdown.totalScore,
        targetAspect: "station_lift",
        suggestedJourneyPatch: { transportMode: "mrt_bus" },
      });
    }
  }

  // 3. Verified alternate entrance / ramp workaround (ONLY if verified positive ramp/alt_entrance exists!)
  const stepsEval = baseEvaluation.aspectEvaluations.find(
    (a) => a.aspect === "entrance_steps"
  );
  const verifiedRampOrAlt = verifiedClaims.find(
    (c) => (c.aspect === "ramp" || c.aspect === "alt_entrance") && c.polarity > 0
  );
  const hasNegativeSteps = verifiedClaims.some(
    (c) => c.aspect === "entrance_steps" && c.polarity < 0
  );

  if (stepsEval && hasNegativeSteps && verifiedRampOrAlt) {
    // Model routing via the already-verified ramp / alternate entry (zero invented claims)
    const routedClaims = verifiedClaims.filter(
      (c) => !(c.aspect === "entrance_steps" && c.polarity < 0)
    );
    const sim = evaluateVenue({
      snapshot,
      requirements,
      journey,
      verifiedClaims: routedClaims,
      rejectedClaims,
      nowUtc: referenceUtc,
    });
    const delta = sim.breakdown.totalScore - baseTotal;
    if (delta > 0) {
      const viaLabel =
        verifiedRampOrAlt.aspect === "ramp"
          ? "verified ramp"
          : "verified side entrance";
      candidates.push({
        id: "fix-verified-entrance-workaround",
        category: "entrance_workaround",
        title: `Use the ${viaLabel}`,
        description: sanitizeUiCopy(
          `Skip the front steps by using the ${viaLabel}: "${verifiedRampOrAlt.quoteOrNote}".`
        ),
        scoreDelta: delta,
        projectedTotalScore: sim.breakdown.totalScore,
        targetAspect: "entrance_steps",
      });
    }
  }

  // 4. Operational venue pre-request (seating, quiet_corner, or queue ONLY — never physical structural changes)
  const reservableAspects: AspectKey[] = ["quiet_corner", "seating", "queue"];
  let bestPrereqFix: PracticalFix | null = null;

  for (const aspect of reservableAspects) {
    const aspectEval = baseEvaluation.aspectEvaluations.find(
      (a) =>
        a.aspect === aspect &&
        (a.status === "concern" || a.status === "unknown")
    );
    if (!aspectEval) continue;

    // Hypothetical simulation: what happens if the venue confirms this operational request?
    // Real verifiedClaims are never mutated or persisted.
    const hypotheticalClaims: VerifiedClaim[] = [
      ...verifiedClaims.filter((c) => c.aspect !== aspect),
      {
        id: `sim-prereq-${aspect}`,
        aspect,
        polarity: 1,
        sourceType: "community_text",
        quoteOrNote: "Hypothetical venue pre-request confirmation",
        appliesWhen: "always",
        observedAtUtc: referenceUtc,
      },
    ];
    const sim = evaluateVenue({
      snapshot,
      requirements,
      journey,
      verifiedClaims: hypotheticalClaims,
      rejectedClaims,
      nowUtc: referenceUtc,
    });
    const delta = sim.breakdown.totalScore - baseTotal;
    if (delta > 0 && (!bestPrereqFix || delta > bestPrereqFix.scoreDelta)) {
      const meta = ASPECT_META[aspect];
      const actionMap: Record<"quiet_corner" | "seating" | "queue", string> = {
        quiet_corner:
          "Call ahead to ask for a quieter corner table away from speakers and the kitchen.",
        seating:
          "Call ahead to ask for a regular table with sturdy chairs and back support.",
        queue:
          "Book ahead or ask for seated waiting so no one has to stand in line.",
      };
      bestPrereqFix = {
        id: `fix-prerequest-${aspect}`,
        category: "venue_prerequest",
        title: sanitizeUiCopy(`Ask ahead for ${meta.label.toLowerCase()}`),
        description: sanitizeUiCopy(
          `${actionMap[aspect as "quiet_corner" | "seating" | "queue"]} Projected score assumes they can confirm this.`
        ),
        scoreDelta: delta,
        projectedTotalScore: sim.breakdown.totalScore,
        targetAspect: aspect,
      };
    }
  }

  if (bestPrereqFix) {
    candidates.push(bestPrereqFix);
  }

  // 5. Stay duration or budget adjustment
  if (journey.stayDuration === "extended_3h_plus") {
    const patchedJourney: JourneyContext = {
      ...journey,
      stayDuration: "meal_1_to_2h",
    };
    const sim = simulateJourney(patchedJourney);
    const delta = sim.breakdown.totalScore - baseTotal;
    if (delta > 0) {
      candidates.push({
        id: "fix-duration-shorter",
        category: "duration_or_budget",
        title: "Keep the visit to 1–2 hours",
        description: sanitizeUiCopy(
          "A shorter stay puts less strain on seating, restrooms, and quiet breaks."
        ),
        scoreDelta: delta,
        projectedTotalScore: sim.breakdown.totalScore,
        suggestedJourneyPatch: { stayDuration: "meal_1_to_2h" },
      });
    }
  }

  if (
    baseEvaluation.breakdown.budgetScore < 80 &&
    journey.budgetPerPersonSgd != null &&
    baseEvaluation.breakdown.estimatedCostPerPersonSgd != null &&
    baseEvaluation.breakdown.estimatedCostPerPersonSgd >
      journey.budgetPerPersonSgd
  ) {
    const targetBudget =
      Math.ceil(baseEvaluation.breakdown.estimatedCostPerPersonSgd / 5) * 5;
    const patchedJourney: JourneyContext = {
      ...journey,
      budgetPerPersonSgd: targetBudget,
    };
    const sim = simulateJourney(patchedJourney);
    const delta = sim.breakdown.totalScore - baseTotal;
    if (delta > 0) {
      candidates.push({
        id: "fix-budget-cap",
        category: "duration_or_budget",
        title: `Raise budget to ~S$${targetBudget}/pax or share dishes`,
        description: sanitizeUiCopy(
          `Estimated cost is ~S$${baseEvaluation.breakdown.estimatedCostPerPersonSgd}/pax including travel. Raising the cap or sharing mains helps it fit.`
        ),
        scoreDelta: delta,
        projectedTotalScore: sim.breakdown.totalScore,
        suggestedJourneyPatch: { budgetPerPersonSgd: targetBudget },
      });
    }
  }

  return candidates
    .sort((a, b) => {
      if (b.scoreDelta !== a.scoreDelta) return b.scoreDelta - a.scoreDelta;
      if (b.projectedTotalScore !== a.projectedTotalScore) {
        return b.projectedTotalScore - a.projectedTotalScore;
      }
      return a.id.localeCompare(b.id);
    })
    .slice(0, 3);
}
