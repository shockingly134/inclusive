// Browser-only IndexedDB storage for InclusiWE private family/community data.
// Privacy Invariant: FamilyGroup, GroupMember (names, ages, personal notes),
// and PrivacyLedgerEntry stay strictly inside the user's browser IndexedDB.

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  FamilyGroup,
  GroupMember,
  PrivacyLedgerEntry,
} from "@/core/types";

const DB_NAME = "inclusiwe-private-db";
const DB_VERSION = 1;

const DEFAULT_GROUP_ID = "group-default-family-friends";
const DEFAULT_GROUP_NAME = "My Family & Friends";

interface InclusiwePrivateDbSchema extends DBSchema {
  groups: {
    key: string;
    value: FamilyGroup;
  };
  members: {
    key: string;
    value: GroupMember;
    indexes: {
      "by-group": string;
    };
  };
  ledger: {
    key: string;
    value: PrivacyLedgerEntry;
    indexes: {
      "by-timestamp": string;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<InclusiwePrivateDbSchema>> | null = null;

function isIndexedDbAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.indexedDB !== "undefined" &&
    window.indexedDB !== null
  );
}

async function getDb(): Promise<IDBPDatabase<InclusiwePrivateDbSchema> | null> {
  if (!isIndexedDbAvailable()) {
    return null;
  }

  if (!dbPromise) {
    dbPromise = openDB<InclusiwePrivateDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("groups")) {
          db.createObjectStore("groups", { keyPath: "id" });
        }

        if (!db.objectStoreNames.contains("members")) {
          const memberStore = db.createObjectStore("members", {
            keyPath: "id",
          });
          memberStore.createIndex("by-group", "groupId");
        }

        if (!db.objectStoreNames.contains("ledger")) {
          const ledgerStore = db.createObjectStore("ledger", { keyPath: "id" });
          ledgerStore.createIndex("by-timestamp", "timestampUtc");
        }
      },
      terminated() {
        dbPromise = null;
      },
    });
  }

  try {
    return await dbPromise;
  } catch {
    dbPromise = null;
    return null;
  }
}

export async function listGroups(): Promise<FamilyGroup[]> {
  const db = await getDb();
  if (!db) return [];
  const groups = await db.getAll("groups");
  return groups.sort((a, b) => a.createdAtUtc.localeCompare(b.createdAtUtc));
}

export async function saveGroup(group: FamilyGroup): Promise<FamilyGroup> {
  const db = await getDb();
  if (!db) return group;
  await db.put("groups", group);
  return group;
}

export async function deleteGroup(groupId: string): Promise<void> {
  const db = await getDb();
  if (!db) return;

  const tx = db.transaction(["groups", "members"], "readwrite");
  await tx.objectStore("groups").delete(groupId);

  const memberStore = tx.objectStore("members");
  const memberIndex = memberStore.index("by-group");
  let cursor = await memberIndex.openCursor(groupId);
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }

  await tx.done;
}

