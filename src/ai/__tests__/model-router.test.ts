import { describe, expect, it, vi } from "vitest";
import {
  OnDevicePrivacyError,
  normalizeToolsForRest,
  runRoutedModel,
  verifyOnDeviceSource,
  type AiResponseLike,
  type ModelFactoryParams,
} from "@/ai/model-router";
import {
  discoverVenueSources,
  extractGroundedUrlsFromResponse,
  parseMemberNoteOnDevice,
  speakTextReadAloud,
  writeFamilySummaryOnDevice,
} from "@/ai/tasks";
import type {
  PrivacyLedgerEntry,
  VenueEvaluationResult,
} from "@/core/types";

function makeMockResponse(
  overrides: Partial<{
    text: string;
    inferenceSource: unknown;
    candidates: AiResponseLike["candidates"];
  }>,
): AiResponseLike {
  return {
    text: () => overrides.text ?? "",
    inlineDataParts: () => undefined,
    inferenceSource: overrides.inferenceSource as AiResponseLike["inferenceSource"],
    candidates: overrides.candidates ?? [],
  };
}

function makeSampleEvaluation(): VenueEvaluationResult {
  return {
    placeId: "place-sg-001",
    venue: {
      placeId: "place-sg-001",
      name: "Tiong Bahru Bakery",
      address: "56 Eng Hoon St, Singapore 160056",
      lat: 1.2845,
      lng: 103.8336,
      priceLevel: "PRICE_LEVEL_MODERATE",
      accessibilityOptions: {
        wheelchairAccessibleEntrance: true,
      },
      reviews: [],
      photos: [],
      nearestStation: null,
      walkingRoute: null,
      fetchedAtUtc: "2026-12-05T04:00:00.000Z",
    },
    requirements: {
      items: [
        { aspect: "entrance_steps", tier: "critical_must" },
        { aspect: "noise", tier: "must" },
        { aspect: "toilet_accessible", tier: "must" },
      ],
      hasMobilityOrStaminaNeed: true,
      requirementHash: "hash-abc",
      memberCount: 2,
    },
    journey: {
      plannedAtUtc: "2026-12-05T05:00:00.000Z",
      transportMode: "taxi_grab",
      stayDuration: "meal_1_to_2h",
      maxTravelMins: 30,
      budgetPerPersonSgd: 30,
      groupSize: 2,
      expectRainOrHeat: true,
      originLabel: "Bishan MRT",
    },
    verdict: "workable_with_tweaks",
    // Intentionally include banned words in raw fixture to prove T7 sanitizer removes them.
    verdictLabel: "Accessible and suitable with safe tweaks",
    breakdown: {
      venueScore: 76,
      journeyScore: 84,
      budgetScore: 90,
      evidenceScore: 70,
      blockerMultiplier: 1,
      totalScore: 79,
      criticalBlockers: [],
      mustBlockers: [],
      estimatedCostPerPersonSgd: 28,
      explanationLines: [],
    },
    aspectEvaluations: [
      {
        aspect: "entrance_steps",
        tier: "critical_must",
        status: "confirmed",
        evidenceScore: 0.85,
        weight: 5,
        isUnresolvedBlocker: false,
        claims: [],
        summaryLine: "Step-free accessible entrance observed",
      },
      {
        aspect: "noise",
        tier: "must",
        status: "concern",
        evidenceScore: -0.6,
        weight: 3,
        isUnresolvedBlocker: false,
        claims: [],
        summaryLine: "Busy coffee grinder sound makes conversation less safe or suitable at noon",
      },
      {
        aspect: "toilet_accessible",
        tier: "must",
        status: "unknown",
        evidenceScore: -0.25,
        weight: 3,
        isUnresolvedBlocker: false,
        claims: [],
        summaryLine: "No verified restroom evidence yet",
      },
    ],
    verifiedClaims: [],
    rejectedClaims: [],
    fixes: [
      {
        id: "fix-1",
        category: "time_shift",
        title: "Visit before 11am for a calmer accessible and safe table",
        description: "Morning hours have lighter crowd noise.",
        scoreDelta: 8,
        projectedTotalScore: 87,
      },
    ],
    communityEvidenceCount: 1,
    evaluatedAtUtc: "2026-12-05T04:01:00.000Z",
  };
}

