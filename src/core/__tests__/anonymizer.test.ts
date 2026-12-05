import { describe, expect, it } from "vitest";
import type { GroupMember, RequirementItem } from "../types";
import {
  getActiveAspects,
  inferAgePracticalNeeds,
  mergeMembersToAnonymousRequirements,
} from "../anonymizer";

function makeMember(overrides: Partial<GroupMember>): GroupMember {
  return {
    id: "mem-1",
    groupId: "grp-tan-family",
    name: "Ah Ma Mei Ling",
    age: 78,
    rawNote: "Uses walking frame after knee surgery, tires after 10 mins",
    parsedRequirements: [
      { aspect: "entrance_steps", tier: "must" },
      { aspect: "seating", tier: "must" },
    ],
    presetId: "older_adult_fatigue",
    updatedAtUtc: "2026-12-05T00:00:00.000Z",
    ...overrides,
  };
}

describe("anonymizer", () => {
  it("infers practical needs for older adults (>=72) and young children (<=4) without exposing age", () => {
    const elderNeeds = inferAgePracticalNeeds(72);
    expect(elderNeeds).toEqual([
      { aspect: "seating", tier: "prefer" },
      { aspect: "walk_shelter", tier: "prefer" },
    ]);
    expect(JSON.stringify(elderNeeds)).not.toContain("72");

    const toddlerNeeds = inferAgePracticalNeeds(4);
    expect(toddlerNeeds).toEqual([
      { aspect: "baby_changing", tier: "prefer" },
      { aspect: "ramp", tier: "prefer" },
    ]);
    expect(JSON.stringify(toddlerNeeds)).not.toContain("4");

    expect(inferAgePracticalNeeds(35)).toEqual([]);
    expect(inferAgePracticalNeeds(null)).toEqual([]);
    expect(inferAgePracticalNeeds(undefined)).toEqual([]);
  });

  it("merges member requirements with highest criticality tier winning (critical_must > must > prefer)", () => {
    const memberA = makeMember({
      id: "mem-a",
      name: "Wei Ming",
      age: 79,
      rawNote: "Private medical note about stroke recovery",
      parsedRequirements: [
        { aspect: "seating", tier: "prefer" },
        { aspect: "entrance_steps", tier: "must" },
      ],
    });
    const memberB = makeMember({
      id: "mem-b",
      name: "Priya",
      age: 3,
      rawNote: "Private stroller and toddler note",
      parsedRequirements: [
        { aspect: "entrance_steps", tier: "critical_must" },
        { aspect: "noise", tier: "must" },
      ],
    });
    const extra: RequirementItem[] = [
      { aspect: "seating", tier: "critical_must" },
      { aspect: "aircon", tier: "prefer" },
    ];

    const result = mergeMembersToAnonymousRequirements([memberA, memberB], extra);

    expect(result.memberCount).toBe(2);
    expect(result.hasMobilityOrStaminaNeed).toBe(true);

    const byAspect = new Map(result.items.map((item) => [item.aspect, item.tier]));
    expect(byAspect.get("entrance_steps")).toBe("critical_must");
    expect(byAspect.get("seating")).toBe("critical_must");
    expect(byAspect.get("walk_shelter")).toBe("prefer"); // from age 79
    expect(byAspect.get("baby_changing")).toBe("prefer"); // from age 3
    expect(byAspect.get("ramp")).toBe("prefer"); // from age 3
    expect(byAspect.get("noise")).toBe("must");
    expect(byAspect.get("aircon")).toBe("prefer");

    // Active aspects helper matches items
    expect(getActiveAspects(result)).toEqual(result.items.map((i) => i.aspect));
  });

  it("strictly strips all PII (names, ages, IDs, groupId, rawNote) from output", () => {
    const member = makeMember({
      id: "secret-member-id-999",
      groupId: "secret-group-tan",
      name: "Mdm Lim Siew Lan",
      age: 84,
      rawNote: "Lives at Blk 123 Toa Payoh, arthritis in left hip",
      parsedRequirements: [
        { aspect: "entrance_steps", tier: "critical_must" },
      ],
    });

    const result = mergeMembersToAnonymousRequirements([member]);
    const sameNeedsDifferentAge = mergeMembersToAnonymousRequirements([
      makeMember({ ...member, age: 72, name: "Someone Else", rawNote: "" }),
    ]);

    // Output has strictly the 4 anonymous keys and zero personal fields
    expect(Object.keys(result).sort()).toEqual([
      "hasMobilityOrStaminaNeed",
      "items",
      "memberCount",
      "requirementHash",
    ]);
    // Hash is identical regardless of name, exact age (72 vs 84), or raw note
    expect(result.requirementHash).toBe(sameNeedsDifferentAge.requirementHash);

    const serializedItems = JSON.stringify(result.items);
    expect(serializedItems).not.toContain("Mdm Lim");
    expect(serializedItems).not.toContain("Siew Lan");
    expect(serializedItems).not.toContain("84");
    expect(serializedItems).not.toContain("secret-member-id-999");
    expect(serializedItems).not.toContain("secret-group-tan");
    expect(serializedItems).not.toContain("Toa Payoh");
    expect(serializedItems).not.toContain("arthritis");
  });

  it("produces a deterministic order-independent requirementHash", () => {
    const m1 = makeMember({
      id: "1",
      name: "Alice",
      age: 40,
      parsedRequirements: [
        { aspect: "noise", tier: "critical_must" },
        { aspect: "quiet_corner", tier: "must" },
      ],
    });
    const m2 = makeMember({
      id: "2",
      name: "Bob",
      age: 40,
      parsedRequirements: [
        { aspect: "lighting_flashing", tier: "critical_must" },
      ],
    });

    const first = mergeMembersToAnonymousRequirements([m1, m2]);
    const reversed = mergeMembersToAnonymousRequirements([m2, m1]);

    expect(first.requirementHash).toBe(reversed.requirementHash);
    expect(first.requirementHash).toMatch(/^[a-f0-9]{16,}$/);
    expect(first.hasMobilityOrStaminaNeed).toBe(false);
  });
});
