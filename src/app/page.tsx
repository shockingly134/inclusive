"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowLeft, Info } from "lucide-react";
import {
  checkOnDeviceNanoStatus,
  isCloudAiReady,
  type OnDeviceNanoStatus,
} from "@/ai/firebase-client";
import {
  discoverVenueSources,
  extractPhotoEvidence,
  extractTextEvidence,
  extractVideoEvidenceFromKeyFrames,
  extractVideoEvidenceFromYouTube,
  generateVenueQuestions,
  parseMemberNoteOnDevice,
  suggestSingaporeAlternatives,
  writeFamilySummaryOnDevice,
  type PhotoInspectionItem,
} from "@/ai/tasks";
import { AppShell, type AppTabId } from "@/components/AppShell";
import { FamilyTab } from "@/components/FamilyTab";
import {
  JourneyForm,
  type FindSubmitPayload,
  type VetSubmitPayload,
} from "@/components/JourneyForm";
import {
  DEFAULT_PIPELINE_STEPS,
  PipelineProgress,
  type PipelineStepId,
  type PipelineStepState,
  type PipelineStepStatus,
} from "@/components/PipelineProgress";
import { ProfileTab, type ProfileHealthStatus } from "@/components/ProfileTab";
import { RankedAlternativesList } from "@/components/RankedAlternativesList";
import { ResultsDashboard } from "@/components/ResultsDashboard";
import { ReviewsTab } from "@/components/ReviewsTab";
import {
  DISABILITY_PRESETS,
  mergeMembersToAnonymousRequirements,
  sanitizeUiCopy,
} from "@/core";
import type {
  AnonymousRequirementSet,
  ApiResponse,
  AspectKey,
  FamilyGroup,
  GroupMember,
  JourneyContext,
  PlanRefinementDelta,
  PracticalFix,
  PrivacyLedgerEntry,
  RankedVenueResult,
  RawPhotoClaim,
  RawTextClaim,
  RawVideoClaim,
  RequirementItem,
  VenueEvaluationResult,
  VenueSnapshot,
} from "@/core/types";
import {
  appendLedgerEntry,
  clearLedger,
  deleteMember,
  ensureSeededDefaultGroup,
  listGroups,
  listLedgerEntries,
  listMembers,
  saveGroup,
  saveMember,
  seedDemoCommunity,
} from "@/lib/idb-store";
import type { ExtractedVideoKeyFrame } from "@/lib/media-utils";

type PlansMode = "vet" | "find";

const SELF_PROFILE_STORAGE_KEY = "inclusiwe:self-profile";

interface StoredSelfProfile {
  selfMember: GroupMember | null;
  includeSelfInPlans: boolean;
}

function loadStoredSelfProfile(): StoredSelfProfile {
  if (typeof window === "undefined") {
    return { selfMember: null, includeSelfInPlans: true };
  }
  try {
    const raw = window.localStorage.getItem(SELF_PROFILE_STORAGE_KEY);
    if (!raw) return { selfMember: null, includeSelfInPlans: true };
    const parsed = JSON.parse(raw) as Partial<StoredSelfProfile>;
    return {
      selfMember:
        parsed.selfMember && typeof parsed.selfMember === "object"
          ? {
              ...parsed.selfMember,
              id: "self-profile",
              name: "Me",
            }
          : null,
      includeSelfInPlans:
        typeof parsed.includeSelfInPlans === "boolean"
          ? parsed.includeSelfInPlans
          : true,
    };
  } catch {
    return { selfMember: null, includeSelfInPlans: true };
  }
}

