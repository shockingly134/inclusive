"use client";

import React, { useRef, useState } from "react";
import {
  ALargeSmall,
  AlertOctagon,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CheckCircle2,
  Cloud,
  Cpu,
  Database,
  HeartHandshake,
  Lock,
  MapPin,
  Mic,
  MicOff,
  Plus,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import { useAccessibility } from "@/components/AccessibilityToolbar";
import { BottomSheet } from "@/components/BottomSheet";
import {
  ASPECT_KEYS,
  ASPECT_META,
  DISABILITY_PRESETS,
  formatSingaporeTime,
  type AspectKey,
  type GroupMember,
  type PrivacyInferenceSource,
  type PrivacyLedgerEntry,
  type RequirementItem,
  type RequirementTier,
} from "@/core";

export interface ProfileHealthStatus {
  status?: string;
  mapsConfigured?: boolean;
  geminiConfigured?: boolean;
  dbConfigured?: boolean;
  firebaseConfigured?: boolean;
}

export interface ProfileTabProps {
  nanoStatus: "available" | "downloadable" | "unavailable";
  ledgerEntries: PrivacyLedgerEntry[];
  onClearLedger: () => void;
  health?: ProfileHealthStatus | null;
  firebaseReady?: boolean;
  selfMember?: GroupMember | null;
  onSaveSelfMember?: (member: GroupMember) => void;
  includeSelfInPlans?: boolean;
  onToggleIncludeSelf?: (include: boolean) => void;
  onParseNoteOnDevice?: (input: {
    rawNote: string;
    age: number | null;
  }) => Promise<{ requirements: RequirementItem[]; inferenceSource: "on_device" }>;
}

const SELF_PRESET_CARDS: Array<{
  id: string;
  title: string;
  subtitle: string;
}> = [
  { id: "wheelchair_power", title: "Wheelchair", subtitle: "Step-free & lifts" },
  {
    id: "older_adult_fatigue",
    title: "Mobility & rest",
    subtitle: "Seating & short walks",
  },
  { id: "sensory_neurodivergent", title: "Sensory & calm", subtitle: "Low noise & calm" },
  {
    id: "hearing_low_vision",
    title: "Hearing & vision",
    subtitle: "Clear light & speech",
  },
];

const SELF_TIER_META: Record<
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

const SELF_NEED_CATEGORIES: Array<{ label: string; aspects: AspectKey[] }> = [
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

function nextSelfTier(tier: RequirementTier): RequirementTier {
  if (tier === "must") return "prefer";
  if (tier === "prefer") return "critical_must";
  return "must";
}

function inferSelfNeedsFromKeywords(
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
    if (!prev || rank[tier] > rank[prev]) map.set(aspect, tier);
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

function getSourceBadge(source: PrivacyInferenceSource): {
  label: string;
  classes: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
} {
  switch (source) {
    case "on_device":
      return {
        label: "On-device",
        classes:
          "border-[var(--iw-local-border)] bg-[var(--iw-local-soft)] text-[var(--iw-local)]",
        Icon: Cpu,
      };
    case "in_cloud":
      return {
        label: "Cloud Gemini",
        classes:
          "border-[var(--iw-cloud-border)] bg-[var(--iw-cloud-soft)] text-[var(--iw-cloud)]",
        Icon: Cloud,
      };
    case "server_maps":
      return {
        label: "Server Maps",
        classes:
          "border-[var(--iw-border-strong)] bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)]",
        Icon: Server,
      };
    case "server_gate":
      return {
        label: "Server Gate",
        classes:
          "border-[var(--iw-border-strong)] bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)]",
        Icon: Server,
      };
    case "blocked_fail_closed":
      return {
        label: "Blocked for privacy",
        classes:
          "border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]",
        Icon: AlertOctagon,
      };
  }
}

export function ProfileTab({
  nanoStatus,
  ledgerEntries,
  onClearLedger,
  health,
  firebaseReady,
  selfMember,
  onSaveSelfMember,
  includeSelfInPlans = true,
  onToggleIncludeSelf,
  onParseNoteOnDevice,
}: ProfileTabProps) {
  const {
    largeText,
    toggleLargeText,
    calmMode,
    toggleCalmMode,
    isSpeaking,
    speak,
    stopSpeaking,
  } = useAccessibility();

  const [ledgerSheetOpen, setLedgerSheetOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);

  // My personal needs sheet state
  const [selfSheetOpen, setSelfSheetOpen] = useState(false);
  const [selfIncludeDraft, setSelfIncludeDraft] = useState(includeSelfInPlans);
  const [selfAge, setSelfAge] = useState("");
  const [selfPresetId, setSelfPresetId] = useState<string | null>(null);
  const [selfNote, setSelfNote] = useState("");
  const [selfRequirements, setSelfRequirements] = useState<RequirementItem[]>(
    [],
  );
  const [showSelfPicker, setShowSelfPicker] = useState(false);
  const [selfListening, setSelfListening] = useState(false);
  const [selfSuggesting, setSelfSuggesting] = useState(false);
  const [selfHint, setSelfHint] = useState<string | null>(null);
  const selfRecognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const openSelfSheet = () => {
    setSelfIncludeDraft(includeSelfInPlans);
    setSelfAge(
      selfMember?.age !== null && selfMember?.age !== undefined
        ? String(selfMember.age)
        : "",
    );
    setSelfPresetId(selfMember?.presetId ?? null);
    setSelfNote(selfMember?.rawNote ?? "");
    setSelfRequirements(
      selfMember?.parsedRequirements.map((r) => ({ ...r })) ?? [],
    );
    setShowSelfPicker(false);
    setSelfHint(null);
    setSelfSheetOpen(true);
  };

  const closeSelfSheet = () => {
    if (selfListening && selfRecognitionRef.current) {
      selfRecognitionRef.current.stop();
      setSelfListening(false);
    }
    setSelfSheetOpen(false);
  };

  const applySelfPreset = (presetId: string) => {
    const preset = DISABILITY_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (selfPresetId === presetId) {
      setSelfPresetId(null);
      setSelfRequirements([]);
      return;
    }
    setSelfPresetId(preset.id);
    setSelfRequirements(preset.requirements.map((item) => ({ ...item })));
    setSelfHint(null);
  };

  const toggleSelfMic = () => {
    if (selfListening && selfRecognitionRef.current) {
      selfRecognitionRef.current.stop();
      setSelfListening(false);
      return;
    }
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSelfHint("Voice dictation is unavailable in this browser.");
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
        setSelfNote((prev) =>
          prev.trim() ? `${prev.trim()} ${transcript}` : transcript,
        );
        setSelfHint("Voice added locally.");
      }
    };
    recognition.onerror = () => {
      setSelfListening(false);
      setSelfHint("Could not capture microphone audio.");
    };
    recognition.onend = () => {
      setSelfListening(false);
    };
    selfRecognitionRef.current = recognition;
    setSelfHint("Listening locally...");
    setSelfListening(true);
    recognition.start();
  };

  const handleRunLocalSuggest = async () => {
    const parsedAge =
      selfAge.trim() === "" ? null : Number.parseInt(selfAge, 10);
    const validAge =
      parsedAge !== null && !Number.isNaN(parsedAge) && parsedAge >= 0
        ? parsedAge
        : null;

    if (!selfNote.trim() && validAge === null) {
      setSelfHint("Add a short note or age first.");
      return;
    }

    let suggested: RequirementItem[] = [];
    if (nanoStatus === "available" && onParseNoteOnDevice) {
      setSelfSuggesting(true);
      try {
        const res = await onParseNoteOnDevice({
          rawNote: selfNote.trim(),
          age: validAge,
        });
        if (res.inferenceSource === "on_device") {
          suggested = res.requirements;
        }
      } catch {
        suggested = [];
      } finally {
        setSelfSuggesting(false);
      }
    }

    if (suggested.length === 0) {
      suggested = inferSelfNeedsFromKeywords(selfNote, validAge);
    }

    if (suggested.length === 0) {
      setSelfHint("No matches yet. Tap a preset or choose specific needs.");
      return;
    }

    setSelfRequirements((prev) => {
      const map = new Map<AspectKey, RequirementItem>();
      const rank: Record<RequirementTier, number> = {
        critical_must: 3,
        must: 2,
        prefer: 1,
      };
      for (const item of [...prev, ...suggested]) {
        const existing = map.get(item.aspect);
        if (!existing || rank[item.tier] > rank[existing.tier]) {
          map.set(item.aspect, item);
        }
      }
      return Array.from(map.values());
    });
    setSelfHint(`Added ${suggested.length} needs on device.`);
  };

  const handleSaveSelfSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAge =
      selfAge.trim() === "" ? null : Number.parseInt(selfAge, 10);
    const validAge =
      parsedAge !== null && !Number.isNaN(parsedAge) && parsedAge >= 0
        ? Math.min(120, parsedAge)
        : null;

    const updated: GroupMember = {
      id: selfMember?.id || "self-profile",
      groupId: selfMember?.groupId || "self",
      name: selfMember?.name || "Me",
      age: validAge,
      rawNote: selfNote.trim(),
      parsedRequirements: selfRequirements,
      presetId: selfPresetId,
      updatedAtUtc: new Date().toISOString(),
    };

    const nextInclude =
      selfRequirements.length > 0 && !selfMember?.parsedRequirements.length
        ? true
        : selfIncludeDraft;
    onSaveSelfMember?.(updated);
    onToggleIncludeSelf?.(nextInclude);
    closeSelfSheet();
  };

  const selfNeedsCount = selfMember?.parsedRequirements.length ?? 0;

  const sortedLedger = [...ledgerEntries].sort(
    (a, b) =>
      new Date(b.timestampUtc).getTime() - new Date(a.timestampUtc).getTime(),
  );

  const mapsReady = health?.mapsConfigured ?? false;
  const dbReady = health?.dbConfigured ?? false;
  const geminiReady =
    health?.geminiConfigured ?? firebaseReady ?? health?.firebaseConfigured ?? false;
  const nanoReady = nanoStatus === "available";

  const nanoShortLabel =
    nanoStatus === "available"
      ? "Ready"
      : nanoStatus === "downloadable"
        ? "Downloadable"
        : "Off (local only)";

  const handleReadAloudSample = () => {
    if (isSpeaking) {
      stopSpeaking();
      return;
    }
    void speak(
      "Read-aloud is on. Outing results and notes will be read clearly aloud.",
    );
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="grid gap-6 md:grid-cols-[300px_1fr] md:items-start">
        {/* Left Profile Card (matches Reference #3 "You" card) */}
        <section
          aria-label="InclusiWE privacy profile"
          className="rounded-3xl border border-[var(--iw-border)] bg-[var(--iw-surface)] p-6 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--iw-local-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--iw-local)]">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Private by default</span>
            </span>
            <button
              type="button"
              onClick={() => setLedgerSheetOpen(true)}
              aria-label="Open privacy ledger"
              className="app-press inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--iw-brand)] text-xs font-bold text-[var(--iw-brand-ink)]"
            >
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 flex flex-col items-center text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[var(--iw-brand)] font-serif text-2xl font-semibold text-[var(--iw-brand-ink)]">
              IW
            </div>
            <h1 className="mt-3 font-display text-[26px] font-semibold text-[var(--iw-ink)]">
              InclusiWE
            </h1>
            <p className="mt-0.5 text-[13px] text-[var(--iw-ink-muted)]">
              Singapore · On-device privacy
            </p>
          </div>

          {/* Warm Recessed 3-Stat Bar */}
          <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--iw-surface-alt)] px-3 py-3 text-center">
            <div>
              <p className="text-[13px] font-bold text-[var(--iw-ink)]">
                On-device
              </p>
              <p className="text-[11px] text-[var(--iw-ink-muted)]">Notes</p>
            </div>
            <div className="border-x border-[var(--iw-border)] px-1">
              <p className="text-[13px] font-bold text-[var(--iw-ink)]">
                Public
              </p>
              <p className="text-[11px] text-[var(--iw-ink-muted)]">Cloud</p>
            </div>
            <div>
              <p className="font-mono text-[13px] font-bold text-[var(--iw-local)] tabular-nums">
                0 names
              </p>
              <p className="text-[11px] text-[var(--iw-ink-muted)]">Sent</p>
            </div>
          </div>

          {/* Side-by-Side Quick Display Pills */}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={largeText}
              onClick={toggleLargeText}
              className={`app-press min-h-[48px] rounded-2xl border px-3 text-[13px] font-semibold ${
                largeText
                  ? "border-[var(--iw-brand)] bg-[var(--iw-brand)] text-[var(--iw-brand-ink)]"
                  : "border-[var(--iw-border)] bg-[var(--iw-surface-alt)] text-[var(--iw-ink)]"
              }`}
            >
              Large text
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={calmMode}
              onClick={toggleCalmMode}
              className={`app-press min-h-[48px] rounded-2xl border px-3 text-[13px] font-semibold ${
                calmMode
                  ? "border-[var(--iw-brand)] bg-[var(--iw-brand)] text-[var(--iw-brand-ink)]"
                  : "border-[var(--iw-border)] bg-[var(--iw-surface-alt)] text-[var(--iw-ink)]"
              }`}
            >
              Calm mode
            </button>
          </div>
        </section>

        {/* Right Column: My Personal Needs + 3-Stat Strip + Stacked Cards */}
        <div className="space-y-4">
          {/* My Personal Needs Card */}
          <button
            type="button"
            onClick={openSelfSheet}
            className="app-press-surface flex min-h-[74px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--iw-brand-border)] bg-[var(--iw-surface)] px-5 py-4 text-left shadow-xs"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]">
                <HeartHandshake
                  className="h-5 w-5"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-[var(--iw-ink)]">
                  My personal needs
                </p>
                <p className="truncate text-[13px] text-[var(--iw-ink-muted)]">
                  {selfNeedsCount > 0
                    ? `${selfNeedsCount} ${
                        selfNeedsCount === 1 ? "need" : "needs"
                      } active · ${
                        includeSelfInPlans ? "Included in plans" : "Paused"
                      }`
                    : "Tap to add your own needs"}
                </p>
              </div>
            </div>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[var(--iw-ink-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          {/* 3-Stat Recessed Strip */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[var(--iw-surface-alt)] px-4 py-4 text-center">
            <button
              type="button"
              onClick={handleReadAloudSample}
              className="app-press flex flex-col items-center justify-center rounded-xl py-1"
            >
              <span className="inline-flex items-center gap-1 text-[15px] font-bold text-[var(--iw-brand)]">
                {isSpeaking ? (
                  <VolumeX className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Volume2 className="h-4 w-4" strokeWidth={1.75} />
                )}
                <span>{isSpeaking ? "Stop" : "Play"}</span>
              </span>
              <span className="mt-0.5 text-[12px] text-[var(--iw-ink-muted)]">
                Read-aloud
              </span>
            </button>

            <div className="flex flex-col items-center justify-center border-x border-[var(--iw-border)] px-2">
              <p className="text-[15px] font-bold text-[var(--iw-ink)]">
                {nanoShortLabel}
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--iw-ink-muted)]">
                Nano status
              </p>
            </div>

            <button
              type="button"
              onClick={() => setLedgerSheetOpen(true)}
              className="app-press flex flex-col items-center justify-center rounded-xl py-1"
            >
              <span className="font-mono text-[16px] font-bold text-[var(--iw-ink)] tabular-nums">
                {sortedLedger.length}
              </span>
              <span className="mt-0.5 text-[12px] text-[var(--iw-ink-muted)]">
                Activity log
              </span>
            </button>
          </div>

          {/* Chevron Action Rows */}
          <div className="space-y-3">
            {/* Row 1: What left your device */}
            <button
              type="button"
              onClick={() => setLedgerSheetOpen(true)}
              className="app-press-surface flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)] px-5 py-4 text-left"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <ShieldCheck
                  className="h-5 w-5 shrink-0 text-[var(--iw-local)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-[var(--iw-ink)]">
                    What left your device
                  </p>
                  <p className="truncate text-[13px] text-[var(--iw-ink-muted)]">
                    See where each check ran and what was shared
                  </p>
                </div>
              </div>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-[var(--iw-ink-muted)]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>

            {/* Row 2: Display & read-aloud */}
            <div className="overflow-hidden rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)]">
              <button
                type="button"
                aria-expanded={displayOpen}
                onClick={() => setDisplayOpen((prev) => !prev)}
                className="app-press-surface flex min-h-[68px] w-full items-center justify-between gap-3 px-5 py-4 text-left"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <ALargeSmall
                    className="h-5 w-5 shrink-0 text-[var(--iw-brand)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-[var(--iw-ink)]">
                      Display and read-aloud
                    </p>
                    <p className="truncate text-[13px] text-[var(--iw-ink-muted)]">
                      Larger text, calmer motion, and read-aloud
                    </p>
                  </div>
                </div>
                {displayOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-[var(--iw-ink-muted)]" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[var(--iw-ink-muted)]" />
                )}
              </button>

              {displayOpen && (
                <div className="divide-y divide-[var(--iw-border)] border-t border-[var(--iw-border)] bg-[var(--iw-surface-alt)]/40 px-5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={largeText}
                    onClick={toggleLargeText}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2.5 text-left"
                  >
                    <span className="flex items-center gap-2.5 text-sm font-semibold text-[var(--iw-ink)]">
                      <ALargeSmall className="h-4 w-4 text-[var(--iw-brand)]" />
                      <span>Large text (118%)</span>
                    </span>
                    <span className="text-xs font-semibold text-[var(--iw-brand)]">
                      {largeText ? "On" : "Off"}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={calmMode}
                    onClick={toggleCalmMode}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2.5 text-left"
                  >
                    <span className="flex items-center gap-2.5 text-sm font-semibold text-[var(--iw-ink)]">
                      <Wind className="h-4 w-4 text-[var(--iw-brand)]" />
                      <span>Calm mode (low glare, static)</span>
                    </span>
                    <span className="text-xs font-semibold text-[var(--iw-brand)]">
                      {calmMode ? "On" : "Off"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleReadAloudSample}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2.5 text-left"
                  >
                    <span className="flex items-center gap-2.5 text-sm font-semibold text-[var(--iw-ink)]">
                      {isSpeaking ? (
                        <VolumeX className="h-4 w-4 text-[var(--iw-danger-ink)]" />
                      ) : (
                        <Volume2 className="h-4 w-4 text-[var(--iw-brand)]" />
                      )}
                      <span>
                        {isSpeaking ? "Stop reading" : "Test read-aloud"}
                      </span>
                    </span>
                    <span className="text-xs font-semibold text-[var(--iw-brand)]">
                      {isSpeaking ? "Stop" : "Play"}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Row 3: Setup & connections */}
            <div className="overflow-hidden rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)]">
              <button
                type="button"
                aria-expanded={diagnosticsOpen}
                onClick={() => setDiagnosticsOpen((prev) => !prev)}
                className="app-press-surface flex min-h-[68px] w-full items-center justify-between gap-3 px-5 py-4 text-left"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <Database
                    className="h-5 w-5 shrink-0 text-[var(--iw-brand)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-[var(--iw-ink)]">
                      Setup and connections
                    </p>
                    <p className="truncate text-[13px] text-[var(--iw-ink-muted)]">
                      Google Maps, Gemini AI, Storage, and Chrome Nano
                    </p>
                  </div>
                </div>
                {diagnosticsOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-[var(--iw-ink-muted)]" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[var(--iw-ink-muted)]" />
                )}
              </button>

              {diagnosticsOpen && (
                <div className="space-y-3 border-t border-[var(--iw-border)] bg-[var(--iw-surface-alt)]/40 px-5 py-4 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="flex items-center gap-2 font-semibold text-[var(--iw-ink)]">
                        <MapPin className="h-4 w-4 text-[var(--iw-brand)]" />
                        <span>Google Maps</span>
                      </span>
                      <p className="pl-6 text-[12px] text-[var(--iw-ink-muted)]">
                        Places &amp; Routes
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        mapsReady
                          ? "bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]"
                          : "bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)]"
                      }`}
                    >
                      {mapsReady ? "Connected" : "Key not set"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="flex items-center gap-2 font-semibold text-[var(--iw-ink)]">
                        <Sparkles className="h-4 w-4 text-[var(--iw-brand)]" />
                        <span>Gemini AI</span>
                      </span>
                      <p className="pl-6 text-[12px] text-[var(--iw-ink-muted)]">
                        Direct server API
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        geminiReady
                          ? "bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]"
                          : "bg-[var(--iw-warn-soft)] text-[var(--iw-warn-ink)]"
                      }`}
                    >
                      {geminiReady ? "Ready" : "Key not set"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="flex items-center gap-2 font-semibold text-[var(--iw-ink)]">
                        <Database className="h-4 w-4 text-[var(--iw-brand)]" />
                        <span>Storage</span>
                      </span>
                      <p className="pl-6 text-[12px] text-[var(--iw-ink-muted)]">
                        {dbReady ? "Cloud SQL" : "In-memory ready"}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        dbReady
                          ? "bg-[var(--iw-ok-soft)] text-[var(--iw-ok-ink)]"
                          : "bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)]"
                      }`}
                    >
                      {dbReady ? "Cloud SQL" : "In-memory ready"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="flex items-center gap-2 font-semibold text-[var(--iw-ink)]">
                        <Cpu className="h-4 w-4 text-[var(--iw-local)]" />
                        <span>Chrome Nano</span>
                      </span>
                      <p className="pl-6 text-[12px] text-[var(--iw-ink-muted)]">
                        On-device private parsing
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        nanoReady
                          ? "bg-[var(--iw-local-soft)] text-[var(--iw-local)]"
                          : "bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)]"
                      }`}
                    >
                      {nanoShortLabel}
                    </span>
                  </div>

                  {(!mapsReady || !geminiReady) && (
                    <p className="rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface)] p-3 text-xs text-[var(--iw-ink-secondary)]">
                      Check ENV_SETUP.md to turn on live place checks and
                      photo/video analysis.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* My Personal Needs BottomSheet */}
      <BottomSheet
        open={selfSheetOpen}
        onClose={closeSelfSheet}
        title="My personal needs"
        subtitle="Stays private on your device"
        maxHeight="tall"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeSelfSheet}
              className="app-press min-h-[48px] rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface)] px-4 text-sm font-semibold text-[var(--iw-ink-secondary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="self-needs-form"
              className="app-press min-h-[48px] rounded-xl bg-[var(--iw-brand)] px-5 text-sm font-semibold text-[var(--iw-brand-ink)] hover:bg-[var(--iw-brand-hover)]"
            >
              Save my needs
            </button>
          </div>
        }
      >
        <form
          id="self-needs-form"
          noValidate
          onSubmit={handleSaveSelfSubmit}
          className="space-y-5"
        >
          {/* Include toggle + Optional Age */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface)] px-4 py-3">
            <button
              type="button"
              role="switch"
              aria-checked={selfIncludeDraft}
              onClick={() => setSelfIncludeDraft((prev) => !prev)}
              className="flex flex-1 items-center justify-between gap-3 text-left"
            >
              <div>
                <p className="text-[14px] font-semibold text-[var(--iw-ink)]">
                  Include my needs in every plan
                </p>
                <p className="text-[12px] text-[var(--iw-ink-muted)]">
                  Automatically merged into place checks
                </p>
              </div>
              <span
                aria-hidden="true"
                className={`inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${
                  selfIncludeDraft
                    ? "justify-end bg-[var(--iw-brand)]"
                    : "justify-start bg-[var(--iw-border)]"
                }`}
              >
                <span className="h-5 w-5 rounded-full bg-[var(--iw-surface)] shadow-xs" />
              </span>
            </button>
          </div>

          <div className="grid grid-cols-3 items-center gap-3">
            <label
              htmlFor="self-age-input"
              className="col-span-2 text-sm font-semibold text-[var(--iw-ink)]"
            >
              Age (optional)
            </label>
            <input
              id="self-age-input"
              type="number"
              min={0}
              max={120}
              value={selfAge}
              onChange={(e) => setSelfAge(e.target.value)}
              placeholder="e.g. 34"
              className="min-h-[46px] w-full rounded-xl border border-[var(--iw-border-strong)] bg-[var(--iw-surface)] px-3.5 font-mono text-base text-[var(--iw-ink)] tabular-nums"
            />
          </div>

          {/* 2x2 Quick Presets */}
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[var(--iw-ink)]">
              Quick presets
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {SELF_PRESET_CARDS.map((card) => {
                const active = selfPresetId === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => applySelfPreset(card.id)}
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

          {/* Notes + Mic + Run local AI / Suggest */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="self-note-input"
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
                <button
                  type="button"
                  disabled={selfSuggesting}
                  onClick={() => void handleRunLocalSuggest()}
                  className="app-press inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[var(--iw-local-border)] bg-[var(--iw-local-soft)] px-2.5 text-xs font-semibold text-[var(--iw-local)] disabled:opacity-60"
                >
                  <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                  <span>
                    {selfSuggesting ? "Checking..." : "Run local AI / Suggest"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleSelfMic}
                  aria-label={
                    selfListening ? "Stop voice dictation" : "Dictate note"
                  }
                  className={`app-press inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 text-xs font-semibold ${
                    selfListening
                      ? "border-[var(--iw-danger)] bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]"
                      : "border-[var(--iw-border)] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                  }`}
                >
                  {selfListening ? (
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
              id="self-note-input"
              rows={2}
              value={selfNote}
              onChange={(e) => setSelfNote(e.target.value)}
              placeholder="e.g. avoid flashing lights, prefer quiet seating near restroom"
              className="w-full rounded-xl border border-[var(--iw-border-strong)] bg-[var(--iw-surface)] p-3 text-base text-[var(--iw-ink)]"
            />

            {selfHint && (
              <p className="text-[12px] text-[var(--iw-ink-secondary)]">
                {selfHint}
              </p>
            )}
          </div>

          {/* Selected Needs + Collapsible Specific Picker */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[var(--iw-ink)]">
                Needs
              </p>
              <span className="font-mono text-xs text-[var(--iw-ink-muted)] tabular-nums">
                {selfRequirements.length} selected
              </span>
            </div>

            {selfRequirements.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selfRequirements.map((req) => {
                  const meta = SELF_TIER_META[req.tier];
                  return (
                    <div
                      key={req.aspect}
                      className={`inline-flex min-h-[36px] items-center overflow-hidden rounded-full border text-xs font-semibold ${meta.badgeClasses}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSelfRequirements((prev) =>
                            prev.map((r) =>
                              r.aspect === req.aspect
                                ? { ...r, tier: nextSelfTier(r.tier) }
                                : r,
                            ),
                          )
                        }
                        title="Tap to cycle priority"
                        className="flex items-center gap-1.5 py-1 pr-1.5 pl-3"
                      >
                        <span>{ASPECT_META[req.aspect].label}</span>
                        <span className="opacity-80">· {meta.label}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelfRequirements((prev) =>
                            prev.filter((r) => r.aspect !== req.aspect),
                          )
                        }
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
              onClick={() => setShowSelfPicker((prev) => !prev)}
              aria-expanded={showSelfPicker}
              className="app-press inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[var(--iw-border-strong)] bg-[var(--iw-surface)] px-3.5 text-xs font-semibold text-[var(--iw-brand)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>
                {showSelfPicker
                  ? "Hide specific needs"
                  : "Choose specific needs"}
              </span>
            </button>

            {showSelfPicker && (
              <div className="space-y-3 rounded-2xl border border-[var(--iw-border)] bg-[var(--iw-surface-alt)]/50 p-3.5">
                {SELF_NEED_CATEGORIES.map((cat) => (
                  <div key={cat.label} className="space-y-1.5">
                    <p className="text-[12px] font-semibold text-[var(--iw-ink-secondary)]">
                      {cat.label}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {cat.aspects
                        .filter((a) => ASPECT_KEYS.includes(a))
                        .map((aspect) => {
                          const active = selfRequirements.some(
                            (r) => r.aspect === aspect,
                          );
                          return (
                            <button
                              key={aspect}
                              type="button"
                              onClick={() =>
                                setSelfRequirements((prev) =>
                                  prev.some((r) => r.aspect === aspect)
                                    ? prev.filter((r) => r.aspect !== aspect)
                                    : [...prev, { aspect, tier: "must" }],
                                )
                              }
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

      {/* What Left Your Device Ledger BottomSheet */}
      <BottomSheet
        open={ledgerSheetOpen}
        onClose={() => setLedgerSheetOpen(false)}
        title="What left your device"
        subtitle="Logged in Singapore time (SGT)"
        maxHeight="tall"
        footer={
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClearLedger}
              disabled={sortedLedger.length === 0}
              className="app-press inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface)] px-4 text-sm font-semibold text-[var(--iw-danger-ink)] disabled:opacity-45"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Clear log</span>
            </button>
            <button
              type="button"
              onClick={() => setLedgerSheetOpen(false)}
              className="app-press min-h-[48px] rounded-xl bg-[var(--iw-brand)] px-5 text-sm font-semibold text-[var(--iw-brand-ink)]"
            >
              Done
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--iw-local-border)] bg-[var(--iw-local-soft)] p-3.5 text-[13px] text-[var(--iw-ink)]">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--iw-local)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-[var(--iw-local)]">
                Your personal details stay on this device
              </p>
              <p className="mt-0.5">
                Names, ages, and personal notes stay in your browser and never
                go to the cloud.
              </p>
            </div>
          </div>

          {sortedLedger.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--iw-border)] bg-[var(--iw-surface-alt)]/50 p-6 text-center">
              <p className="text-sm font-semibold text-[var(--iw-ink)]">
                Nothing logged yet
              </p>
              <p className="mt-1 text-[13px] text-[var(--iw-ink-secondary)]">
                Check a place or add a note to see what runs locally vs. in the
                cloud.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {sortedLedger.map((entry) => {
                const badge = getSourceBadge(entry.inferenceSource);
                const BadgeIcon = badge.Icon;
                return (
                  <li
                    key={entry.id}
                    className="rounded-xl border border-[var(--iw-border)] bg-[var(--iw-surface)] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-semibold ${badge.classes}`}
                      >
                        <BadgeIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>{badge.label}</span>
                      </span>
                      <time
                        dateTime={entry.timestampUtc}
                        className="font-mono text-xs text-[var(--iw-ink-muted)] tabular-nums"
                      >
                        {formatSingaporeTime(entry.timestampUtc)}
                      </time>
                    </div>

                    <p className="mt-2 text-sm font-semibold text-[var(--iw-ink)]">
                      {entry.taskName}
                    </p>
                    <p className="mt-1 rounded-lg bg-[var(--iw-surface-alt)] px-2.5 py-2 text-xs text-[var(--iw-ink-secondary)]">
                      {entry.payloadSummary}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--iw-ink-muted)]">
                      <span>Model: {entry.modelName}</span>
                      <span>
                        Personal data:{" "}
                        {entry.containedPersonalData
                          ? "Stayed on device"
                          : "None sent"}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