export async function listMembers(groupId?: string): Promise<GroupMember[]> {
  const db = await getDb();
  if (!db) return [];

  const members = groupId
    ? await db.getAllFromIndex("members", "by-group", groupId)
    : await db.getAll("members");

  return members.sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveMember(member: GroupMember): Promise<GroupMember> {
  const db = await getDb();
  if (!db) return member;
  await db.put("members", member);
  return member;
}

export async function deleteMember(memberId: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete("members", memberId);
}

export const DEMO_GROUP_TAN_ID = "demo-group-tan";
export const DEMO_GROUP_CREW_ID = "demo-group-crew";

export interface SeedDemoCommunityResult {
  groups: FamilyGroup[];
  members: GroupMember[];
  defaultGroupId: string;
  defaultSelectedIds: string[];
}

function buildDemoCommunityRecords(nowUtc: string): {
  groups: FamilyGroup[];
  members: GroupMember[];
} {
  const groups: FamilyGroup[] = [
    {
      id: DEMO_GROUP_TAN_ID,
      name: "Tan Family",
      description: "Multi-generation family outings around Singapore.",
      createdAtUtc: nowUtc,
      updatedAtUtc: nowUtc,
    },
    {
      id: DEMO_GROUP_CREW_ID,
      name: "Weekend Crew",
      description: "Friends meeting up for meals, cafes, and exhibitions.",
      createdAtUtc: nowUtc,
      updatedAtUtc: nowUtc,
    },
  ];

  const members: GroupMember[] = [
    {
      id: "demo-member-ahma",
      groupId: DEMO_GROUP_TAN_ID,
      name: "Ah Ma",
      age: 79,
      presetId: "older_adult_fatigue",
      rawNote:
        "Uses a walking frame, tires after short walks, needs sturdy chairs and sheltered drop-off.",
      parsedRequirements: [
        { aspect: "entrance_steps", tier: "must" },
        { aspect: "seating", tier: "critical_must" },
        { aspect: "queue", tier: "must" },
        { aspect: "toilet_accessible", tier: "must" },
        { aspect: "walk_shelter", tier: "must" },
        { aspect: "aircon", tier: "prefer" },
      ],
      updatedAtUtc: nowUtc,
    },
    {
      id: "demo-member-lucas",
      groupId: DEMO_GROUP_TAN_ID,
      name: "Lucas",
      age: 9,
      presetId: "sensory_neurodivergent",
      rawNote:
        "Loud music, crowds, and flashing lights get overwhelming fast. A quieter corner booth helps.",
      parsedRequirements: [
        { aspect: "noise", tier: "critical_must" },
        { aspect: "lighting_flashing", tier: "critical_must" },
        { aspect: "quiet_corner", tier: "must" },
        { aspect: "crowding", tier: "must" },
        { aspect: "lighting_level", tier: "prefer" },
      ],
      updatedAtUtc: nowUtc,
    },
    {
      id: "demo-member-arjun",
      groupId: DEMO_GROUP_CREW_ID,
      name: "Arjun",
      age: 29,
      presetId: "wheelchair_power",
      rawNote:
        "Uses a powered chair. Needs step-free entry, working lifts, wide aisles, and a grab-bar restroom.",
      parsedRequirements: [
        { aspect: "entrance_steps", tier: "critical_must" },
        { aspect: "ramp", tier: "must" },
        { aspect: "building_lift", tier: "critical_must" },
        { aspect: "station_lift", tier: "must" },
        { aspect: "toilet_accessible", tier: "critical_must" },
        { aspect: "aisle_space", tier: "critical_must" },
        { aspect: "parking_dropoff", tier: "prefer" },
      ],
      updatedAtUtc: nowUtc,
    },
    {
      id: "demo-member-siti",
      groupId: DEMO_GROUP_CREW_ID,
      name: "Siti",
      age: 34,
      presetId: "hearing_low_vision",
      rawNote:
        "Uses hearing aids; loud speakers drown out conversation. Even, glare-free lighting helps.",
      parsedRequirements: [
        { aspect: "noise", tier: "critical_must" },
        { aspect: "lighting_level", tier: "critical_must" },
        { aspect: "lighting_flashing", tier: "critical_must" },
        { aspect: "entrance_steps", tier: "must" },
        { aspect: "seating", tier: "prefer" },
        { aspect: "aisle_space", tier: "prefer" },
      ],
      updatedAtUtc: nowUtc,
    },
  ];

  return { groups, members };
}

/**
 * Idempotently upserts 2 Singapore demo communities ("Tan Family", "Weekend Crew")
 * and 4 demo people (Ah Ma, Lucas, Arjun, Siti) in browser IndexedDB without
 * overwriting any other user-created groups or members.
 */
export async function seedDemoCommunity(): Promise<SeedDemoCommunityResult> {
  const nowUtc = new Date().toISOString();
  const demo = buildDemoCommunityRecords(nowUtc);
  const defaultSelectedIds = ["demo-member-ahma", "demo-member-lucas"];

  const db = await getDb();
  if (!db) {
    return {
      groups: demo.groups,
      members: demo.members,
      defaultGroupId: DEMO_GROUP_TAN_ID,
      defaultSelectedIds,
    };
  }

  const tx = db.transaction(["groups", "members"], "readwrite");
  const groupStore = tx.objectStore("groups");
  const memberStore = tx.objectStore("members");

  for (const group of demo.groups) {
    await groupStore.put(group);
  }
  for (const member of demo.members) {
    await memberStore.put(member);
  }
  await tx.done;

  const [allGroups, allMembers] = await Promise.all([
    listGroups(),
    listMembers(),
  ]);

  return {
    groups: allGroups,
    members: allMembers,
    defaultGroupId: DEMO_GROUP_TAN_ID,
    defaultSelectedIds,
  };
}

/**
 * Ensures initial community data exists in IndexedDB. On a completely empty
 * browser (zero groups AND zero members), auto-seeds the Singapore demo
 * community; if the user already has data, leaves it untouched.
 */
export async function ensureSeededDefaultGroup(): Promise<FamilyGroup> {
  const nowUtc = new Date().toISOString();
  const fallbackStarter: FamilyGroup = {
    id: DEFAULT_GROUP_ID,
    name: DEFAULT_GROUP_NAME,
    description:
      "Private on-device group for outings. Add people or pick presets, all saved locally in your browser.",
    createdAtUtc: nowUtc,
    updatedAtUtc: nowUtc,
  };

  const db = await getDb();
  if (!db) {
    return fallbackStarter;
  }

  const [existingGroups, existingMembers] = await Promise.all([
    db.getAll("groups"),
    db.getAll("members"),
  ]);

  if (existingGroups.length === 0 && existingMembers.length === 0) {
    const seeded = await seedDemoCommunity();
    const tanGroup = seeded.groups.find((g) => g.id === DEMO_GROUP_TAN_ID);
    return tanGroup ?? seeded.groups[0] ?? fallbackStarter;
  }

  if (existingGroups.length > 0) {
    const sorted = existingGroups.sort((a, b) =>
      a.createdAtUtc.localeCompare(b.createdAtUtc),
    );
    return sorted[0];
  }

  await db.put("groups", fallbackStarter);
  return fallbackStarter;
}

export async function appendLedgerEntry(
  entry: PrivacyLedgerEntry,
): Promise<PrivacyLedgerEntry> {
  const db = await getDb();
  if (!db) return entry;
  await db.put("ledger", entry);
  return entry;
}

export async function listLedgerEntries(
  limit?: number,
): Promise<PrivacyLedgerEntry[]> {
  const db = await getDb();
  if (!db) return [];

  const entries = await db.getAll("ledger");
  entries.sort((a, b) => b.timestampUtc.localeCompare(a.timestampUtc));

  if (typeof limit === "number" && limit >= 0) {
    return entries.slice(0, limit);
  }
  return entries;
}

export async function clearLedger(): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.clear("ledger");
}
