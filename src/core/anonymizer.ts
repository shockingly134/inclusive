import type {
  AnonymousRequirementSet,
  AspectKey,
  GroupMember,
  RequirementItem,
  RequirementTier,
} from "./types";
import { ASPECT_KEYS } from "./types";

const VALID_ASPECT_SET = new Set<string>(ASPECT_KEYS);

const TIER_PRIORITY: Record<RequirementTier, number> = {
  prefer: 1,
  must: 2,
  critical_must: 3,
};

const MOBILITY_OR_STAMINA_ASPECTS = new Set<AspectKey>([
  "entrance_steps",
  "ramp",
  "alt_entrance",
  "building_lift",
  "station_lift",
  "toilet_accessible",
  "aisle_space",
  "seating",
  "walk_shelter",
]);

/**
 * Pure, runtime-agnostic deterministic 128-bit hex hash (works in browser and Node).
 */
export function deterministicHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (ch * 31 + i), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (ch + 0x9e3779b9), 0x27d4eb2f) >>> 0;
  }

  return [h1, h2, h3, h4]
    .map((n) => n.toString(16).padStart(8, "0"))
    .join("");
}

export function inferAgePracticalNeeds(age?: number | null): RequirementItem[] {
  if (age === null || age === undefined || !Number.isFinite(age) || age < 0) {
    return [];
  }

  if (age >= 72) {
    return [
      { aspect: "seating", tier: "prefer" },
      { aspect: "walk_shelter", tier: "prefer" },
    ];
  }

  if (age <= 4) {
    return [
      { aspect: "baby_changing", tier: "prefer" },
      { aspect: "ramp", tier: "prefer" },
    ];
  }

  return [];
}

export function mergeMembersToAnonymousRequirements(
  members: GroupMember[],
  extraRequirements: RequirementItem[] = []
): AnonymousRequirementSet {
  const merged = new Map<AspectKey, RequirementTier>();

  const addItem = (item: RequirementItem): void => {
    if (!VALID_ASPECT_SET.has(item.aspect)) return;
    const current = merged.get(item.aspect);
    if (!current || TIER_PRIORITY[item.tier] > TIER_PRIORITY[current]) {
      merged.set(item.aspect, item.tier);
    }
  };

  for (const member of members) {
    for (const req of member.parsedRequirements ?? []) {
      addItem(req);
    }
    for (const ageReq of inferAgePracticalNeeds(member.age)) {
      addItem(ageReq);
    }
  }

  for (const extra of extraRequirements) {
    addItem(extra);
  }

  // Strictly omit names, ages, IDs, groupId, rawNote, and freeform personal reasons
  const items: RequirementItem[] = Array.from(merged.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([aspect, tier]) => ({ aspect, tier }));

  const hasMobilityOrStaminaNeed = items.some((item) =>
    MOBILITY_OR_STAMINA_ASPECTS.has(item.aspect)
  );

  const canonical = items.map((i) => `${i.aspect}:${i.tier}`).join("|");
  const requirementHash = deterministicHashHex(`v1:${canonical}`);

  return {
    items,
    hasMobilityOrStaminaNeed,
    requirementHash,
    memberCount: members.length,
  };
}

export function getActiveAspects(set: AnonymousRequirementSet): AspectKey[] {
  return set.items.map((item) => item.aspect);
}
