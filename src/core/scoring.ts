import type {
  AnonymousRequirementSet,
  AspectEvaluation,
  AspectKey,
  AspectStatus,
  ClaimSourceType,
  JourneyContext,
  PriceLevel,
  RejectedClaim,
  RequirementTier,
  ScoreBreakdown,
  TransportMode,
  VenueEvaluationResult,
  VenueSnapshot,
  VerdictCode,
  VerifiedClaim,
} from "./types";
import { ASPECT_META } from "./presets";

export interface EvaluateVenueInput {
  snapshot: VenueSnapshot;
  requirements: AnonymousRequirementSet;
  journey: JourneyContext;
  verifiedClaims: VerifiedClaim[];
  rejectedClaims: RejectedClaim[];
  nowUtc?: string;
}

export const VERDICT_COPY: Record<
  VerdictCode,
  { label: string; summary: string }
> = {
  evidence_matches: {
    label: "Good match for your needs",
    summary:
      "Verified place and travel details line up well with what your group needs.",
  },
  workable_with_tweaks: {
    label: "Workable with a few tweaks",
    summary:
      "A few place or travel snags came up, and small timing or transport tweaks can help.",
  },
  evidence_flags_blockers: {
    label: "Key barriers flagged",
    summary:
      "Verified details show major barriers at this place or along the way.",
  },
  insufficient_evidence: {
    label: "Needs a quick check first",
    summary:
      "Not enough key details are verified yet. Worth calling the place before heading down.",
  },
};

const TIER_WEIGHTS: Record<RequirementTier, number> = {
  critical_must: 5.0,
  must: 3.0,
  prefer: 1.2,
};

const SOURCE_TRUST: Record<ClaimSourceType, number> = {
  places_structured: 1.0,
  community_verified_media: 0.98,
  video_audiovisual: 0.95,
  photo_bbox: 0.9,
  verbatim_quote: 0.85,
  community_text: 0.8,
};

const BAYESIAN_LAMBDA = 0.4;

const DURATION_ESCALATED_ASPECTS = new Set<AspectKey>([
  "toilet_accessible",
  "toilet_any",
  "seating",
  "quiet_corner",
  "nursing_room",
]);

const WEATHER_ESCALATED_ASPECTS = new Set<AspectKey>([
  "walk_shelter",
  "indoor",
  "aircon",
]);

const VENUE_PRICE_SGD: Record<PriceLevel, number | null> = {
  PRICE_LEVEL_FREE: 0,
  PRICE_LEVEL_INEXPENSIVE: 12,
  PRICE_LEVEL_MODERATE: 28,
  PRICE_LEVEL_EXPENSIVE: 55,
  PRICE_LEVEL_VERY_EXPENSIVE: 95,
  PRICE_LEVEL_UNSPECIFIED: null,
};

function clamp(min: number, max: number, value: number): number {
  return Math.min(max, Math.max(min, value));
}

function getSingaporeTimeParts(isoUtc: string): {
  weekday: string;
  hour: number;
  minute: number;
  isWeekend: boolean;
  isWeekday: boolean;
} {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    return {
      weekday: "sat",
      hour: 12,
      minute: 0,
      isWeekend: true,
      isWeekday: false,
    };
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Singapore",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(date);

  const weekday = (
    parts.find((p) => p.type === "weekday")?.value ?? "Sat"
  ).toLowerCase();
  const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? "12");
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const isWeekend = weekday === "sat" || weekday === "sun";
  const isWeekday = !isWeekend;

  return { weekday, hour, minute, isWeekend, isWeekday };
}

export function computeRecencyDecay(
  observedAtUtc: string | null,
  referenceUtc: string
): number {
  if (!observedAtUtc) return 0.7;
  const obsMs = Date.parse(observedAtUtc);
  const refMs = Date.parse(referenceUtc);
  if (Number.isNaN(obsMs) || Number.isNaN(refMs)) return 0.7;

  const ageMonths = Math.max(0, (refMs - obsMs) / (1000 * 60 * 60 * 24 * 30.4375));
  if (ageMonths <= 12) return 1.0;
  if (ageMonths <= 24) return 0.8;
  return 0.55;
}