describe("verifyOnDeviceSource", () => {
  it('accepts strictly "on_device"', () => {
    expect(() => verifyOnDeviceSource("on_device")).not.toThrow();
  });

  it('rejects "in_cloud" with CLOUD_LEAK_BLOCKED', () => {
    expect(() => verifyOnDeviceSource("in_cloud")).toThrow(
      OnDevicePrivacyError,
    );
    try {
      verifyOnDeviceSource("in_cloud");
    } catch (err) {
      expect(err).toBeInstanceOf(OnDevicePrivacyError);
      expect((err as OnDevicePrivacyError).code).toBe("CLOUD_LEAK_BLOCKED");
      expect((err as OnDevicePrivacyError).observedSource).toBe("in_cloud");
    }
  });

  it("rejects missing, null, empty, or unexpected inferenceSource values", () => {
    for (const invalid of [undefined, null, "", "unknown", "hybrid", 42]) {
      expect(() => verifyOnDeviceSource(invalid)).toThrow(OnDevicePrivacyError);
    }
  });
});

describe("runRoutedModel ONLY_ON_DEVICE privacy enforcement", () => {
  it('discards output reporting inferenceSource: "in_cloud" and logs blocked_fail_closed', async () => {
    const ledgerEntries: PrivacyLedgerEntry[] = [];
    let capturedFactoryParams: ModelFactoryParams | null = null;

    const promise = runRoutedModel({
      taskName: "T1_parse_member_note",
      mode: "ONLY_ON_DEVICE",
      contents: "Private note about Grandma Lim, 79",
      payloadSummary: "1 private note parsed locally (stayed on device)",
      containedPersonalData: true,
      modelFactory: (params) => {
        capturedFactoryParams = params;
        return {
          generateContent: async () => ({
            response: makeMockResponse({
              text: '{"requirements":[{"aspect":"seating","tier":"must"}]}',
              inferenceSource: "in_cloud",
            }),
          }),
        };
      },
      ledgerWriter: async (entry) => {
        ledgerEntries.push(entry);
      },
    });

    await expect(promise).rejects.toThrow(OnDevicePrivacyError);

    expect(capturedFactoryParams).not.toBeNull();
    expect(capturedFactoryParams!.mode).toBe("ONLY_ON_DEVICE");
    expect(capturedFactoryParams!.modelName).toBe("gemini-nano");

    // Ledger must record blocked_fail_closed and never contain raw note text.
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].inferenceSource).toBe("blocked_fail_closed");
    expect(ledgerEntries[0].status).toBe("blocked");
    expect(ledgerEntries[0].containedPersonalData).toBe(true);
    expect(ledgerEntries[0].payloadSummary).not.toContain("Grandma Lim");
  });

  it("never calls /api/ai/run when Chrome Nano is unavailable on ONLY_ON_DEVICE", async () => {
    const ledgerEntries: PrivacyLedgerEntry[] = [];
    const fetchSpy = vi.fn();

    await expect(
      runRoutedModel({
        taskName: "T1_parse_member_note",
        mode: "ONLY_ON_DEVICE",
        contents: "Private note about Uncle Tan",
        payloadSummary: "1 private note parsed locally",
        containedPersonalData: true,
        fetchImpl: fetchSpy as unknown as typeof fetch,
        ledgerWriter: async (entry) => {
          ledgerEntries.push(entry);
        },
      }),
    ).rejects.toThrow(OnDevicePrivacyError);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].inferenceSource).toBe("blocked_fail_closed");
    expect(ledgerEntries[0].status).toBe("blocked");
  });

  it("blocks ONLY_IN_CLOUD if containedPersonalData is true (defense-in-depth)", async () => {
    const ledgerEntries: PrivacyLedgerEntry[] = [];
    const modelFactory = vi.fn();

    await expect(
      runRoutedModel({
        taskName: "illegal_cloud_call",
        mode: "ONLY_IN_CLOUD",
        contents: "should never execute",
        payloadSummary: "blocked test",
        containedPersonalData: true,
        modelFactory,
        ledgerWriter: async (entry) => {
          ledgerEntries.push(entry);
        },
      }),
    ).rejects.toThrow(OnDevicePrivacyError);

    expect(modelFactory).not.toHaveBeenCalled();
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].inferenceSource).toBe("blocked_fail_closed");
    expect(ledgerEntries[0].status).toBe("blocked");
  });

  it("allows T1 parseMemberNoteOnDevice when response reports on_device", async () => {
    const ledgerEntries: PrivacyLedgerEntry[] = [];

    const result = await parseMemberNoteOnDevice(
      {
        rawNote: "Uses walking frame, tires after 10 mins, needs step-free entry",
        age: 79,
      },
      {
        modelFactory: () => ({
          generateContent: async () => ({
            response: makeMockResponse({
              text: JSON.stringify({
                requirements: [
                  {
                    aspect: "entrance_steps",
                    tier: "critical_must",
                    reason: "step-free entrance required",
                  },
                  {
                    aspect: "seating",
                    tier: "must",
                    reason: "rest seating needed",
                  },
                ],
              }),
              inferenceSource: "on_device",
            }),
          }),
        }),
        ledgerWriter: async (entry) => {
          ledgerEntries.push(entry);
        },
      },
    );

    expect(result.inferenceSource).toBe("on_device");
    expect(result.requirements).toHaveLength(2);
    expect(result.requirements[0].aspect).toBe("entrance_steps");
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].inferenceSource).toBe("on_device");
    expect(ledgerEntries[0].status).toBe("allowed");
    expect(ledgerEntries[0].payloadSummary).not.toContain("walking frame");
  });
});

