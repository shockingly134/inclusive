"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Armchair,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Footprints,
  Heart,
  HeartHandshake,
  Lock,
  Mic,
  MicOff,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  VolumeX,
  X,
} from "lucide-react";
import { BottomSheet } from "@/components/BottomSheet";
import {
  ASPECT_KEYS,
  ASPECT_META,
  DISABILITY_PRESETS,
  type AnonymousRequirementSet,
  type AspectKey,
  type FamilyGroup,
  type GroupMember,
  type RequirementItem,
  type RequirementTier,
} from "@/core";

export interface FamilyTabProps {
  groups: FamilyGroup[];
  activeGroupId: string;
  members: GroupMember[];
  selectedMemberIds: string[];
  onSelectGroup: (id: string) => void;
  onCreateGroup: (name: string) => void;
  onSaveMember: (member: GroupMember) => void;
  onDeleteMember: (id: string) => void;
  onToggleMember: (id: string) => void;
  anonymousPreview: AnonymousRequirementSet;
  nanoStatus: "available" | "downloadable" | "unavailable";
  onParseNoteOnDevice?: (input: {
    rawNote: string;
    age: number | null;
  }) => Promise<{ requirements: RequirementItem[]; inferenceSource: "on_device" }>;
  onProceedToPlans?: () => void;
  onLoadDemoCommunity?: () => void | Promise<void>;
}

type MemberFilter = "all" | "joining" | "needs_set";

const PRESET_CARDS: Array<{
  id: string;
  title: string;
  subtitle: string;
}> = [
  {
    id: "wheelchair_power",
    title: "Wheelchair",
    subtitle: "Step-free & lifts",
  },
  {
    id: "older_adult_fatigue",
    title: "Mobility & rest",
    subtitle: "Seating & short walks",
  },
  {
    id: "sensory_neurodivergent",
    title: "Sensory & calm",
    subtitle: "Low noise & calm",
  },
  {
    id: "hearing_low_vision",
    title: "Hearing & vision",
    subtitle: "Clear light & speech",
  },
];

const TIER_META: Record<
  RequirementTier,
  { label: string; badgeClasses: string }
> = {
  critical_must: {
    label: "Critical",
    badgeClasses:
      "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]",
  },
  must: {
    label: "Must",
    badgeClasses:
      "border-[var(--iw-warn-border)] bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)]",
  },
  prefer: {
    label: "Prefer",
    badgeClasses:
      "border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]",
  },
};

const NEED_CATEGORIES: Array<{ label: string; aspects: AspectKey[] }> = [
  {
    label: "Entry & lifts",
    aspects: [
      "entrance_steps",
      "ramp",
      "alt_entrance",
      "building_lift",
      "station_lift",
      "aisle_space",
    ],
  },
  {
    label: "Restrooms & seating",
    aspects: [
      "toilet_accessible",
      "toilet_any",
      "seating",
      "queue",
      "baby_changing",
      "nursing_room",
    ],
  },
  {
    label: "Sound, light & weather",
    aspects: [
      "noise",
      "crowding",
      "quiet_corner",
      "lighting_level",
      "lighting_flashing",
      "walk_shelter",
      "aircon",
      "parking_dropoff",
    ],
  },
];

const GROUP_AVATAR_COLORS = [
  "bg-[var(--iw-brand)] text-[var(--iw-brand-ink)]",
  "bg-[#8B3D48] text-white",
  "bg-[var(--iw-ok)] text-white",
  "bg-[var(--iw-cloud)] text-white",
];

const MEMBER_AVATAR_PALETTES = [
  "bg-[#0B5D66] text-white",
  "bg-[#8B3D48] text-white",
  "bg-[#0E6844] text-white",
  "bg-[#8A5200] text-white",
  "bg-[#1D469E] text-white",
];

function getCommunityIcon(index: number) {
  const icons = [HeartHandshake, Users, Sparkles];
  return icons[index % icons.length];
}

function getMemberBadgeIcon(member: GroupMember) {
  const preset = member.presetId;
  const aspects = new Set(member.parsedRequirements.map((r) => r.aspect));
  if (
    preset === "wheelchair_power" ||
    aspects.has("entrance_steps") ||
    aspects.has("building_lift") ||
    aspects.has("aisle_space")
  ) {
    return {
      Icon: Footprints,
      bg: "bg-[var(--iw-brand)] text-white",
    };
  }
  if (
    preset === "older_adult_fatigue" ||
    aspects.has("seating") ||
    aspects.has("queue")
  ) {
    return {
      Icon: Armchair,
      bg: "bg-[var(--iw-warn)] text-white",
    };
  }
  if (
    preset === "sensory_neurodivergent" ||
    aspects.has("noise") ||
    aspects.has("quiet_corner") ||
    aspects.has("crowding")
  ) {
    return {
      Icon: VolumeX,
      bg: "bg-[var(--iw-ok)] text-white",
    };
  }
  if (
    preset === "hearing_low_vision" ||
    aspects.has("lighting_level") ||
    aspects.has("lighting_flashing")
  ) {
    return {
      Icon: Eye,
      bg: "bg-[var(--iw-cloud)] text-white",
    };
  }
  return {
    Icon: Heart,
    bg: "bg-[#8B3D48] text-white",
  };
}

