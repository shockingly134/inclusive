import type {
  RankedVenueResult,
  VenueEvaluationResult,
  VenueSnapshot,
} from "./types";
import { sanitizeUiCopy } from "./copy-guard";

export interface RankVenueInput {
  snapshot: VenueSnapshot;
  evaluation: VenueEvaluationResult;
  whySuggested?: string;
}

function buildRankSummary(item: RankVenueInput, rank: number): string {
  const { breakdown } = item.evaluation;
  const parts: string[] = [];

  if (item.whySuggested && item.whySuggested.trim().length > 0) {
    parts.push(sanitizeUiCopy(item.whySuggested.trim()));
  }

  if (breakdown.criticalBlockers.length > 0) {
    parts.push(
      `Flags ${breakdown.criticalBlockers.length} critical barrier(s)`
    );
  } else if (breakdown.mustBlockers.length > 0) {
    parts.push(`Flags ${breakdown.mustBlockers.length} essential friction item(s)`);
  } else {
    parts.push("No critical barriers flagged");
  }

  const walkMeters = item.snapshot.walkingRoute?.distanceMeters;
  if (typeof walkMeters === "number" && Number.isFinite(walkMeters)) {
    parts.push(`~${Math.round(walkMeters)}m approach walk`);
  }

  parts.push(
    `Score ${breakdown.totalScore}/100 (Journey ${breakdown.journeyScore}, Evidence ${breakdown.evidenceScore})`
  );

  return sanitizeUiCopy(`#${rank} — ${parts.join(" · ")}`);
}

export function rankVenues(items: RankVenueInput[]): RankedVenueResult[] {
  const sorted = [...items].sort((a, b) => {
    const ba = a.evaluation.breakdown;
    const bb = b.evaluation.breakdown;

    if (bb.totalScore !== ba.totalScore) {
      return bb.totalScore - ba.totalScore;
    }
    if (ba.criticalBlockers.length !== bb.criticalBlockers.length) {
      return ba.criticalBlockers.length - bb.criticalBlockers.length;
    }
    if (ba.mustBlockers.length !== bb.mustBlockers.length) {
      return ba.mustBlockers.length - bb.mustBlockers.length;
    }
    if (bb.journeyScore !== ba.journeyScore) {
      return bb.journeyScore - ba.journeyScore;
    }
    if (bb.evidenceScore !== ba.evidenceScore) {
      return bb.evidenceScore - ba.evidenceScore;
    }
    return a.snapshot.name.localeCompare(b.snapshot.name);
  });

  return sorted.map((item, idx) => {
    const rank = idx + 1;
    return {
      rank,
      evaluation: item.evaluation,
      rankSummary: buildRankSummary(item, rank),
    };
  });
}