export function computeTemporalMatch(
  appliesWhen: string,
  plannedAtUtc: string
): number {
  const token = (appliesWhen ?? "").trim().toLowerCase();
  if (
    token === "" ||
    token === "always" ||
    token === "anytime" ||
    token === "all day" ||
    token === "general"
  ) {
    return 1.0;
  }

  const sgt = getSingaporeTimeParts(plannedAtUtc);
  const decimalHour = sgt.hour + sgt.minute / 60;

  let constrained = false;
  let allMatch = true;

  // Day-of-week constraints
  const mentionsWeekend = /\b(weekend|weekends|sat|saturday|sun|sunday)\b/.test(
    token
  );
  const mentionsWeekday =
    /\b(weekday|weekdays|mon|monday|tue|tuesday|wed|wednesday|thu|thursday|fri|friday)\b/.test(
      token
    );
  const mentionsFriNight = /\b(fri|friday)\b/.test(token) && /\b(evening|dinner|night)\b/.test(token);

  if (mentionsFriNight) {
    constrained = true;
    const isFriEve = sgt.weekday === "fri" && decimalHour >= 17.5;
    if (!isFriEve) allMatch = false;
  } else if (mentionsWeekend && !mentionsWeekday) {
    constrained = true;
    if (!sgt.isWeekend) allMatch = false;
  } else if (mentionsWeekday && !mentionsWeekend) {
    constrained = true;
    if (!sgt.isWeekday) allMatch = false;
  }

  // Time-of-day / peak constraints
  const isMorning = decimalHour >= 6 && decimalHour < 11.5;
  const isLunch = decimalHour >= 11.5 && decimalHour <= 14.5;
  const isAfternoon = decimalHour >= 12 && decimalHour < 17.5;
  const isEvening = decimalHour >= 17.5 && decimalHour <= 22.5;
  const isNight = decimalHour >= 20 || decimalHour < 6;
  const isPeak =
    (decimalHour >= 11.5 && decimalHour <= 14.0) ||
    (decimalHour >= 18.0 && decimalHour <= 21.0) ||
    (sgt.isWeekend && decimalHour >= 11.0 && decimalHour <= 21.0);
  const isOffPeak =
    sgt.isWeekday &&
    ((decimalHour >= 9.0 && decimalHour < 11.5) ||
      (decimalHour >= 14.5 && decimalHour < 17.5));

  if (/\b(morning|breakfast|brunch)\b/.test(token)) {
    constrained = true;
    if (!isMorning && !(token.includes("brunch") && decimalHour >= 10 && decimalHour <= 13)) {
      allMatch = false;
    }
  }
  if (/\blunch\b/.test(token)) {
    constrained = true;
    if (!isLunch) allMatch = false;
  }
  if (/\bafternoon\b/.test(token)) {
    constrained = true;
    if (!isAfternoon) allMatch = false;
  }
  if (/\b(evening|dinner)\b/.test(token)) {
    constrained = true;
    if (!isEvening) allMatch = false;
  }
  if (/\b(night|late)\b/.test(token)) {
    constrained = true;
    if (!isNight) allMatch = false;
  }
  if (/\b(off[-_\s]?peak|quiet hours)\b/.test(token)) {
    constrained = true;
    if (!isOffPeak) allMatch = false;
  } else if (/\b(peak|busy|rush)\b/.test(token)) {
    constrained = true;
    if (!isPeak) allMatch = false;
  }

  if (!constrained) return 1.0;
  return allMatch ? 1.5 : 0.4;
}