function getNeedChipIcon(aspect: AspectKey) {
  if (
    aspect === "entrance_steps" ||
    aspect === "ramp" ||
    aspect === "alt_entrance" ||
    aspect === "building_lift" ||
    aspect === "station_lift" ||
    aspect === "aisle_space"
  ) {
    return Footprints;
  }
  if (aspect === "seating" || aspect === "queue") {
    return Armchair;
  }
  if (
    aspect === "noise" ||
    aspect === "quiet_corner" ||
    aspect === "crowding"
  ) {
    return VolumeX;
  }
  if (aspect === "lighting_level" || aspect === "lighting_flashing") {
    return Eye;
  }
  return Heart;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult:
    | ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function nextCycleTier(tier: RequirementTier): RequirementTier {
  if (tier === "must") return "prefer";
  if (tier === "prefer") return "critical_must";
  return "must";
}

function inferNeedsFromLocalKeywords(
  note: string,
  age: number | null,
): RequirementItem[] {
  const lower = note.toLowerCase();
  const map = new Map<AspectKey, RequirementTier>();
  const rank: Record<RequirementTier, number> = {
    critical_must: 3,
    must: 2,
    prefer: 1,
  };
  const add = (aspect: AspectKey, tier: RequirementTier) => {
    const prev = map.get(aspect);
    if (!prev || rank[tier] > rank[prev]) {
      map.set(aspect, tier);
    }
  };

  if (/\b(wheelchair|power\s*chair|motorised|motorized|scooter)\b/.test(lower)) {
    add("entrance_steps", "critical_must");
    add("ramp", "must");
    add("building_lift", "critical_must");
    add("aisle_space", "critical_must");
    add("toilet_accessible", "critical_must");
  }
  if (/\b(step|stairs|kerb|ramp|lift|elevator)\b/.test(lower)) {
    add("entrance_steps", "critical_must");
    add("ramp", "must");
    add("building_lift", "must");
  }
  if (/\b(quiet|noise|loud|sound|calm|sensory|autis|overload|crowd)\b/.test(lower)) {
    add("noise", "critical_must");
    add("quiet_corner", "must");
    add("crowding", "must");
  }
  if (/\b(tired|fatigue|walking frame|walker|cane|stamina|seat|sit|rest|queue|stand)\b/.test(lower)) {
    add("seating", "critical_must");
    add("queue", "must");
    add("walk_shelter", "must");
    add("entrance_steps", "must");
  }
  if (/\b(toilet|restroom|washroom|grab bar|bathroom)\b/.test(lower)) {
    add("toilet_accessible", "critical_must");
  }
  if (/\b(flash|strobe|bright|glare|light|vision|low vision|hearing|deaf)\b/.test(lower)) {
    add("lighting_flashing", "critical_must");
    add("lighting_level", "must");
    add("noise", "must");
  }
  if (/\b(rain|heat|hot|sun|shelter|aircon|air-con|drop-off|dropoff|car)\b/.test(lower)) {
    add("walk_shelter", "must");
    add("aircon", "prefer");
    add("parking_dropoff", "prefer");
  }
  if (/\b(halal)\b/.test(lower)) {
    add("food_halal", "must");
  }
  if (/\b(vegetarian|vegan)\b/.test(lower)) {
    add("food_vegetarian", "must");
  }
  if (age !== null && age >= 72) {
    add("seating", "must");
    add("walk_shelter", "prefer");
  }
  if (age !== null && age <= 4) {
    add("baby_changing", "prefer");
    add("ramp", "prefer");
  }

  return Array.from(map.entries()).map(([aspect, tier]) => ({ aspect, tier }));
}

export function FamilyTab({
  groups,
  activeGroupId,
  members,
  selectedMemberIds,
  onSelectGroup,
  onCreateGroup,
  onSaveMember,
  onDeleteMember,
  onToggleMember,
  anonymousPreview,
  nanoStatus: _nanoStatus,
  onParseNoteOnDevice: _onParseNoteOnDevice,
  onProceedToPlans,
  onLoadDemoCommunity,
}: FamilyTabProps) {
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [memberFilter, setMemberFilter] = useState<MemberFilter>("all");
  const [outboundExpanded, setOutboundExpanded] = useState(false);
  const [armedCardDeleteId, setArmedCardDeleteId] = useState<string | null>(
    null,
  );

  // New group sheet state
  const [groupSheetOpen, setGroupSheetOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [groupNameError, setGroupNameError] = useState<string | null>(null);
  const groupInputRef = useRef<HTMLInputElement | null>(null);

  // Member editor sheet state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberName, setMemberName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [memberAge, setMemberAge] = useState("");
  const [memberPresetId, setMemberPresetId] = useState<string | null>(null);
  const [memberRawNote, setMemberRawNote] = useState("");
  const [memberRequirements, setMemberRequirements] = useState<
    RequirementItem[]
  >([]);
  const [showNeedPicker, setShowNeedPicker] = useState(false);
  const [confirmDeleteArmed, setConfirmDeleteArmed] = useState(false);

  // Local voice & quick keyword suggest state
  const [isListeningLocal, setIsListeningLocal] = useState(false);
  const [noteHint, setNoteHint] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const groupMembers = useMemo(
    () => members.filter((m) => m.groupId === activeGroupId),
    [members, activeGroupId],
  );

  const filteredMembers = useMemo(() => {
    if (groupMembers.length < 3) return groupMembers;
    const q = searchQuery.trim().toLowerCase();
    return groupMembers.filter((m) => {
      if (memberFilter === "joining" && !selectedMemberIds.includes(m.id)) {
        return false;
      }
      if (memberFilter === "needs_set" && m.parsedRequirements.length === 0) {
        return false;
      }
      if (q && !m.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [groupMembers, memberFilter, searchQuery, selectedMemberIds]);

  const closeEditor = () => {
    if (isListeningLocal && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListeningLocal(false);
    }
    setEditorOpen(false);
    setConfirmDeleteArmed(false);
    setNameError(null);
  };

  const openCreateMember = () => {
    setEditingMemberId(null);
    setMemberName("");
    setNameError(null);
    setMemberAge("");
    setMemberPresetId(null);
    setMemberRawNote("");
    setMemberRequirements([]);
    setShowNeedPicker(false);
    setNoteHint(null);
    setConfirmDeleteArmed(false);
    setEditorOpen(true);
  };

  const openEditMember = (member: GroupMember) => {
    setEditingMemberId(member.id);
    setMemberName(member.name);
    setNameError(null);
    setMemberAge(member.age !== null ? String(member.age) : "");
    setMemberPresetId(member.presetId);
    setMemberRawNote(member.rawNote);
    setMemberRequirements(member.parsedRequirements.map((r) => ({ ...r })));
    setShowNeedPicker(false);
    setNoteHint(null);
    setConfirmDeleteArmed(false);
    setEditorOpen(true);
  };

  const handleCreateGroupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) {
      setGroupNameError("Enter a group name.");
      return;
    }
    onCreateGroup(trimmed);
    setNewGroupName("");
    setGroupNameError(null);
    setGroupSheetOpen(false);
  };

  const applyPreset = (presetId: string) => {
    const preset = DISABILITY_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (memberPresetId === presetId) {
      setMemberPresetId(null);
      setMemberRequirements([]);
      return;
    }
    setMemberPresetId(preset.id);
    setMemberRequirements(preset.requirements.map((item) => ({ ...item })));
    setNoteHint(null);
  };

  const cycleNeedTier = (aspect: AspectKey) => {
    setMemberRequirements((prev) =>
      prev.map((r) =>
        r.aspect === aspect ? { ...r, tier: nextCycleTier(r.tier) } : r,
      ),
    );
  };

  const removeRequirement = (aspect: AspectKey) => {
    setMemberRequirements((prev) => prev.filter((r) => r.aspect !== aspect));
  };

  const toggleAspectFromPicker = (aspect: AspectKey) => {
    setMemberRequirements((prev) => {
      const exists = prev.some((r) => r.aspect === aspect);
      if (exists) {
        return prev.filter((r) => r.aspect !== aspect);
      }
      return [...prev, { aspect, tier: "must" }];
    });
  };

  const toggleLocalVoiceDictation = () => {
    if (isListeningLocal && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListeningLocal(false);
      return;
    }

    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setNoteHint("Voice dictation is unavailable in this browser.");
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = "en-SG";
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      const chunks: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const item = event.results[i]?.[0]?.transcript;
        if (item) chunks.push(item.trim());
      }
      const transcript = chunks.join(" ").trim();
      if (transcript) {
        setMemberRawNote((prev) =>
          prev.trim() ? `${prev.trim()} ${transcript}` : transcript,
        );
        setNoteHint("Voice added locally.");
      }
    };

    recognition.onerror = () => {
      setIsListeningLocal(false);
      setNoteHint("Could not capture microphone audio.");
    };

    recognition.onend = () => {
      setIsListeningLocal(false);
    };

    recognitionRef.current = recognition;
    setNoteHint("Listening locally...");
    setIsListeningLocal(true);
    recognition.start();
  };

  const handleSuggestFromNote = () => {
    const parsedAge =
      memberAge.trim() === "" ? null : Number.parseInt(memberAge, 10);
    const validAge =
      parsedAge !== null && !Number.isNaN(parsedAge) && parsedAge >= 0
        ? parsedAge
        : null;

    const inferred = inferNeedsFromLocalKeywords(memberRawNote, validAge);
    if (inferred.length === 0) {
      setNoteHint(
        "No keywords matched yet. Pick a preset above or choose specific needs below.",
      );
      return;
    }

    setMemberRequirements((prev) => {
      const map = new Map<AspectKey, RequirementItem>();
      const rank: Record<RequirementTier, number> = {
        critical_must: 3,
        must: 2,
        prefer: 1,
      };
      for (const item of [...prev, ...inferred]) {
        const existing = map.get(item.aspect);
        if (!existing || rank[item.tier] > rank[existing.tier]) {
          map.set(item.aspect, item);
        }
      }
      return Array.from(map.values());
    });
    setNoteHint(`Added ${inferred.length} suggested needs locally.`);
  };

  const handleSaveMemberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = memberName.trim();
    if (!cleanName) {
      setNameError("Enter a name or nickname.");
      nameInputRef.current?.focus();
      return;
    }

    const parsedAge =
      memberAge.trim() === "" ? null : Number.parseInt(memberAge, 10);
    const validAge =
      parsedAge !== null && !Number.isNaN(parsedAge) && parsedAge >= 0
        ? Math.min(120, parsedAge)
        : null;

    const member: GroupMember = {
      id:
        editingMemberId ||
        (typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `member_${Date.now()}`),
      groupId: activeGroupId,
      name: cleanName,
      age: validAge,
      rawNote: memberRawNote.trim(),
      parsedRequirements: memberRequirements,
      presetId: memberPresetId,
      updatedAtUtc: new Date().toISOString(),
    };

    onSaveMember(member);
    closeEditor();
  };

  const handleDeleteClick = () => {
    if (!editingMemberId) return;
    if (!confirmDeleteArmed) {
      setConfirmDeleteArmed(true);
      return;
    }
    onDeleteMember(editingMemberId);
    closeEditor();
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Clean Header + Load Demo + Primary Teal "+ Add person" Pill */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[30px] leading-tight font-semibold tracking-tight text-[var(--iw-ink)]">
          Family
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          {onLoadDemoCommunity && members.length < 4 && (
            <button
              type="button"
              disabled={seedingDemo}
              onClick={async () => {
                setSeedingDemo(true);
                try {
                  await onLoadDemoCommunity();
                } finally {
                  setSeedingDemo(false);
                }
              }}
              className="editorial-outline-btn app-press inline-flex min-h-[44px] shrink-0 items-center gap-1.5 text-sm font-semibold disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{seedingDemo ? "Loading..." : "Load demo people"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={openCreateMember}
            className="app-press inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--iw-brand)] px-4 text-sm font-semibold text-[var(--iw-brand-ink)] shadow-xs hover:bg-[var(--iw-brand-hover)]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            <span>Add person</span>
          </button>
        </div>
      </header>

      {/* My Community Strip */}
      <section aria-label="My Community" className="space-y-2.5">
        <div className="flex items-center gap-2">
          <HeartHandshake
            className="h-4 w-4 text-[var(--iw-brand)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h2 className="text-[15px] font-semibold text-[var(--iw-ink)]">
            My Community
          </h2>
        </div>

        <div className="touch-rail -mx-4 px-4 pb-1 md:mx-0 md:px-0">
          {groups.map((group, index) => {
            const active = group.id === activeGroupId;
            const count = members.filter((m) => m.groupId === group.id).length;
            const avatarColor =
              GROUP_AVATAR_COLORS[index % GROUP_AVATAR_COLORS.length];
            const GroupIcon = getCommunityIcon(index);

            return (
              <button
                key={group.id}
                type="button"
                onClick={() => onSelectGroup(group.id)}
                aria-pressed={active}
                className={`touch-rail-item app-press flex w-[148px] shrink-0 flex-col items-start justify-between rounded-2xl border p-3.5 text-left ${
                  active
                    ? "border-[var(--iw-brand)] bg-[var(--iw-surface)] ring-1 ring-[var(--iw-brand)]"
                    : "border-[var(--iw-border)] bg-[var(--iw-surface)]"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full ${avatarColor}`}
                  >
                    <GroupIcon
                      className="h-4 w-4"
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  </span>
                  {active && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--iw-brand)] text-white">
                      <Check
                        className="h-3 w-3"
                        strokeWidth={2.5}
                        aria-hidden="true"
                      />
                    </span>
                  )}
                </div>
                <div className="mt-3 w-full">
                  <p className="truncate text-[14px] font-semibold text-[var(--iw-ink)]">
                    {group.name}
                  </p>
                  <p className="mt-0.5 font-mono text-[12px] text-[var(--iw-ink-muted)] tabular-nums">
                    {count} {count === 1 ? "person" : "people"}
                  </p>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setGroupNameError(null);
              setGroupSheetOpen(true);
            }}
            className="touch-rail-item app-press flex w-[132px] shrink-0 flex-col items-start justify-between rounded-2xl border border-dashed border-[var(--iw-border-strong)] bg-[var(--iw-surface)] p-3.5 text-left"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--iw-surface-alt)] text-[var(--iw-ink)]">
              <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </span>
            <div className="mt-3 w-full">
              <p className="text-[14px] font-semibold text-[var(--iw-ink)]">
                New
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--iw-ink-muted)]">
                Add group
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Search & Filters (shown only when >= 3 members in active group) */}
      {groupMembers.length >= 3 && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[var(--iw-ink-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people in this group"
              aria-label="Search people in this group"
              className="min-h-[44px] w-full rounded-full border border-[var(--iw-border)] bg-[var(--iw-surface-alt)] py-2 pr-4 pl-10 text-base text-[var(--iw-ink)] placeholder:text-[var(--iw-ink-muted)]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "all", label: "All" },
                { id: "joining", label: "Joining" },
                { id: "needs_set", label: "Needs set" },
              ] as const
            ).map((chip) => {
              const active = memberFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setMemberFilter(chip.id)}
                  aria-pressed={active}
                  className={`app-press min-h-[38px] rounded-full border px-3.5 text-[13px] font-semibold ${
                    active
                      ? "border-[var(--iw-ink)] bg-[var(--iw-ink)] text-[var(--iw-ink-inverse)]"
                      : "border-[var(--iw-border)] bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)]"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Member Rows */}
      <section aria-label="People in this group" className="space-y-3">
        {filteredMembers.length === 0 ? (
          <div className="rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)] p-7 text-center">
            <p className="text-[16px] font-semibold text-[var(--iw-ink)]">
              {groupMembers.length === 0
                ? "No one in this group yet"
                : "No matching people"}
            </p>
            <p className="mt-1 text-[13px] text-[var(--iw-ink-secondary)]">
              {groupMembers.length === 0
                ? "Add family or friends to check places around their needs."
                : "Try another name or clear your filter."}
            </p>
            {groupMembers.length === 0 && (
              <button
                type="button"
                onClick={openCreateMember}
                className="app-press mt-4 inline-flex min-h-[46px] items-center gap-1.5 rounded-full bg-[var(--iw-brand)] px-5 text-sm font-semibold text-[var(--iw-brand-ink)] hover:bg-[var(--iw-brand-hover)]"
              >
                <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                <span>Add person</span>
              </button>
            )}
          </div>
        ) : (
          <ul className="space-y-2.5">
            {filteredMembers.map((member, index) => {
              const joining = selectedMemberIds.includes(member.id);
              const needs = member.parsedRequirements;
              const visibleNeeds = needs.slice(0, 3);
              const extraCount = Math.max(0, needs.length - 3);
              const armedDelete = armedCardDeleteId === member.id;
              const avatarPalette =
                MEMBER_AVATAR_PALETTES[index % MEMBER_AVATAR_PALETTES.length];
              const badge = getMemberBadgeIcon(member);
              const BadgeIcon = badge.Icon;

              return (
                <li
                  key={member.id}
                  className="flex items-center gap-2 rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)] p-3.5"
                >
                  {/* Tapping row opens Edit sheet */}
                  <button
                    type="button"
                    onClick={() => openEditMember(member)}
                    className="app-press-surface flex min-w-0 flex-1 items-start gap-3 rounded-xl p-1 text-left"
                  >
                    <div aria-hidden="true" className="relative shrink-0">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold shadow-xs ${
                          joining
                            ? avatarPalette
                            : "bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)]"
                        }`}
                      >
                        {getInitials(member.name)}
                      </div>
                      <span
                        className={`absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--iw-surface)] ${badge.bg}`}
                      >
                        <BadgeIcon className="h-2.5 w-2.5" strokeWidth={2.2} />
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="truncate text-[15px] font-semibold text-[var(--iw-ink)]">
                          {member.name}
                        </span>
                        {member.age !== null && (
                          <span className="font-mono text-[12px] text-[var(--iw-ink-muted)] tabular-nums">
                            · {member.age}
                          </span>
                        )}
                      </div>

                      {needs.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {visibleNeeds.map((req) => {
                            const NeedIcon = getNeedChipIcon(req.aspect);
                            return (
                              <span
                                key={req.aspect}
                                className="inline-flex items-center gap-1 rounded-md bg-[var(--iw-surface-alt)] px-2 py-0.5 text-[11px] font-medium text-[var(--iw-ink-secondary)]"
                              >
                                <NeedIcon
                                  className="h-3 w-3 text-[var(--iw-brand)]"
                                  strokeWidth={1.85}
                                  aria-hidden="true"
                                />
                                <span>{ASPECT_META[req.aspect].label}</span>
                              </span>
                            );
                          })}
                          {extraCount > 0 && (
                            <span className="rounded-md bg-[var(--iw-surface-alt)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--iw-ink-muted)] tabular-nums">
                              +{extraCount} more
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="mt-0.5 text-[12px] text-[var(--iw-ink-muted)]">
                          Tap to add needs
                        </p>
                      )}
                    </div>
                  </button>

                  {/* Joining Toggle + Edit + Delete */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleMember(member.id)}
                      aria-pressed={joining}
                      aria-label={
                        joining
                          ? `${member.name} joining. Tap to exclude`
                          : `${member.name} off. Tap to include`
                      }
                      className={`app-press inline-flex min-h-[40px] min-w-[74px] items-center justify-center gap-1 rounded-full border px-3 text-xs font-semibold ${
                        joining
                          ? "border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]"
                          : "border-[var(--iw-border)] bg-[var(--iw-surface-alt)] text-[var(--iw-ink-muted)]"
                      }`}
                    >
                      {joining && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      )}
                      <span>{joining ? "Joining" : "Off"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditMember(member)}
                      aria-label={`Edit ${member.name}`}
                      className="app-press inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)] hover:border-[var(--iw-brand)] hover:text-[var(--iw-brand)]"
                    >
                      <Pencil
                        className="h-4 w-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!armedDelete) {
                          setArmedCardDeleteId(member.id);
                          return;
                        }
                        setArmedCardDeleteId(null);
                        onDeleteMember(member.id);
                      }}
                      onBlur={() => {
                        if (armedDelete) setArmedCardDeleteId(null);
                      }}
                      aria-label={
                        armedDelete
                          ? `Confirm delete ${member.name}`
                          : `Delete ${member.name}`
                      }
                      className={`app-press inline-flex h-10 items-center justify-center rounded-xl border px-2.5 text-xs font-semibold ${
                        armedDelete
                          ? "border-[var(--iw-danger)] bg-[var(--iw-danger)] text-white"
                          : "border-[var(--iw-border)] bg-[var(--iw-surface)] text-[var(--iw-danger-ink)]"
                      }`}
                    >
                      {armedDelete ? (
                        <span>Delete?</span>
                      ) : (
                        <Trash2
                          className="h-4 w-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Shared for search bar (shown only when >= 1 merged need active) */}
      {anonymousPreview.items.length >= 1 && (
        <section
          aria-label="Shared for search"
          className="rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)]"
        >
          <button
            type="button"
            onClick={() => setOutboundExpanded((prev) => !prev)}
            aria-expanded={outboundExpanded}
            className="app-press-surface flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
          >
            <div className="flex min-w-0 items-center gap-2">
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-[var(--iw-local)]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="truncate text-[13px] font-semibold text-[var(--iw-ink)]">
                Shared for search: {anonymousPreview.items.length} anonymous{" "}
                {anonymousPreview.items.length === 1 ? "need" : "needs"} · No
                names sent
              </span>
            </div>
            {outboundExpanded ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[var(--iw-ink-muted)]" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--iw-ink-muted)]" />
            )}
          </button>

          {outboundExpanded && (
            <div className="space-y-3 border-t border-[var(--iw-border)] px-4 py-3">
              <div className="flex flex-wrap gap-1.5">
                {anonymousPreview.items.map((item) => (
                  <span
                    key={item.aspect}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${TIER_META[item.tier].badgeClasses}`}
                  >
                    <span>{ASPECT_META[item.aspect].label}</span>
                    <span className="opacity-80">
                      · {TIER_META[item.tier].label}
                    </span>
                  </span>
                ))}
              </div>
              {onProceedToPlans && (
                <button
                  type="button"
                  onClick={onProceedToPlans}
                  className="app-press inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[var(--iw-brand)] px-4 text-xs font-semibold text-[var(--iw-brand-ink)]"
                >
                  <span>Check places with these needs</span>
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* New Group BottomSheet */}
      <BottomSheet
        open={groupSheetOpen}
        onClose={() => setGroupSheetOpen(false)}
        title="New group"
        subtitle="Saved only on this device"
        maxHeight="auto"
        initialFocusRef={groupInputRef}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setGroupSheetOpen(false)}
              className="app-press min-h-[46px] rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface)] px-4 text-sm font-semibold text-[var(--iw-ink-secondary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-group-form"
              className="app-press min-h-[46px] rounded-xl bg-[var(--iw-brand)] px-5 text-sm font-semibold text-[var(--iw-brand-ink)] hover:bg-[var(--iw-brand-hover)]"
            >
              Create
            </button>
          </div>
        }
      >
        <form
          id="create-group-form"
          noValidate
          onSubmit={handleCreateGroupSubmit}
          className="space-y-2.5"
        >
          <label
            htmlFor="new-group-name-sheet"
            className="block text-sm font-semibold text-[var(--iw-ink)]"
          >
            Group name
          </label>
          <input
            ref={groupInputRef}
            id="new-group-name-sheet"
            type="text"
            value={newGroupName}
            onChange={(e) => {
              setNewGroupName(e.target.value);
              if (groupNameError) setGroupNameError(null);
            }}
            placeholder="e.g. Tan Family or Weekend Crew"
            className="min-h-[48px] w-full rounded-xl border border-[var(--iw-border-strong)] bg-[var(--iw-surface)] px-3.5 text-base text-[var(--iw-ink)]"
          />
          {groupNameError && (
            <p className="text-xs font-semibold text-[var(--iw-danger-ink)]">
              {groupNameError}
            </p>
          )}
        </form>
      </BottomSheet>

      {/* Interactive Member Editor BottomSheet */}
      <BottomSheet
        open={editorOpen}
        onClose={closeEditor}
        title={editingMemberId ? "Edit person" : "Add person"}
        subtitle="Stays private on your device"
        maxHeight="tall"
        initialFocusRef={nameInputRef}
        footer={
          <div className="flex items-center justify-between gap-2">
            {editingMemberId ? (
              <button
                type="button"
                onClick={handleDeleteClick}
                className={`app-press inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold ${
                  confirmDeleteArmed
                    ? "border-[var(--iw-danger)] bg-[var(--iw-danger)] text-white"
                    : "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]"
                }`}
              >
                <Trash2
                  className="h-4 w-4"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  {confirmDeleteArmed ? "Confirm delete" : "Delete"}
                </span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeEditor}
                className="app-press min-h-[48px] rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface)] px-4 text-sm font-semibold text-[var(--iw-ink-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="member-editor-form"
                className="app-press min-h-[48px] rounded-xl bg-[var(--iw-brand)] px-5 text-sm font-semibold text-[var(--iw-brand-ink)] hover:bg-[var(--iw-brand-hover)]"
              >
                Save person
              </button>
            </div>
          </div>
        }
      >
        <form
          id="member-editor-form"
          noValidate
          onSubmit={handleSaveMemberSubmit}
          className="space-y-5"
        >
          {/* Name & Age */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label
                htmlFor="sheet-member-name"
                className="block text-sm font-semibold text-[var(--iw-ink)]"
              >
                Name
              </label>
              <input
                ref={nameInputRef}
                id="sheet-member-name"
                type="text"
                value={memberName}
                onChange={(e) => {
                  setMemberName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder="e.g. Ah Ma"
                className={`mt-1.5 min-h-[48px] w-full rounded-xl border bg-[var(--iw-surface)] px-3.5 text-base text-[var(--iw-ink)] ${
                  nameError
                    ? "border-[var(--iw-danger)]"
                    : "border-[var(--iw-border-strong)]"
                }`}
              />
              {nameError && (
                <p className="mt-1 text-xs font-semibold text-[var(--iw-danger-ink)]">
                  {nameError}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="sheet-member-age"
                className="block text-sm font-semibold text-[var(--iw-ink)]"
              >
                Age
              </label>
              <input
                id="sheet-member-age"
                type="number"
                min={0}
                max={120}
                value={memberAge}
                onChange={(e) => setMemberAge(e.target.value)}
                placeholder="78"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[var(--iw-border-strong)] bg-[var(--iw-surface)] px-3.5 font-mono text-base text-[var(--iw-ink)] tabular-nums"
              />
            </div>
          </div>

          {/* 2x2 Quick Presets Grid (zero ellipsis clipping) */}
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[var(--iw-ink)]">
              Quick presets
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {PRESET_CARDS.map((card) => {
                const active = memberPresetId === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => applyPreset(card.id)}
                    aria-pressed={active}
                    className={`app-press flex min-h-[62px] flex-col justify-center rounded-2xl border px-3.5 py-2.5 text-left ${
                      active
                        ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                        : "border-[var(--iw-border)] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[14px] font-semibold">
                        {card.title}
                      </span>
                      {active && (
                        <Check
                          className="h-4 w-4 shrink-0"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 text-[12px] text-[var(--iw-ink-secondary)]">
                      {card.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notes (optional) + Mic + Instant Keyword Suggest */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sheet-member-note"
                className="flex items-center gap-1.5 text-sm font-semibold text-[var(--iw-ink)]"
              >
                <Lock
                  className="h-3.5 w-3.5 text-[var(--iw-local)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Notes (optional)</span>
              </label>

              <div className="flex items-center gap-1.5">
                {memberRawNote.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={handleSuggestFromNote}
                    className="app-press inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[var(--iw-local-border)] bg-[var(--iw-local-soft)] px-2.5 text-xs font-semibold text-[var(--iw-local)]"
                  >
                    <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                    <span>Suggest from note</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleLocalVoiceDictation}
                  aria-label={
                    isListeningLocal ? "Stop voice dictation" : "Dictate note"
                  }
                  className={`app-press inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 text-xs font-semibold ${
                    isListeningLocal
                      ? "border-[var(--iw-danger)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]"
                      : "border-[var(--iw-border)] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                  }`}
                >
                  {isListeningLocal ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Mic
                        className="h-3.5 w-3.5 text-[var(--iw-brand)]"
                        strokeWidth={1.75}
                      />
                      <span>Mic</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <textarea
              id="sheet-member-note"
              rows={2}
              value={memberRawNote}
              onChange={(e) => setMemberRawNote(e.target.value)}
              placeholder="e.g. uses walking frame, prefers quiet corner"
              className="w-full rounded-xl border border-[var(--iw-border-strong)] bg-[var(--iw-surface)] p-3 text-base text-[var(--iw-ink)]"
            />

            {noteHint && (
              <p className="text-[12px] text-[var(--iw-ink-secondary)]">
                {noteHint}
              </p>
            )}
          </div>

          {/* Needs Section (Selected chips + Progressive Disclosure Picker) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[var(--iw-ink)]">
                Needs
              </p>
              <span className="font-mono text-xs text-[var(--iw-ink-muted)] tabular-nums">
                {memberRequirements.length} selected
              </span>
            </div>

            {memberRequirements.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {memberRequirements.map((req) => {
                  const meta = TIER_META[req.tier];
                  return (
                    <div
                      key={req.aspect}
                      className={`inline-flex min-h-[36px] items-center overflow-hidden rounded-full border text-xs font-semibold ${meta.badgeClasses}`}
                    >
                      <button
                        type="button"
                        onClick={() => cycleNeedTier(req.aspect)}
                        title="Tap to cycle priority (Must / Prefer / Critical)"
                        className="flex items-center gap-1.5 py-1 pr-1.5 pl-3"
                      >
                        <span>{ASPECT_META[req.aspect].label}</span>
                        <span className="opacity-80">· {meta.label}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRequirement(req.aspect)}
                        aria-label={`Remove ${ASPECT_META[req.aspect].label}`}
                        className="flex h-full items-center pr-2.5 pl-1 opacity-75 hover:opacity-100"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={2} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowNeedPicker((prev) => !prev)}
              aria-expanded={showNeedPicker}
              className="app-press inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[var(--iw-border-strong)] bg-[var(--iw-surface)] px-3.5 text-xs font-semibold text-[var(--iw-brand)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>
                {showNeedPicker
                  ? "Hide specific needs"
                  : "Choose specific needs"}
              </span>
            </button>

            {showNeedPicker && (
              <div className="space-y-3 rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface-alt)]/50 p-3.5">
                {NEED_CATEGORIES.map((cat) => (
                  <div key={cat.label} className="space-y-1.5">
                    <p className="text-[12px] font-semibold text-[var(--iw-ink-secondary)]">
                      {cat.label}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {cat.aspects
                        .filter((a) => ASPECT_KEYS.includes(a))
                        .map((aspect) => {
                          const active = memberRequirements.some(
                            (r) => r.aspect === aspect,
                          );
                          return (
                            <button
                              key={aspect}
                              type="button"
                              onClick={() => toggleAspectFromPicker(aspect)}
                              aria-pressed={active}
                              className={`app-press inline-flex min-h-[36px] items-center gap-1 rounded-full border px-2.5 text-xs font-semibold ${
                                active
                                  ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                                  : "border-[var(--iw-border)] bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)]"
                              }`}
                            >
                              {active && (
                                <Check className="h-3 w-3" strokeWidth={2} />
                              )}
                              <span>{ASPECT_META[aspect].label}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
