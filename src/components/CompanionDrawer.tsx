"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Cpu,
  Edit3,
  FolderPlus,
  Lock,
  Mic,
  MicOff,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { parseMemberNoteOnDevice } from "@/ai/tasks";
import { OnDevicePrivacyError } from "@/ai/model-router";
import {
  ASPECT_KEYS,
  ASPECT_META,
  DISABILITY_PRESETS,
  type AnonymousRequirementSet,
  type AspectKey,
  type DisabilityPreset,
  type FamilyGroup,
  type GroupMember,
  type RequirementItem,
  type RequirementTier,
} from "@/core";

export interface CompanionDrawerProps {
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
}

const TIER_META: Record<
  RequirementTier,
  { label: string; short: string; classes: string }
> = {
  critical_must: {
    label: "Critical Must",
    short: "Critical",
    classes:
      "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]",
  },
  must: {
    label: "Must Have",
    short: "Must",
    classes:
      "border-[var(--iw-warn-border)] bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)]",
  },
  prefer: {
    label: "Prefer",
    short: "Prefer",
    classes:
      "border-[var(--iw-ok-border)] bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]",
  },
};

function nextTier(current: RequirementTier | null): RequirementTier | null {
  if (!current) return "critical_must";
  if (current === "critical_must") return "must";
  if (current === "must") return "prefer";
  return null;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function CompanionDrawer({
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
  nanoStatus,
  onParseNoteOnDevice,
}: CompanionDrawerProps) {
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");

  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberAge, setMemberAge] = useState<string>("");
  const [memberPresetId, setMemberPresetId] = useState<string | null>(null);
  const [memberRawNote, setMemberRawNote] = useState("");
  const [memberRequirements, setMemberRequirements] = useState<
    RequirementItem[]
  >([]);
  const [showAllChips, setShowAllChips] = useState(false);

  const [isListeningLocal, setIsListeningLocal] = useState(false);
  const [isParsingNano, setIsParsingNano] = useState(false);
  const [nanoBanner, setNanoBanner] = useState<string | null>(null);
  const [voiceStatusMsg, setVoiceStatusMsg] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const groupMembers = useMemo(
    () => members.filter((m) => m.groupId === activeGroupId),
    [members, activeGroupId],
  );

  const resetForm = () => {
    setEditingMemberId(null);
    setMemberName("");
    setMemberAge("");
    setMemberPresetId(null);
    setMemberRawNote("");
    setMemberRequirements([]);
    setNanoBanner(null);
    setVoiceStatusMsg(null);
    setShowAllChips(false);
  };

  const openNewMemberForm = () => {
    resetForm();
    setShowMemberForm(true);
  };

  const openEditMemberForm = (member: GroupMember) => {
    setEditingMemberId(member.id);
    setMemberName(member.name);
    setMemberAge(member.age !== null ? String(member.age) : "");
    setMemberPresetId(member.presetId);
    setMemberRawNote(member.rawNote);
    setMemberRequirements(member.parsedRequirements);
    setNanoBanner(null);
    setVoiceStatusMsg(null);
    setShowMemberForm(true);
  };

  const handleCreateGroupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    onCreateGroup(trimmed);
    setNewGroupName("");
    setCreatingGroup(false);
  };

  const applyPreset = (preset: DisabilityPreset) => {
    setMemberPresetId(preset.id);
    setMemberRequirements(preset.requirements.map((item) => ({ ...item })));
    setNanoBanner(null);
  };

  const cycleAspectChip = (aspect: AspectKey) => {
    setMemberRequirements((prev) => {
      const existing = prev.find((r) => r.aspect === aspect);
      const next = nextTier(existing ? existing.tier : null);
      if (!next) {
        return prev.filter((r) => r.aspect !== aspect);
      }
      if (existing) {
        return prev.map((r) =>
          r.aspect === aspect ? { ...r, tier: next } : r,
        );
      }
      return [...prev, { aspect, tier: next }];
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
      setVoiceStatusMsg(
        "Browser-local speech recognition is unavailable here. Type your note directly — it stays in IndexedDB.",
      );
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
        setVoiceStatusMsg("Captured voice locally on device.");
      }
    };

    recognition.onerror = () => {
      setIsListeningLocal(false);
      setVoiceStatusMsg(
        "Could not capture local microphone speech. Please type the note instead.",
      );
    };

    recognition.onend = () => {
      setIsListeningLocal(false);
    };

    recognitionRef.current = recognition;
    setVoiceStatusMsg("Listening locally (stays on device)...");
    setIsListeningLocal(true);
    recognition.start();
  };

  const handleParseWithNano = async () => {
    const note = memberRawNote.trim();
    const parsedAge =
      memberAge.trim() === "" ? null : Number.parseInt(memberAge, 10);
    const validAge =
      parsedAge !== null && !Number.isNaN(parsedAge) && parsedAge >= 0
        ? parsedAge
        : null;

    if (!note && validAge === null) {
      setNanoBanner("Enter an age or note first to parse practical needs.");
      return;
    }

    if (nanoStatus !== "available") {
      setNanoBanner(
        "On-device Gemini Nano is not active in this browser. Your note stayed 100% local — select practical need chips below or use a preset.",
      );
      setShowAllChips(true);
      return;
    }

    setIsParsingNano(true);
    setNanoBanner(null);

    try {
      const parseFn = onParseNoteOnDevice ?? parseMemberNoteOnDevice;
      const result = await parseFn({
        rawNote: note,
        age: validAge,
      });
      if (result.inferenceSource !== "on_device") {
        throw new OnDevicePrivacyError(
          "CLOUD_LEAK_BLOCKED",
          "On-device privacy check failed",
          result.inferenceSource,
        );
      }
      setMemberRequirements(result.requirements);
      setNanoBanner(
        `Parsed locally on device into ${result.requirements.length} practical needs. Nothing left your browser.`,
      );
    } catch (err) {
      if (err instanceof OnDevicePrivacyError) {
        setNanoBanner(
          "On-device Gemini Nano is not active in this browser. Your note stayed 100% local — select practical need chips below or use a preset.",
        );
      } else {
        setNanoBanner(
          "On-device Gemini Nano is not active in this browser. Your note stayed 100% local — select practical need chips below or use a preset.",
        );
      }
      setShowAllChips(true);
    } finally {
      setIsParsingNano(false);
    }
  };

  const handleSaveMemberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = memberName.trim();
    if (!cleanName) return;

    const parsedAge =
      memberAge.trim() === "" ? null : Number.parseInt(memberAge, 10);
    const validAge =
      parsedAge !== null && !Number.isNaN(parsedAge) && parsedAge >= 0
        ? Math.min(120, parsedAge)
        : null;

    const now = new Date().toISOString();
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
      updatedAtUtc: now,
    };

    onSaveMember(member);
    setShowMemberForm(false);
    resetForm();
  };

  const displayedAspects: AspectKey[] = showAllChips
    ? [...ASPECT_KEYS]
    : [
        "entrance_steps",
        "ramp",
        "building_lift",
        "station_lift",
        "toilet_accessible",
        "seating",
        "aisle_space",
        "queue",
        "noise",
        "quiet_corner",
        "lighting_level",
        "lighting_flashing",
        "walk_shelter",
        "aircon",
        "parking_dropoff",
      ];

  return (
    <aside
      aria-label="Family and community companion profiles"
      className="flex flex-col gap-4"
    >
      {/* Group Selector Card */}
      <section className="civic-card p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#0F6E4A]" aria-hidden="true" />
            <h2 className="font-serif text-lg font-semibold text-[#14191F]">
              Family &amp; Groups
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCreatingGroup((prev) => !prev)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-[1.5px] border-[#D6D0C4] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#14191F] hover:border-[#0F6E4A]"
          >
            <FolderPlus className="h-4 w-4 text-[#0F6E4A]" aria-hidden="true" />
            <span>New Group</span>
          </button>
        </div>

        <p className="mt-1 flex items-center gap-1.5 text-xs text-[#434C56]">
          <Lock className="h-3.5 w-3.5 text-[#0F6E4A]" aria-hidden="true" />
          <span>Stored in browser IndexedDB only</span>
        </p>

        <div className="mt-3">
          <label
            htmlFor="active-group-select"
            className="block text-xs font-semibold text-[#434C56]"
          >
            Active Group
          </label>
          <select
            id="active-group-select"
            value={activeGroupId}
            onChange={(e) => onSelectGroup(e.target.value)}
            className="mt-1 min-h-[48px] w-full rounded-xl border-[1.5px] border-[#D6D0C4] bg-white px-3 py-2 text-sm font-semibold text-[#14191F]"
          >
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </div>

        {creatingGroup && (
          <form
            onSubmit={handleCreateGroupSubmit}
            className="mt-3 flex flex-col gap-2 rounded-xl border border-[#D6D0C4] bg-[#FAF8F4] p-3"
          >
            <label
              htmlFor="new-group-name"
              className="text-xs font-semibold text-[#14191F]"
            >
              Group Name
            </label>
            <input
              id="new-group-name"
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="e.g., Tan Family or Weekend Crew"
              className="min-h-[44px] rounded-lg border-[1.5px] border-[#D6D0C4] bg-white px-3 text-sm text-[#14191F]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreatingGroup(false)}
                className="min-h-[40px] rounded-lg border border-[#D6D0C4] bg-white px-3 text-xs font-semibold text-[#434C56]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#0F6E4A] px-3 text-xs font-semibold text-white"
              >
                Create Group
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Who's Joining This Plan */}
      <section className="civic-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif text-lg font-semibold text-[#14191F]">
            Who&apos;s Joining This Plan
          </h3>
          <button
            type="button"
            onClick={openNewMemberForm}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-[1.5px] border-[#0F6E4A] bg-[#E6F4EE] px-3 py-1.5 text-xs font-bold text-[#0F6E4A] hover:bg-[#D5ECE2]"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Add Person</span>
          </button>
        </div>

        {groupMembers.length === 0 ? (
          <div className="mt-3 rounded-xl border-[1.5px] border-dashed border-[#D6D0C4] bg-[#FAF8F4] p-4 text-sm text-[#434C56]">
            <p className="font-semibold text-[#14191F]">
              No profiles in this group yet
            </p>
            <p className="mt-1 text-xs">
              Add a family member or friend with one-tap Singapore presets or
              your own practical notes.
            </p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {groupMembers.map((member) => {
              const checked = selectedMemberIds.includes(member.id);
              return (
                <li
                  key={member.id}
                  className={`rounded-xl border-[1.5px] p-3 transition-colors ${
                    checked
                      ? "border-[#0F6E4A] bg-[#E6F4EE]/50"
                      : "border-[#D6D0C4] bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex flex-1 cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleMember(member.id)}
                        className="mt-1 h-5 w-5 rounded border-[#9C9486] accent-[#0F6E4A]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#14191F]">
                            {member.name}
                          </span>
                          {member.age !== null && (
                            <span className="rounded-md border border-[#D6D0C4] bg-[#FAF8F4] px-1.5 py-0.5 text-xs font-medium text-[#434C56]">
                              Age {member.age}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#434C56]">
                          {member.parsedRequirements.length} practical{" "}
                          {member.parsedRequirements.length === 1
                            ? "need"
                            : "needs"}
                          {member.presetId ? " • Preset applied" : ""}
                        </p>
                      </div>
                    </label>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditMemberForm(member)}
                        aria-label={`Edit ${member.name}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#D6D0C4] bg-white text-[#434C56] hover:border-[#0F6E4A] hover:text-[#0F6E4A]"
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMember(member.id)}
                        aria-label={`Remove ${member.name}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#D6D0C4] bg-white text-[#B91C1C] hover:border-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Add / Edit Member Form */}
        {showMemberForm && (
          <form
            onSubmit={handleSaveMemberSubmit}
            className="mt-4 space-y-4 rounded-xl border-[1.5px] border-[#0F6E4A]/50 bg-[#FAF8F4] p-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#14191F]">
                {editingMemberId ? "Edit Person Profile" : "Add Person Profile"}
              </h4>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F6E4A]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Local Only
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label
                  htmlFor="member-name-input"
                  className="block text-xs font-semibold text-[#14191F]"
                >
                  Name / Nickname
                </label>
                <input
                  id="member-name-input"
                  type="text"
                  required
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="e.g., Ah Ma or Mei"
                  className="mt-1 min-h-[48px] w-full rounded-xl border-[1.5px] border-[#D6D0C4] bg-white px-3 text-sm text-[#14191F]"
                />
              </div>
              <div>
                <label
                  htmlFor="member-age-input"
                  className="block text-xs font-semibold text-[#14191F]"
                >
                  Age
                </label>
                <input
                  id="member-age-input"
                  type="number"
                  min={0}
                  max={120}
                  value={memberAge}
                  onChange={(e) => setMemberAge(e.target.value)}
                  placeholder="e.g., 78"
                  className="mt-1 min-h-[48px] w-full rounded-xl border-[1.5px] border-[#D6D0C4] bg-white px-3 text-sm text-[#14191F]"
                />
              </div>
            </div>

            {/* 4 One-Tap Singapore Presets */}
            <div>
              <p className="text-xs font-semibold text-[#14191F]">
                One-Tap Singapore Presets
              </p>
              <div className="mt-1.5 grid grid-cols-1 gap-2">
                {DISABILITY_PRESETS.map((preset) => {
                  const active = memberPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className={`min-h-[48px] rounded-xl border-[1.5px] px-3 py-2 text-left transition-colors ${
                        active
                          ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                          : "border-[var(--iw-border)] bg-[var(--iw-surface)] text-[var(--iw-ink)] hover:border-[var(--iw-brand)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{preset.label}</span>
                        {active && (
                          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--iw-ink-secondary)]">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Free-text note + Browser-local Voice Dictation */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="member-note-input"
                  className="text-xs font-semibold text-[#14191F]"
                >
                  Practical Notes (stays on device)
                </label>
                <button
                  type="button"
                  onClick={toggleLocalVoiceDictation}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                    isListeningLocal
                      ? "border-[#B91C1C] bg-[#FEE2E2] text-[#B91C1C]"
                      : "border-[#D6D0C4] bg-white text-[#14191F] hover:border-[#0F6E4A]"
                  }`}
                >
                  {isListeningLocal ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Stop Local Voice</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5 text-[#0F6E4A]" aria-hidden="true" />
                      <span>Local Voice Note</span>
                    </>
                  )}
                </button>
              </div>
              <textarea
                id="member-note-input"
                rows={3}
                value={memberRawNote}
                onChange={(e) => setMemberRawNote(e.target.value)}
                placeholder="e.g., uses walking frame, tires after 10 mins, needs sheltered drop-off and quiet seating"
                className="mt-1.5 w-full rounded-xl border-[1.5px] border-[#D6D0C4] bg-white p-3 text-sm text-[#14191F]"
              />
              {voiceStatusMsg && (
                <p className="mt-1 text-xs text-[#434C56]">{voiceStatusMsg}</p>
              )}

              <button
                type="button"
                onClick={handleParseWithNano}
                disabled={isParsingNano}
                className="mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#14191F] bg-white px-3 py-2 text-xs font-bold text-[#14191F] hover:bg-[#F3EFE6] disabled:opacity-60"
              >
                <Cpu className="h-4 w-4 text-[#0F6E4A]" aria-hidden="true" />
                <span>
                  {isParsingNano
                    ? "Parsing Locally on Device..."
                    : "Parse Locally with Gemini Nano (ONLY_ON_DEVICE)"}
                </span>
              </button>

              {nanoBanner && (
                <div
                  role="status"
                  className="mt-2 flex items-start gap-2 rounded-xl border border-[#B45309]/40 bg-[#FEF3C7] p-3 text-xs text-[#14191F]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]"
                    aria-hidden="true"
                  />
                  <span>{nanoBanner}</span>
                </div>
              )}
            </div>

            {/* Direct Clickable Requirement Chips (Fail-Closed Manual Control) */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#14191F]">
                  Practical Needs (tap to cycle: Critical → Must → Prefer → Off)
                </p>
                <button
                  type="button"
                  onClick={() => setShowAllChips((prev) => !prev)}
                  className="text-xs font-semibold text-[#0F6E4A] underline"
                >
                  {showAllChips ? "Show Core" : "Show All 23"}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {displayedAspects.map((aspect) => {
                  const active = memberRequirements.find(
                    (r) => r.aspect === aspect,
                  );
                  return (
                    <button
                      key={aspect}
                      type="button"
                      onClick={() => cycleAspectChip(aspect)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border-[1.5px] px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? TIER_META[active.tier].classes
                          : "border-[#D6D0C4] bg-white text-[#434C56] hover:border-[#14191F]"
                      }`}
                    >
                      <span>{ASPECT_META[aspect].label}</span>
                      {active && (
                        <span className="rounded bg-white/80 px-1 py-0.5 text-[10px] font-bold uppercase">
                          {TIER_META[active.tier].short}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowMemberForm(false);
                  resetForm();
                }}
                className="min-h-[48px] rounded-xl border-[1.5px] border-[#D6D0C4] bg-white px-4 text-sm font-semibold text-[#434C56]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-[#0F6E4A] px-4 text-sm font-semibold text-white hover:bg-[#0B573A]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{editingMemberId ? "Save Changes" : "Save Person"}</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* What Leaves Your Device Anonymized Preview */}
      <section className="civic-card p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck
            className="h-5 w-5 shrink-0 text-[#0F6E4A]"
            aria-hidden="true"
          />
          <h3 className="font-serif text-base font-semibold text-[#14191F]">
            What Leaves Your Device
          </h3>
        </div>
        <p className="mt-1 text-xs text-[#434C56]">
          Only these merged anonymous chips leave your browser. Zero names, zero
          ages, zero personal notes.
        </p>

        {anonymousPreview.items.length === 0 ? (
          <p className="mt-3 rounded-lg border border-[#D6D0C4] bg-[#FAF8F4] px-3 py-2 text-xs text-[#5E6873]">
            Select at least one person above to preview outbound anonymous
            requirements.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {anonymousPreview.items.map((item) => (
                <span
                  key={item.aspect}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold ${TIER_META[item.tier].classes}`}
                >
                  <span>{ASPECT_META[item.aspect].label}</span>
                  <span className="text-[10px] uppercase opacity-80">
                    ({TIER_META[item.tier].short})
                  </span>
                </span>
              ))}
            </div>
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#5E6873]">
              <Sparkles className="h-3.5 w-3.5 text-[#0F6E4A]" aria-hidden="true" />
              <span>
                Profiles merged: {anonymousPreview.memberCount} • Hash:{" "}
                {anonymousPreview.requirementHash.slice(0, 10)}
              </span>
            </p>
          </div>
        )}
      </section>
    </aside>
  );
}