describe("ONLY_IN_CLOUD direct server proxy (/api/ai/run)", () => {
  it("routes public calls to POST /api/ai/run with snake_case tools and logs in_cloud", async () => {
    const ledgerEntries: PrivacyLedgerEntry[] = [];
    const fetchSpy = vi.fn(async (_url: string, init?: RequestInit) => {
      const parsedBody = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      expect(parsedBody.tools).toEqual([
        { google_search: {} },
        { google_maps: {} },
      ]);
      expect(parsedBody.taskName).toBe("T2_discover_venue_sources");

      return new Response(
        JSON.stringify({
          data: {
            text: '{"summary":"Found official page"}',
            groundingMetadata: {
              groundingChunks: [
                {
                  web: {
                    uri: "https://www.nationalgallery.sg/visit",
                    title: "National Gallery Visit",
                  },
                },
              ],
            },
            modelUsed: "gemini-3.5-flash-lite",
            inferenceSource: "in_cloud",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const discovered = await discoverVenueSources(
      {
        name: "National Gallery Singapore",
        address: "1 St Andrew's Rd, Singapore 178957",
        aspects: ["entrance_steps", "building_lift"],
      },
      {
        fetchImpl: fetchSpy as unknown as typeof fetch,
        ledgerWriter: async (entry) => {
          ledgerEntries.push(entry);
        },
      },
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe("/api/ai/run");
    expect(discovered.webUrls).toEqual(["https://www.nationalgallery.sg/visit"]);
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].inferenceSource).toBe("in_cloud");
    expect(ledgerEntries[0].status).toBe("allowed");
  });

  it("normalizes camelCase tools to Gemini REST snake_case", () => {
    expect(
      normalizeToolsForRest([
        { googleSearch: {} },
        { googleMaps: {} },
        { urlContext: {} },
      ]),
    ).toEqual([
      { google_search: {} },
      { google_maps: {} },
      { url_context: {} },
    ]);
  });
});

describe("T7 writeFamilySummaryOnDevice local template fallback", () => {
  it("never invokes cloud when on-device Nano is unavailable and emits zero banned words", async () => {
    const ledgerEntries: PrivacyLedgerEntry[] = [];
    const seenModes: string[] = [];

    const result = await writeFamilySummaryOnDevice(
      {
        memberNames: ["Ah Ma", "Mei Ling"],
        venueName: "Tiong Bahru Bakery",
        evaluation: makeSampleEvaluation(),
      },
      {
        modelFactory: (params) => {
          seenModes.push(params.mode);
          return {
            generateContent: async () => {
              throw new Error("Prompt API unavailable in this browser");
            },
          };
        },
        ledgerWriter: async (entry) => {
          ledgerEntries.push(entry);
        },
      },
    );

    // Must ONLY attempt ONLY_ON_DEVICE — never ONLY_IN_CLOUD or PREFER_ON_DEVICE.
    expect(seenModes).toEqual(["ONLY_ON_DEVICE"]);
    expect(result.inferenceSource).toBe("local_template");

    // Local template can personalize with names locally because nothing left device.
    expect(result.summary).toContain("Ah Ma");
    expect(result.summary).toContain("Tiong Bahru Bakery");

    // Word limit <= 80 words.
    const wordCount = result.summary.trim().split(/\s+/).filter(Boolean).length;
    expect(wordCount).toBeLessThanOrEqual(80);

    // ZERO banned words ("accessible", "safe", "suitable").
    expect(result.summary).not.toMatch(/\baccessible\b/i);
    expect(result.summary).not.toMatch(/\bsafe\b/i);
    expect(result.summary).not.toMatch(/\bsuitable\b/i);

    // Ledger confirms fail-closed block without leaking member names.
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].inferenceSource).toBe("blocked_fail_closed");
    expect(ledgerEntries[0].payloadSummary).not.toContain("Ah Ma");
    expect(ledgerEntries[0].payloadSummary).not.toContain("Mei Ling");
  });
});

describe("T2 URL grounding filter", () => {
  it("keeps ONLY grounded web and YouTube URLs from groundingMetadata and discards ungrounded text URLs", async () => {
    const hallucinatedUrl = "https://fake-hallucinated-blog.example.com/review";
    const hallucinatedYt = "https://www.youtube.com/watch?v=FAKEHALLUCINATED";
    const groundedWeb = "https://www.jewelchangiairport.com/en/visitor-info.html";
    const groundedMaps = "https://maps.google.com/?cid=1234567890";
    const groundedYt = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

    const mockResponse = makeMockResponse({
      text: JSON.stringify({
        summary: `Check ${hallucinatedUrl} and ${hallucinatedYt}`,
        webUrls: [hallucinatedUrl],
        youtubeUrls: [hallucinatedYt],
      }),
      inferenceSource: "in_cloud",
      candidates: [
        {
          index: 0,
          content: { role: "model", parts: [{ text: "" }] },
          groundingMetadata: {
            groundingChunks: [
              { web: { uri: groundedWeb, title: "Jewel Visitor Info" } },
              { web: { uri: groundedYt, title: "Jewel Walkthrough Video" } },
              { maps: { uri: groundedMaps, title: "Jewel Changi Airport" } },
              { web: { uri: "javascript:alert(1)", title: "Invalid Scheme" } },
            ],
          },
        },
      ],
    });

    // Direct pure helper check
    const direct = extractGroundedUrlsFromResponse(mockResponse);
    expect(direct.webUrls).toEqual([groundedWeb, groundedMaps]);
    expect(direct.youtubeUrls).toEqual([groundedYt]);
    expect(direct.webUrls).not.toContain(hallucinatedUrl);
    expect(direct.youtubeUrls).not.toContain(hallucinatedYt);

    // End-to-end discoverVenueSources check
    const ledgerEntries: PrivacyLedgerEntry[] = [];
    const discovered = await discoverVenueSources(
      {
        name: "Jewel Changi Airport",
        address: "78 Airport Blvd, Singapore 819666",
        aspects: ["entrance_steps", "building_lift", "noise"],
      },
      {
        modelFactory: () => ({
          generateContent: async () => ({ response: mockResponse }),
        }),
        ledgerWriter: async (entry) => {
          ledgerEntries.push(entry);
        },
      },
    );

    expect(discovered.webUrls).toEqual([groundedWeb, groundedMaps]);
    expect(discovered.youtubeUrls).toEqual([groundedYt]);
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].inferenceSource).toBe("in_cloud");
    expect(ledgerEntries[0].status).toBe("allowed");
  });
});

describe("speakTextReadAloud privacy boundary", () => {
  it("uses local browser speechSynthesis and skips cloud TTS when containsPersonalData is true", async () => {
    const speakSpy = vi.fn();
    const cancelSpy = vi.fn();
    const originalWindow = globalThis.window;
    const originalUtterance = globalThis.SpeechSynthesisUtterance;

    class MockUtterance {
      public text: string;
      public lang = "";
      public rate = 1;
      constructor(text: string) {
        this.text = text;
      }
    }

    Object.defineProperty(globalThis, "window", {
      value: {
        speechSynthesis: {
          speak: speakSpy,
          cancel: cancelSpy,
        },
      },
      configurable: true,
    });
    Object.defineProperty(globalThis, "SpeechSynthesisUtterance", {
      value: MockUtterance,
      configurable: true,
    });

    try {
      const handle = await speakTextReadAloud(
        "For Ah Ma and Mei Ling at Tiong Bahru Bakery, entrance is step-free.",
        { containsPersonalData: true },
      );

      expect(cancelSpy).toHaveBeenCalledTimes(1);
      expect(speakSpy).toHaveBeenCalledTimes(1);
      const spokenUtterance = speakSpy.mock.calls[0][0] as MockUtterance;
      expect(spokenUtterance.text).toContain("Ah Ma");
      handle.stop();
      expect(cancelSpy).toHaveBeenCalledTimes(2);
    } finally {
      Object.defineProperty(globalThis, "window", {
        value: originalWindow,
        configurable: true,
      });
      Object.defineProperty(globalThis, "SpeechSynthesisUtterance", {
        value: originalUtterance,
        configurable: true,
      });
    }
  });
});