function saveStoredSelfProfile(data: StoredSelfProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SELF_PROFILE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

function getDefaultPlannedSgtUtc(): string {
  const now = new Date();
  const next = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  next.setMinutes(0, 0, 0);
  return next.toISOString();
}

function makeInitialJourney(): JourneyContext {
  return {
    plannedAtUtc: getDefaultPlannedSgtUtc(),
    transportMode: "mrt_bus",
    stayDuration: "meal_1_to_2h",
    maxTravelMins: 40,
    budgetPerPersonSgd: 35,
    groupSize: 2,
    expectRainOrHeat: true,
    originLabel: "Central Singapore",
  };
}

function createId(prefix: string): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function fetchJsonApi<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = (await res.json()) as ApiResponse<T>;
  if (!res.ok || "error" in body) {
    const message =
      "error" in body
        ? body.error.message
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return body.data;
}

export default function InclusiWEPage() {
  const [activeTab, setActiveTab] = useState<AppTabId>("plans");
  const [plansMode, setPlansMode] = useState<PlansMode>("vet");

  // Environment & AI status
  const [health, setHealth] = useState<ProfileHealthStatus | null>(null);
  const [nanoStatus, setNanoStatus] =
    useState<OnDeviceNanoStatus>("unavailable");

  // IndexedDB Companion state
  const [groups, setGroups] = useState<FamilyGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string>("");
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [selfMember, setSelfMember] = useState<GroupMember | null>(null);
  const [includeSelfInPlans, setIncludeSelfInPlans] = useState(true);

  // Privacy Ledger
  const [ledgerEntries, setLedgerEntries] = useState<PrivacyLedgerEntry[]>([]);

  // Journey & Plans inputs
  const [venueQuery, setVenueQuery] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [uploadedFrames, setUploadedFrames] = useState<
    ExtractedVideoKeyFrame[]
  >([]);
  const [activity, setActivity] = useState("casual family dinner");
  const [area, setArea] = useState("Tiong Bahru");
  const [radiusMeters, setRadiusMeters] = useState(3000);
  const [journey, setJourney] = useState<JourneyContext>(makeInitialJourney);

  // Refinements applied via RefinementChat
  const [extraRequirements, setExtraRequirements] = useState<RequirementItem[]>(
    [],
  );
  const [removedAspects, setRemovedAspects] = useState<AspectKey[]>([]);

  // Live pipeline state
  const [isRunning, setIsRunning] = useState(false);
  const [isReevaluating, setIsReevaluating] = useState(false);
  const [pipelineSteps, setPipelineSteps] = useState<PipelineStepState[]>(
    DEFAULT_PIPELINE_STEPS,
  );
  const [showPipeline, setShowPipeline] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  // Vet result state
  const [vetResult, setVetResult] = useState<{
    evaluation: VenueEvaluationResult;
    reusedCachedCount: number;
    familySummary: string;
    summaryInferenceSource: "on_device" | "local_template";
    venueQuestions: string[];
    analyzedYoutubeUrl: string | null;
    wrongVenueVideo: boolean;
  } | null>(null);

  // Find & Rank result state
  const [rankedResults, setRankedResults] = useState<RankedVenueResult[] | null>(
    null,
  );
  const [lastFindArea, setLastFindArea] = useState<string>("");

  const refreshLedger = useCallback(async () => {
    const entries = await listLedgerEntries(120);
    setLedgerEntries(entries);
  }, []);

  const logLocalPrivacyAction = useCallback(
    async (
      entry: Omit<PrivacyLedgerEntry, "id" | "timestampUtc">,
    ): Promise<void> => {
      await appendLedgerEntry({
        id: createId("ledger"),
        timestampUtc: new Date().toISOString(),
        ...entry,
      });
    },
    [],
  );

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const [seededGroup, allLedger, nano] = await Promise.all([
        ensureSeededDefaultGroup(),
        listLedgerEntries(120),
        checkOnDeviceNanoStatus(),
      ]);

      if (!active) return;

      const allGroups = await listGroups();
      const targetGroupId = seededGroup.id || allGroups[0]?.id || "";
      const groupMembers = targetGroupId
        ? await listMembers(targetGroupId)
        : [];

      if (!active) return;

      setGroups(allGroups);
      setActiveGroupId(targetGroupId);
      setMembers(groupMembers);
      setSelectedMemberIds(groupMembers.map((m) => m.id));
      setLedgerEntries(allLedger);
      setNanoStatus(nano);

      const storedSelf = loadStoredSelfProfile();
      setSelfMember(storedSelf.selfMember);
      setIncludeSelfInPlans(storedSelf.includeSelfInPlans);

      try {
        const res = await fetch("/api/health");
        if (res.ok) {
          const json = (await res.json()) as ApiResponse<ProfileHealthStatus>;
          if ("data" in json && active) {
            setHealth(json.data);
          }
        }
      } catch {
        // Ignore transient health fetch error
      }
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const handleSelectGroup = useCallback(async (groupId: string) => {
    setActiveGroupId(groupId);
    const nextMembers = await listMembers(groupId);
    setMembers(nextMembers);
    setSelectedMemberIds(nextMembers.map((m) => m.id));
  }, []);

  const handleLoadDemoCommunity = useCallback(async () => {
    const result = await seedDemoCommunity();
    const tanGroupId = result.defaultGroupId || "demo-group-tan";
    const tanMembers = await listMembers(tanGroupId);
    setGroups(result.groups);
    setActiveGroupId(tanGroupId);
    setMembers(tanMembers);
    setSelectedMemberIds(
      result.defaultSelectedIds.length > 0
        ? result.defaultSelectedIds
        : ["demo-member-ahma", "demo-member-lucas"],
    );
  }, []);

  const handleCreateGroup = useCallback(async (name: string) => {
    const now = new Date().toISOString();
    const newGroup: FamilyGroup = {
      id: createId("group"),
      name: name.trim(),
      createdAtUtc: now,
      updatedAtUtc: now,
    };
    await saveGroup(newGroup);
    const updatedGroups = await listGroups();
    setGroups(updatedGroups);
    setActiveGroupId(newGroup.id);
    setMembers([]);
    setSelectedMemberIds([]);
  }, []);

  const handleSaveMember = useCallback(
    async (member: GroupMember) => {
      await saveMember(member);
      const updated = await listMembers(activeGroupId);
      setMembers(updated);
      setSelectedMemberIds((prev) =>
        prev.includes(member.id) ? prev : [...prev, member.id],
      );
      await refreshLedger();
    },
    [activeGroupId, refreshLedger],
  );

  const handleDeleteMember = useCallback(
    async (memberId: string) => {
      await deleteMember(memberId);
      const updated = await listMembers(activeGroupId);
      setMembers(updated);
      setSelectedMemberIds((prev) => prev.filter((id) => id !== memberId));
    },
    [activeGroupId],
  );

  const handleToggleMember = useCallback((memberId: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId],
    );
  }, []);

  const selectedMembers = useMemo(
    () => members.filter((m) => selectedMemberIds.includes(m.id)),
    [members, selectedMemberIds],
  );

  const effectiveMembers = useMemo(
    () =>
      includeSelfInPlans &&
      selfMember &&
      selfMember.parsedRequirements.length > 0
        ? [...selectedMembers, selfMember]
        : selectedMembers,
    [selectedMembers, includeSelfInPlans, selfMember],
  );

  const handleSaveSelfMember = useCallback(
    (member: GroupMember) => {
      const normalized: GroupMember = {
        ...member,
        id: "self-profile",
        name: "Me",
        groupId: member.groupId || activeGroupId || "self",
        updatedAtUtc: new Date().toISOString(),
      };
      setSelfMember(normalized);
      saveStoredSelfProfile({
        selfMember: normalized,
        includeSelfInPlans,
      });
    },
    [activeGroupId, includeSelfInPlans],
  );

  const handleToggleIncludeSelf = useCallback(
    (include: boolean) => {
      setIncludeSelfInPlans(include);
      saveStoredSelfProfile({
        selfMember,
        includeSelfInPlans: include,
      });
    },
    [selfMember],
  );

  useEffect(() => {
    if (effectiveMembers.length > 0) {
      setJourney((prev) =>
        prev.groupSize === effectiveMembers.length
          ? prev
          : { ...prev, groupSize: effectiveMembers.length },
      );
    }
  }, [effectiveMembers.length]);

  const anonymousRequirements = useMemo<AnonymousRequirementSet>(() => {
    const base = mergeMembersToAnonymousRequirements(
      effectiveMembers,
      extraRequirements,
    );
    if (removedAspects.length === 0) return base;
    const removedSet = new Set<AspectKey>(removedAspects);
    return {
      ...base,
      items: base.items.filter((i) => !removedSet.has(i.aspect)),
    };
  }, [effectiveMembers, extraRequirements, removedAspects]);

  const handleQuickApplyStarterPreset = async (presetId: string) => {
    const preset = DISABILITY_PRESETS.find((p) => p.id === presetId);
    if (!preset || !activeGroupId) return;
    const now = new Date().toISOString();
    const member: GroupMember = {
      id: createId("member"),
      groupId: activeGroupId,
      name: preset.label.split("/")[0].trim(),
      age: presetId === "older_adult_fatigue" ? 75 : null,
      rawNote: "",
      parsedRequirements: preset.requirements,
      presetId: preset.id,
      updatedAtUtc: now,
    };
    await handleSaveMember(member);
  };

  const updateStep = useCallback(
    (id: PipelineStepId, status: PipelineStepStatus, detail?: string) => {
      setPipelineSteps((prev) =>
        prev.map((step) =>
          step.id === id ? { ...step, status, detail } : step,
        ),
      );
    },
    [],
  );

  const resetPipeline = useCallback(() => {
    setPipelineSteps(
      DEFAULT_PIPELINE_STEPS.map((s) => ({ ...s, status: "pending" })),
    );
    setShowPipeline(true);
    setRunError(null);
  }, []);

  const runVetPipeline = useCallback(
    async (opts: {
      query: string;
      placeId?: string;
      ytUrl?: string;
      frames?: ExtractedVideoKeyFrame[];
      activeJourney?: JourneyContext;
      activeReqs?: AnonymousRequirementSet;
    }) => {
      const targetJourney = opts.activeJourney ?? journey;
      const targetReqs = opts.activeReqs ?? anonymousRequirements;
      const framesToUse = opts.frames ?? uploadedFrames;
      const userYtUrl = (opts.ytUrl ?? youtubeUrl).trim();

      setIsRunning(true);
      resetPipeline();
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      try {
        updateStep(
          "anonymizer",
          "active",
          `Grouping ${targetReqs.items.length} anonymous ${targetReqs.items.length === 1 ? "need" : "needs"} on your device`,
        );
        await logLocalPrivacyAction({
          taskName: "OnDevice_anonymize_requirements",
          inferenceSource: "on_device",
          modelName: "pure-ts-anonymizer",
          payloadSummary: `Combined ${targetReqs.memberCount} local ${targetReqs.memberCount === 1 ? "profile" : "profiles"} into ${targetReqs.items.length} anonymous place checks (no personal details)`,
          containedPersonalData: false,
          status: "allowed",
        });
        updateStep(
          "anonymizer",
          "done",
          `${targetReqs.items.length} anonymous ${targetReqs.items.length === 1 ? "need" : "needs"} ready`,
        );

        updateStep("cache", "active", "Checking saved community notes…");
        updateStep("maps", "active", "Looking up the place and nearest MRT walk…");

        const snapshotData = await fetchJsonApi<{
          snapshot: VenueSnapshot;
          cachedEvidence: unknown[];
          communityReviewsCount: number;
          fromSnapshotCache: boolean;
        }>("/api/places/snapshot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(opts.placeId ? { placeId: opts.placeId } : { query: opts.query }),
          }),
        });

        await logLocalPrivacyAction({
          taskName: "Server_maps_snapshot",
          inferenceSource: "server_maps",
          modelName: "google-places-routes-v1",
          payloadSummary: `Loaded public place and route details for "${snapshotData.snapshot.name}"`,
          containedPersonalData: false,
          status: "allowed",
        });

        updateStep(
          "cache",
          "done",
          `${snapshotData.cachedEvidence.length} saved ${snapshotData.cachedEvidence.length === 1 ? "note" : "notes"}, ${snapshotData.communityReviewsCount} community ${snapshotData.communityReviewsCount === 1 ? "review" : "reviews"}`,
        );
        updateStep(
          "maps",
          "done",
          snapshotData.snapshot.nearestStation
            ? `Nearest MRT: ${snapshotData.snapshot.nearestStation.name}`
            : `Loaded ${snapshotData.snapshot.name}`,
        );

        const aspectsToCheck: AspectKey[] =
          targetReqs.items.length > 0
            ? targetReqs.items.map((i) => i.aspect)
            : [
                "entrance_steps",
                "ramp",
                "toilet_accessible",
                "seating",
                "aisle_space",
                "noise",
                "walk_shelter",
              ];

        let rawTextClaims: RawTextClaim[] = [];
        let rawPhotoClaims: RawPhotoClaim[] = [];
        let rawVideoClaims: RawVideoClaim[] = [];
        let wrongVenueVideo = false;
        let webUrls: string[] = [];
        let analyzedYoutubeUrl: string | null = userYtUrl || null;

        const cloudAiAvailable =
          isCloudAiReady() && health?.geminiConfigured !== false;

        if (cloudAiAvailable) {
          updateStep(
            "gemini_cloud",
            "active",
            "Reading reviews, photos, and walkthrough videos…",
          );

          const discovered = await discoverVenueSources({
            name: snapshotData.snapshot.name,
            address: snapshotData.snapshot.address,
            aspects: aspectsToCheck,
          }).catch(() => ({ webUrls: [], youtubeUrls: [] }));

          webUrls = discovered.webUrls;
          if (!analyzedYoutubeUrl && discovered.youtubeUrls.length > 0) {
            analyzedYoutubeUrl = discovered.youtubeUrls[0];
          }

          const topPhotos = snapshotData.snapshot.photos.slice(0, 3);
          const photoPayloads = await Promise.all(
            topPhotos.map(async (p): Promise<PhotoInspectionItem | null> => {
              try {
                const res = await fetch(
                  `/api/places/photo?name=${encodeURIComponent(p.name)}&maxWidthPx=800&format=base64`,
                );
                if (!res.ok) return null;
                const json = (await res.json()) as ApiResponse<{
                  mimeType: string;
                  base64: string;
                }>;
                if (!("data" in json)) return null;
                return {
                  base64: json.data.base64,
                  mimeType: json.data.mimeType,
                  photoRef: p.name,
                };
              } catch {
                return null;
              }
            }),
          );
          const validPhotos = photoPayloads.filter(
            (p): p is PhotoInspectionItem => p !== null,
          );

          const [textOutcome, photoOutcome, videoOutcome] =
            await Promise.allSettled([
              extractTextEvidence({
                name: snapshotData.snapshot.name,
                address: snapshotData.snapshot.address,
                urls: webUrls,
                reviews: snapshotData.snapshot.reviews,
                aspects: aspectsToCheck,
              }),
              validPhotos.length > 0
                ? extractPhotoEvidence({
                    name: snapshotData.snapshot.name,
                    photos: validPhotos,
                    aspects: aspectsToCheck,
                  })
                : Promise.resolve([] as RawPhotoClaim[]),
              framesToUse.length > 0
                ? extractVideoEvidenceFromKeyFrames({
                    name: snapshotData.snapshot.name,
                    address: snapshotData.snapshot.address,
                    frames: framesToUse.map((f) => ({
                      timestamp: f.timestamp,
                      base64: f.base64,
                      mimeType: f.mimeType,
                      dataUrl: f.dataUrl,
                    })),
                    aspects: aspectsToCheck,
                  })
                : analyzedYoutubeUrl
                  ? extractVideoEvidenceFromYouTube({
                      name: snapshotData.snapshot.name,
                      address: snapshotData.snapshot.address,
                      youtubeUrl: analyzedYoutubeUrl,
                      aspects: aspectsToCheck,
                    })
                  : Promise.resolve({ wrongVenue: false, claims: [] }),
            ]);

          if (textOutcome.status === "fulfilled") {
            rawTextClaims = textOutcome.value;
          }
          if (photoOutcome.status === "fulfilled") {
            rawPhotoClaims = photoOutcome.value;
          }
          if (videoOutcome.status === "fulfilled") {
            wrongVenueVideo = videoOutcome.value.wrongVenue;
            rawVideoClaims = videoOutcome.value.claims;
          }

          updateStep(
            "gemini_cloud",
            "done",
            `${rawTextClaims.length} ${rawTextClaims.length === 1 ? "quote" : "quotes"}, ${rawPhotoClaims.length} photo ${rawPhotoClaims.length === 1 ? "tag" : "tags"}, ${rawVideoClaims.length} video ${rawVideoClaims.length === 1 ? "note" : "notes"}`,
          );
        } else {
          updateStep(
            "gemini_cloud",
            "skipped",
            "Using Google Places details and saved community notes (server Gemini key not set)",
          );
        }

        updateStep(
          "server_gate",
          "active",
          "Checking quotes, photo tags, and calculating fit score…",
        );

        const evalData = await fetchJsonApi<{
          evaluation: VenueEvaluationResult;
          fixes: PracticalFix[];
          reusedCachedCount: number;
        }>("/api/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            snapshot: snapshotData.snapshot,
            requirements: targetReqs,
            journey: targetJourney,
            rawTextClaims,
            rawPhotoClaims,
            rawVideoClaims,
            wrongVenue: wrongVenueVideo,
            groundedUrls: webUrls,
            ...(analyzedYoutubeUrl ? { videoSourceUrl: analyzedYoutubeUrl } : {}),
          }),
        });

        await logLocalPrivacyAction({
          taskName: "Server_verbatim_gate_and_scoring",
          inferenceSource: "server_gate",
          modelName: "deterministic-pure-math-v1",
          payloadSummary: `Checked ${evalData.evaluation.verifiedClaims.length} place ${evalData.evaluation.verifiedClaims.length === 1 ? "detail" : "details"} and scored "${evalData.evaluation.venue.name}" (${Math.round(evalData.evaluation.breakdown.totalScore)}/100)`,
          containedPersonalData: false,
          status: "allowed",
        });

        updateStep(
          "server_gate",
          "done",
          `Score ${Math.round(evalData.evaluation.breakdown.totalScore)}/100 · ${evalData.evaluation.verifiedClaims.length} verified`,
        );

        updateStep(
          "local_summary",
          "active",
          "Writing family summary on your device…",
        );

        const unknownAspects = evalData.evaluation.aspectEvaluations
          .filter((a) => a.status === "unknown")
          .map((a) => a.aspect);

        const [summaryResult, questionsResult] = await Promise.all([
          writeFamilySummaryOnDevice({
            memberNames: effectiveMembers.map((m) => m.name),
            venueName: evalData.evaluation.venue.name,
            evaluation: evalData.evaluation,
          }),
          generateVenueQuestions({
            venueName: evalData.evaluation.venue.name,
            unknownAspects,
          }),
        ]);

        updateStep(
          "local_summary",
          "done",
          summaryResult.inferenceSource === "on_device"
            ? "Written on-device with Gemini Nano"
            : "Written locally in your browser",
        );

        setVetResult({
          evaluation: evalData.evaluation,
          reusedCachedCount: evalData.reusedCachedCount,
          familySummary: summaryResult.summary,
          summaryInferenceSource: summaryResult.inferenceSource,
          venueQuestions: questionsResult,
          analyzedYoutubeUrl,
          wrongVenueVideo,
        });
        setShowPipeline(false);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Couldn't check this place. Please try again.";
        setRunError(sanitizeUiCopy(message));
      } finally {
        setIsRunning(false);
        await refreshLedger();
      }
    },
    [
      journey,
      anonymousRequirements,
      uploadedFrames,
      youtubeUrl,
      effectiveMembers,
      health?.geminiConfigured,
      resetPipeline,
      updateStep,
      logLocalPrivacyAction,
      refreshLedger,
    ],
  );

  const handleSubmitVet = (payload: VetSubmitPayload) => {
    void runVetPipeline({
      query: payload.venueQuery,
      placeId: payload.placeId,
      ytUrl: payload.youtubeUrl,
      frames: payload.uploadedFrames,
    });
  };

  const reevaluateWithCurrentSnapshot = useCallback(
    async (
      nextJourney: JourneyContext,
      nextReqs: AnonymousRequirementSet,
    ): Promise<{ newTotalScore: number } | null> => {
      if (!vetResult) return null;
      setIsReevaluating(true);
      try {
        const evalData = await fetchJsonApi<{
          evaluation: VenueEvaluationResult;
          fixes: PracticalFix[];
          reusedCachedCount: number;
        }>("/api/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            snapshot: vetResult.evaluation.venue,
            requirements: nextReqs,
            journey: nextJourney,
            rawTextClaims: [],
            rawPhotoClaims: [],
            rawVideoClaims: [],
            wrongVenue: false,
            groundedUrls: [],
          }),
        });

        const unknownAspects = evalData.evaluation.aspectEvaluations
          .filter((a) => a.status === "unknown")
          .map((a) => a.aspect);

        const [summaryResult, questionsResult] = await Promise.all([
          writeFamilySummaryOnDevice({
            memberNames: effectiveMembers.map((m) => m.name),
            venueName: evalData.evaluation.venue.name,
            evaluation: evalData.evaluation,
          }),
          generateVenueQuestions({
            venueName: evalData.evaluation.venue.name,
            unknownAspects,
          }),
        ]);

        setVetResult((prev) =>
          prev
            ? {
                ...prev,
                evaluation: evalData.evaluation,
                reusedCachedCount: Math.max(
                  prev.reusedCachedCount,
                  evalData.reusedCachedCount,
                ),
                familySummary: summaryResult.summary,
                summaryInferenceSource: summaryResult.inferenceSource,
                venueQuestions: questionsResult,
              }
            : null,
        );

        await refreshLedger();
        return { newTotalScore: evalData.evaluation.breakdown.totalScore };
      } catch (err) {
        setRunError(
          err instanceof Error
            ? err.message
            : "Couldn't update the score with those changes.",
        );
        return null;
      } finally {
        setIsReevaluating(false);
      }
    },
    [vetResult, effectiveMembers, refreshLedger],
  );

  const handleApplyFix = (fix: PracticalFix) => {
    if (!fix.suggestedJourneyPatch || !vetResult) return;
    const nextJourney: JourneyContext = {
      ...vetResult.evaluation.journey,
      ...fix.suggestedJourneyPatch,
    };
    setJourney(nextJourney);
    void reevaluateWithCurrentSnapshot(nextJourney, anonymousRequirements);
  };

  const handleApplyRefinement = async (
    delta: PlanRefinementDelta,
  ): Promise<{ newTotalScore: number } | null> => {
    if (!vetResult) return null;

    const nextJourney: JourneyContext = {
      ...vetResult.evaluation.journey,
      ...delta.journeyPatch,
    };
    setJourney(nextJourney);

    const updatedExtras = [...extraRequirements];
    for (const item of delta.addOrUpdateRequirements) {
      const idx = updatedExtras.findIndex((x) => x.aspect === item.aspect);
      if (idx >= 0) {
        updatedExtras[idx] = item;
      } else {
        updatedExtras.push(item);
      }
    }
    const nextRemoved = Array.from(
      new Set([
        ...removedAspects.filter(
          (a) => !delta.addOrUpdateRequirements.some((u) => u.aspect === a),
        ),
        ...delta.removeAspects,
      ]),
    );
    setExtraRequirements(updatedExtras);
    setRemovedAspects(nextRemoved);

    const base = mergeMembersToAnonymousRequirements(
      effectiveMembers,
      updatedExtras,
    );
    const removedSet = new Set<AspectKey>(nextRemoved);
    const nextReqs: AnonymousRequirementSet = {
      ...base,
      items: base.items.filter((i) => !removedSet.has(i.aspect)),
    };

    return reevaluateWithCurrentSnapshot(nextJourney, nextReqs);
  };

  const handleSubmitFind = useCallback(
    async (payload: FindSubmitPayload) => {
      setIsRunning(true);
      setRankedResults(null);
      resetPipeline();
      setLastFindArea(payload.area);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      try {
        updateStep(
          "anonymizer",
          "active",
          `Preparing ${anonymousRequirements.items.length} anonymous ${anonymousRequirements.items.length === 1 ? "need" : "needs"}`,
        );
        await logLocalPrivacyAction({
          taskName: "OnDevice_anonymize_find_requirements",
          inferenceSource: "on_device",
          modelName: "pure-ts-anonymizer",
          payloadSummary: `Removed personal details from ${anonymousRequirements.memberCount} ${anonymousRequirements.memberCount === 1 ? "profile" : "profiles"} before searching`,
          containedPersonalData: false,
          status: "allowed",
        });
        updateStep("anonymizer", "done", "Anonymous needs ready");

        let candidates: Array<{
          placeId?: string;
          name: string;
          address?: string;
          whySuggested?: string;
        }> = [];

        const cloudAiAvailable =
          isCloudAiReady() && health?.geminiConfigured !== false;

        if (cloudAiAvailable) {
          updateStep(
            "gemini_cloud",
            "active",
            `Looking for places near ${payload.area}…`,
          );
          try {
            const suggested = await suggestSingaporeAlternatives({
              activity: payload.activity,
              area: payload.area,
              radiusMeters: payload.radiusMeters,
              journey,
              requirements: anonymousRequirements,
            });
            candidates = suggested.map((s) => ({
              name: s.name,
              address: s.address,
              whySuggested: s.whySuggested,
            }));
            updateStep(
              "gemini_cloud",
              "done",
              `Found ${candidates.length} ${candidates.length === 1 ? "place" : "places"} via Google Maps`,
            );
          } catch {
            updateStep(
              "gemini_cloud",
              "skipped",
              "Switched to Google Places search",
            );
          }
        } else {
          updateStep(
            "gemini_cloud",
            "skipped",
            "Searching via server Google Places",
          );
        }

        updateStep("cache", "active", "Checking saved community notes…");
        updateStep(
          "maps",
          "active",
          candidates.length > 0
            ? `Checking ${candidates.length} ${candidates.length === 1 ? "place" : "places"} and MRT walks…`
            : `Searching places near ${payload.area}…`,
        );
        updateStep(
          "server_gate",
          "active",
          "Ranking places by fit and travel…",
        );

        const rankData = await fetchJsonApi<{ ranked: RankedVenueResult[] }>(
          "/api/rank",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              candidates,
              activity: payload.activity,
              area: payload.area,
              radiusMeters: payload.radiusMeters,
              requirements: anonymousRequirements,
              journey,
            }),
          },
        );

        await logLocalPrivacyAction({
          taskName: "Server_rank_singapore_venues",
          inferenceSource: "server_maps",
          modelName: "pure-math-ranker-v1",
          payloadSummary: `Ranked ${rankData.ranked.length} ${rankData.ranked.length === 1 ? "place" : "places"} near "${payload.area}"`,
          containedPersonalData: false,
          status: "allowed",
        });

        setRankedResults(rankData.ranked);
        setShowPipeline(false);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Couldn't search for places right now.";
        setRunError(sanitizeUiCopy(message));
      } finally {
        setIsRunning(false);
        await refreshLedger();
      }
    },
    [
      anonymousRequirements,
      journey,
      health?.geminiConfigured,
      resetPipeline,
      updateStep,
      logLocalPrivacyAction,
      refreshLedger,
    ],
  );

  const handleDeepVetFromRank = (venue: VenueSnapshot) => {
    setVenueQuery(venue.name);
    setPlansMode("vet");
    setActiveTab("plans");
    void runVetPipeline({
      query: venue.name,
      placeId: venue.placeId,
    });
  };

  const handleClearLedger = async () => {
    await clearLedger();
    setLedgerEntries([]);
  };

  return (
    <AppShell
      activeTab={activeTab}
      onTabChange={setActiveTab}
      selectedMemberCount={effectiveMembers.length}
      nanoStatus={nanoStatus}
      ledgerCount={ledgerEntries.length}
    >
      {activeTab === "plans" && (
        <div className="space-y-6">
          {health && (!health.mapsConfigured || !health.geminiConfigured) && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--iw-warn-border)] bg-[var(--iw-warn-soft)] px-4 py-3 text-xs text-[var(--iw-warn-ink)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <p>
                Setup hint: add{" "}
                {!health.mapsConfigured && !health.geminiConfigured
                  ? "the server Google Maps key and server Gemini key"
                  : !health.mapsConfigured
                    ? "the server Google Maps key"
                    : "the server Gemini key"}{" "}
                in <code className="rounded bg-[var(--iw-surface)] px-1 py-0.5 font-mono">ENV_SETUP.md</code> for live lookups.
              </p>
            </div>
          )}

          {members.length === 0 &&
            !(plansMode === "vet" && vetResult) &&
            !(plansMode === "find" && (rankedResults !== null || isRunning)) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface)] px-4 py-3 shadow-xs">
                <span className="text-xs font-medium text-[var(--iw-ink-secondary)]">
                  Add who&apos;s coming to tailor place checks:
                </span>
                <div className="touch-rail gap-1.5">
                  {DISABILITY_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => void handleQuickApplyStarterPreset(p.id)}
                      className="touch-rail-item app-press min-h-[36px] whitespace-nowrap rounded-full border border-[var(--iw-brand-border)] bg-[var(--iw-brand-soft)] px-3 py-1 text-xs font-medium text-[var(--iw-brand)]"
                    >
                      + {p.label.split("/")[0].trim()}
                    </button>
                  ))}
                </div>
              </div>
            )}

          {!(plansMode === "vet" && vetResult && !isRunning) &&
            !(plansMode === "find" && (rankedResults !== null || isRunning)) && (
              <JourneyForm
                mode={plansMode}
                onModeChange={setPlansMode}
                venueQuery={venueQuery}
                onVenueQueryChange={setVenueQuery}
                youtubeUrl={youtubeUrl}
                onYoutubeUrlChange={setYoutubeUrl}
                uploadedFrames={uploadedFrames}
                onUploadedFramesChange={setUploadedFrames}
                activity={activity}
                onActivityChange={setActivity}
                area={area}
                onAreaChange={setArea}
                radiusMeters={radiusMeters}
                onRadiusMetersChange={setRadiusMeters}
                journey={journey}
                onJourneyChange={setJourney}
                requirements={anonymousRequirements}
                isRunning={isRunning}
                onSubmitVet={handleSubmitVet}
                onSubmitFind={handleSubmitFind}
                selectedMemberCount={effectiveMembers.length}
                onOpenFamilyTab={() => setActiveTab("family")}
              />
            )}

          {plansMode === "find" &&
            (isRunning || (runError && rankedResults === null)) && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRankedResults(null);
                    setShowPipeline(false);
                    setRunError(null);
                  }}
                  className="app-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#E6E0D5] bg-[var(--iw-surface)] px-3.5 text-xs font-medium text-[var(--iw-ink)] shadow-xs"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Back to plans</span>
                </button>
                <span className="text-xs text-[var(--iw-ink-muted)]">
                  Comparing {activity} near {lastFindArea || area}
                </span>
              </div>
            )}

          {showPipeline && (
            <PipelineProgress
              steps={pipelineSteps}
              mode={plansMode}
              venueLabel={
                plansMode === "vet" ? venueQuery.split(",")[0] : undefined
              }
            />
          )}

          {runError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] p-4 text-sm text-[var(--iw-danger-ink)]"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <p className="font-semibold">Couldn&apos;t finish the check</p>
                  <p className="mt-0.5 text-xs">{runError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRunError(null);
                  setShowPipeline(false);
                }}
                className="app-press shrink-0 rounded-full border border-[var(--iw-danger-border)] bg-[var(--iw-surface)] px-3 py-1 text-xs font-medium text-[var(--iw-danger-ink)]"
              >
                Dismiss
              </button>
            </div>
          )}

          {plansMode === "vet" && vetResult && !isRunning && (
            <ResultsDashboard
              evaluation={vetResult.evaluation}
              reusedCachedCount={vetResult.reusedCachedCount}
              familySummary={vetResult.familySummary}
              summaryInferenceSource={vetResult.summaryInferenceSource}
              venueQuestions={vetResult.venueQuestions}
              youtubeUrl={vetResult.analyzedYoutubeUrl}
              uploadedFrames={uploadedFrames.map((f) => ({
                timestamp: f.timestamp,
                dataUrl: f.dataUrl,
              }))}
              wrongVenueVideo={vetResult.wrongVenueVideo}
              isReevaluating={isReevaluating}
              onApplyFix={handleApplyFix}
              onApplyRefinement={handleApplyRefinement}
              onBackToPlans={() => setVetResult(null)}
            />
          )}

          {plansMode === "find" && rankedResults !== null && !isRunning && (
            <RankedAlternativesList
              ranked={rankedResults}
              areaLabel={lastFindArea}
              onDeepVet={handleDeepVetFromRank}
              onBackToPlans={() => {
                setRankedResults(null);
                setShowPipeline(false);
                setRunError(null);
              }}
            />
          )}
        </div>
      )}

      {activeTab === "family" && (
        <FamilyTab
          groups={groups}
          activeGroupId={activeGroupId}
          members={members}
          selectedMemberIds={selectedMemberIds}
          onSelectGroup={(id) => void handleSelectGroup(id)}
          onCreateGroup={(name) => void handleCreateGroup(name)}
          onSaveMember={(m) => void handleSaveMember(m)}
          onDeleteMember={(id) => void handleDeleteMember(id)}
          onToggleMember={handleToggleMember}
          anonymousPreview={anonymousRequirements}
          nanoStatus={nanoStatus}
          onParseNoteOnDevice={parseMemberNoteOnDevice}
          onLoadDemoCommunity={handleLoadDemoCommunity}
          onProceedToPlans={() => setActiveTab("plans")}
        />
      )}

      {activeTab === "reviews" && (
        <ReviewsTab
          initialPlaceId={vetResult?.evaluation.placeId}
          initialPlaceName={vetResult?.evaluation.venue.name}
          onLedgerUpdated={() => void refreshLedger()}
        />
      )}

      {activeTab === "profile" && (
        <ProfileTab
          nanoStatus={nanoStatus}
          ledgerEntries={ledgerEntries}
          onClearLedger={() => void handleClearLedger()}
          health={health}
          firebaseReady={isCloudAiReady()}
          selfMember={selfMember}
          onSaveSelfMember={handleSaveSelfMember}
          includeSelfInPlans={includeSelfInPlans}
          onToggleIncludeSelf={handleToggleIncludeSelf}
          onParseNoteOnDevice={parseMemberNoteOnDevice}
        />
      )}
    </AppShell>
  );
}