function fuseAspectClaims(
  claims: VerifiedClaim[],
  plannedAtUtc: string,
  referenceUtc: string
): { score: number; hasClaims: boolean } {
  if (claims.length === 0) {
    return { score: 0, hasClaims: false };
  }

  let numerator = 0;
  let weightSum = 0;
  for (const claim of claims) {
    const tau = SOURCE_TRUST[claim.sourceType] ?? 0.8;
    const rho = computeRecencyDecay(claim.observedAtUtc, referenceUtc);
    const theta = computeTemporalMatch(claim.appliesWhen, plannedAtUtc);
    const w = tau * rho * theta;
    numerator += claim.polarity * w;
    weightSum += w;
  }

  const score = numerator / (weightSum + BAYESIAN_LAMBDA);
  return { score: clamp(-1, 1, score), hasClaims: true };
}

function determineAspectStatus(
  claims: VerifiedClaim[],
  fusedScore: number
): AspectStatus {
  if (claims.length === 0) return "unknown";
  const hasPositive = claims.some((c) => c.polarity > 0);
  const hasNegative = claims.some((c) => c.polarity < 0);
  if (hasPositive && hasNegative && Math.abs(fusedScore) < 0.35) {
    return "mixed";
  }
  if (fusedScore >= 0.15) return "confirmed";
  if (fusedScore <= -0.15) return "concern";
  return "mixed";
}

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function computeWalkScore(
  distanceMeters: number | null,
  hasMobilityOrStaminaNeed: boolean
): number {
  if (distanceMeters === null || !Number.isFinite(distanceMeters)) {
    return 50;
  }
  const d0 = hasMobilityOrStaminaNeed ? 80 : 200;
  const dScale = hasMobilityOrStaminaNeed ? 220 : 500;
  return 100 * Math.exp(-Math.max(0, distanceMeters - d0) / dScale);
}

function estimateTotalTravelMins(
  snapshot: VenueSnapshot,
  journey: JourneyContext,
  hasMobilityOrStaminaNeed: boolean
): number {
  const walkRouteMins = snapshot.walkingRoute
    ? snapshot.walkingRoute.durationSeconds / 60
    : snapshot.nearestStation?.distanceMeters != null
      ? snapshot.nearestStation.distanceMeters / 70
      : 7;

  const hasOriginCoords =
    typeof journey.originLat === "number" &&
    typeof journey.originLng === "number" &&
    Number.isFinite(journey.originLat) &&
    Number.isFinite(journey.originLng);

  if (hasOriginCoords) {
    const km = haversineKm(
      journey.originLat!,
      journey.originLng!,
      snapshot.lat,
      snapshot.lng
    );
    switch (journey.transportMode) {
      case "car_wheelchair":
        return Math.max(8, ((km * 1.3) / 30) * 60 + 7);
      case "car_standard":
        return Math.max(8, ((km * 1.3) / 32) * 60 + 6);
      case "taxi_grab":
        return Math.max(6, ((km * 1.3) / 34) * 60 + 5);
      case "mrt_bus":
        return Math.max(12, ((km * 1.25) / 22) * 60 + walkRouteMins + 6);
      case "walking_mobility_aid": {
        const paceKmh = hasMobilityOrStaminaNeed ? 3.2 : 4.5;
        return snapshot.walkingRoute
          ? walkRouteMins * (hasMobilityOrStaminaNeed ? 1.3 : 1.0)
          : Math.max(5, ((km * 1.25) / paceKmh) * 60);
      }
    }
  }

  switch (journey.transportMode) {
    case "taxi_grab":
      return 18;
    case "car_standard":
      return 20;
    case "car_wheelchair":
      return 22;
    case "mrt_bus":
      return 24 + walkRouteMins;
    case "walking_mobility_aid":
      return walkRouteMins * (hasMobilityOrStaminaNeed ? 1.3 : 1.0);
  }
}

function computeTransportCostPerPerson(
  mode: TransportMode,
  groupSize: number
): number {
  const pax = Math.max(1, groupSize);
  switch (mode) {
    case "taxi_grab":
      return 18 / pax;
    case "mrt_bus":
      return 2;
    case "car_wheelchair":
    case "car_standard":
      return 6 / pax;
    case "walking_mobility_aid":
      return 0;
  }
}

function computeBudgetScore(
  snapshot: VenueSnapshot,
  journey: JourneyContext
): { budgetScore: number; estimatedCostPerPersonSgd: number | null } {
  const venueCost = snapshot.priceLevel
    ? VENUE_PRICE_SGD[snapshot.priceLevel]
    : null;
  const transportCost = computeTransportCostPerPerson(
    journey.transportMode,
    journey.groupSize
  );

  if (venueCost === null) {
    return { budgetScore: 75, estimatedCostPerPersonSgd: null };
  }

  const estimated = Math.round((venueCost + transportCost) * 10) / 10;
  const budget = journey.budgetPerPersonSgd;

  if (budget === null || budget === undefined || budget <= 0) {
    return { budgetScore: 75, estimatedCostPerPersonSgd: estimated };
  }

  if (estimated <= budget) {
    return { budgetScore: 100, estimatedCostPerPersonSgd: estimated };
  }
  if (estimated <= 1.25 * budget) {
    const score = 100 - 160 * ((estimated - budget) / budget);
    return {
      budgetScore: clamp(10, 100, score),
      estimatedCostPerPersonSgd: estimated,
    };
  }

  const score = Math.max(
    10,
    60 - 100 * ((estimated - 1.25 * budget) / budget)
  );
  return {
    budgetScore: clamp(10, 100, score),
    estimatedCostPerPersonSgd: estimated,
  };
}

function computeEvidenceScore(
  requirements: AnonymousRequirementSet,
  claimsByAspect: Map<AspectKey, VerifiedClaim[]>,
  verifiedClaims: VerifiedClaim[],
  referenceUtc: string
): { evidenceScore: number; coverageRatio: number } {
  const totalReq = requirements.items.length;
  let coveredCount = 0;
  for (const req of requirements.items) {
    if ((claimsByAspect.get(req.aspect)?.length ?? 0) > 0) {
      coveredCount += 1;
    }
  }

  const coverageRatio = totalReq > 0 ? coveredCount / totalReq : verifiedClaims.length > 0 ? 1 : 0;
  const coveragePts = totalReq > 0 ? 60 * coverageRatio : verifiedClaims.length > 0 ? 40 : 0;

  const channels = new Set<string>();
  for (const claim of verifiedClaims) {
    if (claim.sourceType === "places_structured") channels.add("structured");
    if (claim.sourceType === "verbatim_quote" || claim.sourceType === "community_text") {
      channels.add("text");
    }
    if (
      claim.sourceType === "photo_bbox" ||
      (claim.sourceType === "community_verified_media" && !claim.videoTimestamp)
    ) {
      channels.add("photo");
    }
    if (
      claim.sourceType === "video_audiovisual" ||
      (claim.sourceType === "community_verified_media" && Boolean(claim.videoTimestamp))
    ) {
      channels.add("video");
    }
    if (
      claim.fromCommunityCache ||
      claim.sourceType === "community_verified_media" ||
      claim.sourceType === "community_text"
    ) {
      channels.add("community");
    }
  }

  const diversityTable = [0, 8, 15, 21, 25];
  const diversityPts =
    diversityTable[Math.min(channels.size, diversityTable.length - 1)];

  let freshnessPts = 0;
  if (verifiedClaims.length > 0) {
    const avgRho =
      verifiedClaims.reduce(
        (sum, c) => sum + computeRecencyDecay(c.observedAtUtc, referenceUtc),
        0
      ) / verifiedClaims.length;
    freshnessPts = clamp(0, 15, 15 * avgRho);
  }

  return {
    evidenceScore: clamp(0, 100, coveragePts + diversityPts + freshnessPts),
    coverageRatio,
  };
}

function buildAspectSummaryLine(
  aspect: AspectKey,
  status: AspectStatus,
  claimCount: number,
  mitigatedByAspect?: AspectKey
): string {
  const meta = ASPECT_META[aspect];
  if (mitigatedByAspect) {
    const mitLabel = ASPECT_META[mitigatedByAspect].label.toLowerCase();
    return `${meta.label}: steps reported, but a verified ${mitLabel} is available.`;
  }
  if (status === "confirmed") {
    return `${meta.label}: ${meta.positiveHint} (${claimCount} verified ${claimCount === 1 ? "source" : "sources"}).`;
  }
  if (status === "concern") {
    return `${meta.label}: ${meta.negativeHint} (${claimCount} verified ${claimCount === 1 ? "source" : "sources"}).`;
  }
  if (status === "mixed") {
    return `${meta.label}: mixed reports from ${claimCount} sources. Worth checking for your visit time.`;
  }
  return `${meta.label}: no verified details yet. Ask the place before you go.`;
}

export function evaluateVenue(input: EvaluateVenueInput): VenueEvaluationResult {
  const { snapshot, requirements, journey, verifiedClaims, rejectedClaims } =
    input;
  const referenceUtc =
    input.nowUtc ?? snapshot.fetchedAtUtc ?? journey.plannedAtUtc;

  const claimsByAspect = new Map<AspectKey, VerifiedClaim[]>();
  for (const claim of verifiedClaims) {
    const bucket = claimsByAspect.get(claim.aspect);
    if (bucket) {
      bucket.push(claim);
    } else {
      claimsByAspect.set(claim.aspect, [claim]);
    }
  }

  const fusedByAspect = new Map<AspectKey, { score: number; hasClaims: boolean }>();
  const getFused = (aspect: AspectKey): { score: number; hasClaims: boolean } => {
    const existing = fusedByAspect.get(aspect);
    if (existing) return existing;
    const computed = fuseAspectClaims(
      claimsByAspect.get(aspect) ?? [],
      journey.plannedAtUtc,
      referenceUtc
    );
    fusedByAspect.set(aspect, computed);
    return computed;
  };

  // Pre-check mitigation aspects for entrance_steps
  const rampFused = getFused("ramp");
  const altEntranceFused = getFused("alt_entrance");
  const hasVerifiedRamp = rampFused.hasClaims && rampFused.score >= 0.15;
  const hasVerifiedAltEntrance =
    altEntranceFused.hasClaims && altEntranceFused.score >= 0.15;

  const aspectEvaluations: AspectEvaluation[] = [];
  const criticalBlockers: AspectKey[] = [];
  const mustBlockers: AspectKey[] = [];

  let weightedEvidenceSum = 0;
  let totalWeight = 0;

  for (const item of requirements.items) {
    const claims = claimsByAspect.get(item.aspect) ?? [];
    const fused = getFused(item.aspect);
    const status = determineAspectStatus(claims, fused.score);

    const tierWeight = TIER_WEIGHTS[item.tier];
    const durationMult =
      journey.stayDuration === "extended_3h_plus" &&
      DURATION_ESCALATED_ASPECTS.has(item.aspect)
        ? 1.4
        : 1.0;
    const weatherMult =
      journey.expectRainOrHeat && WEATHER_ESCALATED_ASPECTS.has(item.aspect)
        ? 1.3
        : 1.0;
    const weight = tierWeight * durationMult * weatherMult;

    let effectiveScore: number;
    if (fused.hasClaims) {
      effectiveScore = fused.score;
    } else {
      effectiveScore =
        item.tier === "critical_must" || item.tier === "must" ? -0.25 : 0.0;
    }

    let isUnresolvedBlocker = false;
    let mitigatedByAspect: AspectKey | undefined;

    if (status === "concern") {
      if (
        item.aspect === "entrance_steps" &&
        (hasVerifiedRamp || hasVerifiedAltEntrance)
      ) {
        mitigatedByAspect = hasVerifiedRamp ? "ramp" : "alt_entrance";
        isUnresolvedBlocker = false;
      } else if (item.tier === "critical_must") {
        isUnresolvedBlocker = true;
        criticalBlockers.push(item.aspect);
      } else if (item.tier === "must") {
        isUnresolvedBlocker = true;
        mustBlockers.push(item.aspect);
      }
    }

    weightedEvidenceSum += weight * effectiveScore;
    totalWeight += weight;

    aspectEvaluations.push({
      aspect: item.aspect,
      tier: item.tier,
      status,
      evidenceScore: Math.round(effectiveScore * 1000) / 1000,
      weight: Math.round(weight * 1000) / 1000,
      isUnresolvedBlocker,
      mitigatedByAspect,
      claims,
      summaryLine: buildAspectSummaryLine(
        item.aspect,
        status,
        claims.length,
        mitigatedByAspect
      ),
    });
  }

  // B. Venue compatibility subscore S_venue
  const rawVenueScore =
    totalWeight > 0 ? 50 + 50 * (weightedEvidenceSum / totalWeight) : 50;
  const venueScore = Math.round(clamp(0, 100, rawVenueScore));

  // C. Whole-journey subscore S_journey
  const aspectToSubscore = (aspect: AspectKey): number => {
    const f = getFused(aspect);
    return f.hasClaims ? clamp(0, 100, 50 + 50 * f.score) : 50;
  };

  const walkDistanceMeters =
    snapshot.walkingRoute?.distanceMeters ??
    snapshot.nearestStation?.distanceMeters ??
    (journey.transportMode === "walking_mobility_aid" &&
    typeof journey.originLat === "number" &&
    typeof journey.originLng === "number"
      ? haversineKm(
          journey.originLat,
          journey.originLng,
          snapshot.lat,
          snapshot.lng
        ) * 1250
      : null);

  const sWalk = computeWalkScore(
    walkDistanceMeters,
    requirements.hasMobilityOrStaminaNeed
  );
  const sDropoff = aspectToSubscore("parking_dropoff");
  const sLift = aspectToSubscore("building_lift");
  const sStationLift = aspectToSubscore("station_lift");
  const sShelter = aspectToSubscore("walk_shelter");

  const estTravelMins = estimateTotalTravelMins(
    snapshot,
    journey,
    requirements.hasMobilityOrStaminaNeed
  );
  const sTravelTime =
    estTravelMins <= journey.maxTravelMins
      ? 100
      : Math.max(10, 100 - 2.5 * (estTravelMins - journey.maxTravelMins));

  let rawJourneyScore: number;
  switch (journey.transportMode) {
    case "car_wheelchair":
      rawJourneyScore =
        0.4 * sDropoff + 0.3 * sLift + 0.15 * sShelter + 0.15 * sTravelTime;
      break;
    case "car_standard":
      rawJourneyScore =
        0.35 * sDropoff + 0.25 * sLift + 0.2 * sShelter + 0.2 * sTravelTime;
      break;
    case "taxi_grab":
      rawJourneyScore = 0.45 * sDropoff + 0.3 * sShelter + 0.25 * sTravelTime;
      break;
    case "mrt_bus":
      rawJourneyScore =
        0.4 * sWalk +
        0.25 * sStationLift +
        0.2 * sShelter +
        0.15 * sTravelTime;
      break;
    case "walking_mobility_aid":
      rawJourneyScore = 0.55 * sWalk + 0.25 * sShelter + 0.2 * sTravelTime;
      break;
  }
  const journeyScore = Math.round(clamp(0, 100, rawJourneyScore));

  // D. Budget fit subscore S_budget
  const { budgetScore: rawBudgetScore, estimatedCostPerPersonSgd } =
    computeBudgetScore(snapshot, journey);
  const budgetScore = Math.round(clamp(0, 100, rawBudgetScore));

  // E. Evidence confidence subscore S_evidence
  const { evidenceScore: rawEvidenceScore, coverageRatio } =
    computeEvidenceScore(
      requirements,
      claimsByAspect,
      verifiedClaims,
      referenceUtc
    );
  const evidenceScore = Math.round(clamp(0, 100, rawEvidenceScore));

  // A. Blocker gate multiplier G_blocker
  const rawBlockerMultiplier = Math.max(
    0.25,
    Math.pow(0.45, criticalBlockers.length) *
      Math.pow(0.82, mustBlockers.length)
  );
  const blockerMultiplier = Math.round(rawBlockerMultiplier * 1000) / 1000;

  // Composite score
  const weightedComposite = clamp(
    0,
    100,
    0.55 * rawVenueScore +
      0.25 * rawJourneyScore +
      0.1 * rawBudgetScore +
      0.1 * rawEvidenceScore
  );
  const totalScore = Math.round(
    clamp(0, 100, weightedComposite * rawBlockerMultiplier)
  );

  // Verdict code
  let verdict: VerdictCode;
  if (criticalBlockers.length > 0) {
    verdict = "evidence_flags_blockers";
  } else if (
    requirements.items.length > 0 &&
    (verifiedClaims.length === 0 || coverageRatio < 0.35)
  ) {
    verdict = "insufficient_evidence";
  } else if (mustBlockers.length > 0 || totalScore < 72) {
    verdict = "workable_with_tweaks";
  } else {
    verdict = "evidence_matches";
  }

  // Plain, clean explanation lines (zero banned UI words)
  const explanationLines: string[] = [];
  if (criticalBlockers.length > 0) {
    const labels = criticalBlockers.map((k) => ASPECT_META[k].label).join(", ");
    explanationLines.push(
      `Key barriers flagged (${labels}), reducing the overall score (×${blockerMultiplier}).`
    );
  }
  if (mustBlockers.length > 0) {
    const labels = mustBlockers.map((k) => ASPECT_META[k].label).join(", ");
    explanationLines.push(`Snags noted for ${labels}.`);
  }
  if (
    (journey.transportMode === "mrt_bus" ||
      journey.transportMode === "walking_mobility_aid") &&
    walkDistanceMeters !== null
  ) {
    explanationLines.push(
      `About a ${Math.round(walkDistanceMeters)}m walk from the station (~${Math.round(estTravelMins)} mins door-to-door).`
    );
  } else {
    explanationLines.push(
      `Around ${Math.round(estTravelMins)} mins to get there (your cap is ${journey.maxTravelMins} mins).`
    );
  }
  if (estimatedCostPerPersonSgd !== null && journey.budgetPerPersonSgd) {
    explanationLines.push(
      `Around S$${estimatedCostPerPersonSgd}/pax against your S$${journey.budgetPerPersonSgd}/pax budget.`
    );
  }
  const coveredReqCount = aspectEvaluations.filter(
    (a) => a.status !== "unknown"
  ).length;
  explanationLines.push(
    `Verified details cover ${coveredReqCount} of ${requirements.items.length} needs from ${verifiedClaims.length} ${verifiedClaims.length === 1 ? "source" : "sources"}.`
  );

  const communityEvidenceCount = verifiedClaims.filter(
    (c) =>
      c.fromCommunityCache ||
      c.sourceType === "community_verified_media" ||
      c.sourceType === "community_text"
  ).length;

  const breakdown: ScoreBreakdown = {
    venueScore,
    journeyScore,
    budgetScore,
    evidenceScore,
    blockerMultiplier,
    totalScore,
    criticalBlockers,
    mustBlockers,
    estimatedCostPerPersonSgd,
    explanationLines,
  };

  return {
    placeId: snapshot.placeId,
    venue: snapshot,
    requirements,
    journey,
    verdict,
    verdictLabel: VERDICT_COPY[verdict].label,
    breakdown,
    aspectEvaluations,
    verifiedClaims,
    rejectedClaims,
    fixes: [],
    communityEvidenceCount,
    evaluatedAtUtc: referenceUtc,
  };
}

export const scoreVenue = evaluateVenue;
