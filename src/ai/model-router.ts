// Central hybrid AI model router enforcing InclusiWE's strict privacy boundary.
// Zero Firebase dependency:
// 1. ONLY_ON_DEVICE tasks run strictly via Chrome's native Built-in Prompt API
//    (`globalThis.LanguageModel` / `globalThis.ai.languageModel`). NEVER calls `/api/ai/run`!
// 2. Every ONLY_ON_DEVICE response MUST pass verifyOnDeviceSource(response.inferenceSource).
//    If inferenceSource is "in_cloud" or missing/invalid, output is DISCARDED,
//    status "blocked" + inferenceSource "blocked_fail_closed" is logged to IndexedDB,
//    and OnDevicePrivacyError is thrown.
// 3. ONLY_IN_CLOUD tasks reject any call flagged containedPersonalData: true, and
//    route public-only prompts/media/tools through our server proxy `POST /api/ai/run`
//    using the server-only Gemini API key.
// 4. Every invocation writes a sanitized PrivacyLedgerEntry to IndexedDB.

import { DEFAULT_CLOUD_MODEL } from "@/ai/firebase-client";
import { appendLedgerEntry } from "@/lib/idb-store";
import type {
  PrivacyInferenceSource,
  PrivacyLedgerEntry,
  PrivacyLedgerStatus,
} from "@/core/types";

export type RouterMode =
  | "ONLY_ON_DEVICE"
  | "ONLY_IN_CLOUD"
  | "PREFER_ON_DEVICE";

export type OnDevicePrivacyErrorCode =
  | "ON_DEVICE_UNAVAILABLE"
  | "CLOUD_LEAK_BLOCKED"
  | "PERSONAL_DATA_CLOUD_BLOCKED";

export class OnDevicePrivacyError extends Error {
  public readonly code: OnDevicePrivacyErrorCode;
  public readonly observedSource?: string;

  constructor(
    code: OnDevicePrivacyErrorCode,
    message: string,
    observedSource?: string,
  ) {
    super(message);
    this.name = "OnDevicePrivacyError";
    this.code = code;
    this.observedSource = observedSource;
  }
}

export interface AiTextPart {
  text: string;
}

export interface AiInlineDataPart {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

export interface AiFileDataPart {
  fileData: {
    mimeType: string;
    fileUri: string;
  };
}

export type AiPart = AiTextPart | AiInlineDataPart | AiFileDataPart;

export type AiTool =
  | { googleSearch: Record<string, unknown> }
  | { googleMaps: Record<string, unknown> }
  | { urlContext: Record<string, unknown> }
  | { google_search: Record<string, unknown> }
  | { google_maps: Record<string, unknown> }
  | { url_context: Record<string, unknown> };

export interface AiGenerationConfig {
  temperature?: number;
  responseMimeType?: string;
  responseModalities?: string[];
  speechConfig?: {
    voiceConfig?: {
      prebuiltVoiceConfig?: {
        voiceName?: string;
      };
    };
  };
  [key: string]: unknown;
}

export interface AiGroundingChunk {
  web?: { uri?: string; title?: string };
  maps?: { uri?: string; title?: string; placeId?: string };
}

export interface AiGroundingMetadata {
  groundingChunks?: AiGroundingChunk[];
  webSearchQueries?: string[];
}

export interface AiUrlContextMetadata {
  urlMetadata?: Array<{ retrievedUrl?: string; urlRetrievalStatus?: string }>;
}

export interface AiCandidateLike {
  index?: number;
  content?: { role?: string; parts?: Array<Record<string, unknown>> };
  groundingMetadata?: AiGroundingMetadata;
  urlContextMetadata?: AiUrlContextMetadata;
}

export interface AiResponseLike {
  text: () => string;
  inlineDataParts?: () => AiInlineDataPart[] | undefined;
  candidates?: AiCandidateLike[];
  inferenceSource?: "on_device" | "in_cloud" | string;
}

export interface RoutableModelLike {
  generateContent(
    request: string | Array<string | AiPart>,
  ): Promise<{ response: AiResponseLike }>;
}

export interface ModelFactoryParams {
  mode: RouterMode;
  modelName: string;
  tools?: Array<Record<string, unknown>>;
  generationConfig?: AiGenerationConfig;
}

export interface RunRoutedModelOptions {
  taskName: string;
  mode: RouterMode;
  contents: string | AiPart[];
  systemInstruction?: string;
  /** Sanitized summary for "What Left Your Device" ledger. NEVER include raw personal notes. */
  payloadSummary: string;
  containedPersonalData: boolean;
  modelOverride?: string;
  tools?: AiTool[];
  generationConfig?: AiGenerationConfig;
  /** Optional dependency injection hook for deterministic unit tests. */
  modelFactory?: (
    params: ModelFactoryParams,
  ) => Promise<RoutableModelLike> | RoutableModelLike;
  /** Optional dependency injection hook for deterministic unit tests. */
  ledgerWriter?: (entry: PrivacyLedgerEntry) => Promise<unknown>;
  /** Optional fetch implementation override for unit tests. */
  fetchImpl?: typeof fetch;
}

export interface RunRoutedModelResult {
  text: string;
  response: AiResponseLike;
  inferenceSource: "on_device" | "in_cloud";
  modelName: string;
}

/**
 * Pure testable privacy guard for strict ONLY_ON_DEVICE invocations.
 * Accepts ONLY inferenceSource === "on_device". Rejects "in_cloud", undefined,
 * null, or any unexpected value by throwing OnDevicePrivacyError.
 */
export function verifyOnDeviceSource(
  inferenceSource: unknown,
): asserts inferenceSource is "on_device" {
  if (inferenceSource === "on_device") {
    return;
  }

  if (inferenceSource === "in_cloud") {
    throw new OnDevicePrivacyError(
      "CLOUD_LEAK_BLOCKED",
      'Blocked cloud inference for ONLY_ON_DEVICE task: observed inferenceSource "in_cloud". Output discarded.',
      "in_cloud",
    );
  }

  const observed =
    typeof inferenceSource === "string"
      ? inferenceSource
      : String(inferenceSource);

  throw new OnDevicePrivacyError(
    "ON_DEVICE_UNAVAILABLE",
    `Blocked unverified inference source for ONLY_ON_DEVICE task: expected "on_device", observed "${observed}". Output discarded.`,
    observed,
  );
}

function createLedgerId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `ledger-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function sanitizePayloadSummary(summary: string): string {
  const cleaned = summary.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Sanitized request";
  return cleaned.length > 180 ? `${cleaned.slice(0, 177)}...` : cleaned;
}

async function writeLedgerSafe(
  writer: (entry: PrivacyLedgerEntry) => Promise<unknown>,
  entry: Omit<PrivacyLedgerEntry, "id" | "timestampUtc">,
): Promise<void> {
  const record: PrivacyLedgerEntry = {
    id: createLedgerId(),
    timestampUtc: new Date().toISOString(),
    ...entry,
    payloadSummary: sanitizePayloadSummary(entry.payloadSummary),
  };

  try {
    await writer(record);
  } catch {
    // Ledger write failures must never leak personal data or crash callers.
  }
}

/**
 * Normalizes tool declarations into Gemini REST API snake_case format:
 * googleSearch -> google_search, googleMaps -> google_maps, urlContext -> url_context.
 */
export function normalizeToolsForRest(
  tools?: AiTool[],
): Array<Record<string, unknown>> | undefined {
  if (!tools || tools.length === 0) return undefined;
  return tools.map((tool) => {
    if ("googleSearch" in tool) return { google_search: tool.googleSearch ?? {} };
    if ("googleMaps" in tool) return { google_maps: tool.googleMaps ?? {} };
    if ("urlContext" in tool) return { url_context: tool.urlContext ?? {} };
    return tool as Record<string, unknown>;
  });
}

function normalizeContentsForRest(
  contents: string | AiPart[],
): Array<{ role: "user"; parts: Array<Record<string, unknown>> }> {
  if (typeof contents === "string") {
    return [{ role: "user", parts: [{ text: contents }] }];
  }

  const parts = contents.map((part): Record<string, unknown> => {
    if ("text" in part) {
      return { text: part.text };
    }
    if ("inlineData" in part) {
      return {
        inlineData: {
          mimeType: part.inlineData.mimeType,
          data: part.inlineData.data,
        },
      };
    }
    return {
      fileData: {
        mimeType: part.fileData.mimeType,
        fileUri: part.fileData.fileUri,
      },
    };
  });

  return [{ role: "user", parts }];
}

function flattenRequestToPlainPrompt(
  request: string | Array<string | AiPart>,
): string {
  if (typeof request === "string") return request;
  return request
    .map((p) => {
      if (typeof p === "string") return p;
      if ("text" in p) return p.text;
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

interface ChromeLanguageModelSession {
  prompt(input: string): Promise<string>;
  destroy?: () => void;
}

interface ChromeLanguageModelGlobal {
  availability?: () => Promise<string>;
  capabilities?: () => Promise<{ available?: string }>;
  create?: (options?: {
    systemPrompt?: string;
    temperature?: number;
  }) => Promise<ChromeLanguageModelSession>;
}

/**
 * Creates a strictly local Chrome Built-in AI (Gemini Nano) adapter via
 * `globalThis.LanguageModel` or legacy `globalThis.ai.languageModel`.
 * Never makes any network request.
 */
async function tryCreateChromeNanoModel(
  systemInstruction?: string,
  temperature?: number,
): Promise<RoutableModelLike | null> {
  if (typeof globalThis === "undefined") return null;
  const g = globalThis as unknown as {
    LanguageModel?: ChromeLanguageModelGlobal;
    ai?: { languageModel?: ChromeLanguageModelGlobal };
  };

  const api = g.LanguageModel ?? g.ai?.languageModel;
  if (!api || typeof api.create !== "function") {
    return null;
  }

  try {
    let available = false;
    if (typeof api.availability === "function") {
      const state = await api.availability();
      available = state === "available" || state === "readily";
    } else if (typeof api.capabilities === "function") {
      const caps = await api.capabilities();
      available =
        caps?.available === "available" || caps?.available === "readily";
    }

    if (!available) return null;

    return {
      async generateContent(request) {
        const promptText = flattenRequestToPlainPrompt(request);
        const session = await api.create!({
          ...(systemInstruction ? { systemPrompt: systemInstruction } : {}),
          ...(typeof temperature === "number" ? { temperature } : {}),
        });

        try {
          const output = await session.prompt(promptText);
          const syntheticResponse: AiResponseLike = {
            text: () => output,
            inlineDataParts: () => undefined,
            inferenceSource: "on_device",
            candidates: [],
          };
          return { response: syntheticResponse };
        } finally {
          session.destroy?.();
        }
      },
    };
  } catch {
    return null;
  }
}

interface ServerAiRunResponseEnvelope {
  data?: {
    text?: string;
    groundingMetadata?: AiGroundingMetadata;
    urlContextMetadata?: AiUrlContextMetadata;
    audioData?: { mimeType: string; data: string } | null;
    modelUsed?: string;
    inferenceSource?: string;
  };
  error?: {
    code?: string;
    message?: string;
  };
}

/**
 * Calls our server-side direct Gemini proxy `POST /api/ai/run` (backed by
 * the server-only Gemini API key). Strictly for anonymous/public payloads only.
 */
function createServerCloudProxyModel(
  options: RunRoutedModelOptions,
  cloudModelName: string,
  normalizedTools?: Array<Record<string, unknown>>,
): RoutableModelLike {
  const fetcher = options.fetchImpl ?? fetch;

  return {
    async generateContent(request) {
      const contents =
        typeof request === "string"
          ? normalizeContentsForRest(request)
          : normalizeContentsForRest(
              request.map((item) =>
                typeof item === "string" ? { text: item } : item,
              ),
            );

      const res = await fetcher("/api/ai/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: cloudModelName,
          ...(options.systemInstruction
            ? { systemInstruction: options.systemInstruction }
            : {}),
          contents,
          ...(normalizedTools ? { tools: normalizedTools } : {}),
          ...(options.generationConfig
            ? { generationConfig: options.generationConfig }
            : {}),
          taskName: options.taskName,
        }),
      });

      const payload = (await res
        .json()
        .catch(() => ({}))) as ServerAiRunResponseEnvelope;

      if (!res.ok || payload.error || !payload.data) {
        const msg =
          payload.error?.message ||
          `Server AI proxy failed with HTTP ${res.status}`;
        throw new Error(msg);
      }

      const data = payload.data;
      const textOutput = typeof data.text === "string" ? data.text : "";
      const audioInlineParts: AiInlineDataPart[] | undefined =
        data.audioData?.data && data.audioData?.mimeType
          ? [
              {
                inlineData: {
                  mimeType: data.audioData.mimeType,
                  data: data.audioData.data,
                },
              },
            ]
          : undefined;

      const response: AiResponseLike = {
        text: () => textOutput,
        inlineDataParts: () => audioInlineParts,
        inferenceSource: "in_cloud",
        candidates: [
          {
            index: 0,
            content: {
              role: "model",
              parts: [{ text: textOutput }],
            },
            ...(data.groundingMetadata
              ? { groundingMetadata: data.groundingMetadata }
              : {}),
            ...(data.urlContextMetadata
              ? { urlContextMetadata: data.urlContextMetadata }
              : {}),
          },
        ],
      };

      return { response };
    },
  };
}

function hasNonTextMedia(contents: string | AiPart[]): boolean {
  if (typeof contents === "string") return false;
  return contents.some((p) => !("text" in p));
}

/**
 * Executes a routed Gemini model call while enforcing InclusiWE's on-device
 * privacy boundary (Chrome Prompt API for ONLY_ON_DEVICE, server `/api/ai/run`
 * for public ONLY_IN_CLOUD) and writing sanitized ledger entries to IndexedDB.
 */
export async function runRoutedModel(
  options: RunRoutedModelOptions,
): Promise<RunRoutedModelResult> {
  const ledgerWriter = options.ledgerWriter ?? appendLedgerEntry;
  const cloudModelName = options.modelOverride || DEFAULT_CLOUD_MODEL;
  const normalizedTools = normalizeToolsForRest(options.tools);

  // Defense-in-depth: never permit personal data in an ONLY_IN_CLOUD call.
  if (options.mode === "ONLY_IN_CLOUD" && options.containedPersonalData) {
    await writeLedgerSafe(ledgerWriter, {
      taskName: options.taskName,
      inferenceSource: "blocked_fail_closed",
      modelName: cloudModelName,
      payloadSummary: options.payloadSummary,
      containedPersonalData: true,
      status: "blocked",
    });

    throw new OnDevicePrivacyError(
      "PERSONAL_DATA_CLOUD_BLOCKED",
      `Blocked cloud call "${options.taskName}" because payload was marked as containing personal data.`,
      "in_cloud",
    );
  }

  // --------------------------------------------------------------------------
  // Path A: Strictly ONLY_ON_DEVICE (never contacts /api/ai/run!)
  // --------------------------------------------------------------------------
  if (options.mode === "ONLY_ON_DEVICE") {
    let localModel: RoutableModelLike | null = null;

    if (options.modelFactory) {
      localModel = await options.modelFactory({
        mode: "ONLY_ON_DEVICE",
        modelName: "gemini-nano",
        generationConfig: options.generationConfig,
      });
    } else {
      localModel = await tryCreateChromeNanoModel(
        options.systemInstruction,
        options.generationConfig?.temperature,
      );
    }

    if (!localModel) {
      await writeLedgerSafe(ledgerWriter, {
        taskName: options.taskName,
        inferenceSource: "blocked_fail_closed",
        modelName: "gemini-nano",
        payloadSummary: `${options.payloadSummary} (on-device Nano unavailable; fail-closed)`,
        containedPersonalData: options.containedPersonalData,
        status: "blocked",
      });

      throw new OnDevicePrivacyError(
        "ON_DEVICE_UNAVAILABLE",
        "On-device Gemini Nano is not available in this browser. Private notes stay strictly on device and were not sent to the cloud.",
      );
    }

    let rawResult: { response: AiResponseLike };
    try {
      rawResult = await localModel.generateContent(options.contents);
    } catch (err) {
      await writeLedgerSafe(ledgerWriter, {
        taskName: options.taskName,
        inferenceSource: "blocked_fail_closed",
        modelName: "gemini-nano",
        payloadSummary: `${options.payloadSummary} (on-device execution failed; fail-closed)`,
        containedPersonalData: options.containedPersonalData,
        status: "blocked",
      });

      if (err instanceof OnDevicePrivacyError) {
        throw err;
      }
      throw new OnDevicePrivacyError(
        "ON_DEVICE_UNAVAILABLE",
        err instanceof Error
          ? `On-device inference unavailable: ${err.message}`
          : "On-device inference unavailable; request blocked fail-closed.",
      );
    }

    const response = rawResult.response;
    try {
      verifyOnDeviceSource(response?.inferenceSource);
    } catch (err) {
      // CRITICAL: Discard output immediately, log blocked_fail_closed, rethrow.
      await writeLedgerSafe(ledgerWriter, {
        taskName: options.taskName,
        inferenceSource: "blocked_fail_closed",
        modelName: "gemini-nano",
        payloadSummary: `${options.payloadSummary} (non-local source rejected; output discarded)`,
        containedPersonalData: options.containedPersonalData,
        status: "blocked",
      });

      if (err instanceof OnDevicePrivacyError) {
        throw err;
      }
      throw new OnDevicePrivacyError(
        "CLOUD_LEAK_BLOCKED",
        "Rejected non-local inference source on ONLY_ON_DEVICE call.",
      );
    }

    const text = typeof response.text === "function" ? response.text() : "";
    await writeLedgerSafe(ledgerWriter, {
      taskName: options.taskName,
      inferenceSource: "on_device",
      modelName: "gemini-nano",
      payloadSummary: options.payloadSummary,
      containedPersonalData: options.containedPersonalData,
      status: "allowed",
    });

    return {
      text,
      response,
      inferenceSource: "on_device",
      modelName: "gemini-nano",
    };
  }

  // --------------------------------------------------------------------------
  // Path B: PREFER_ON_DEVICE (try Chrome Nano first for text-only tasks)
  // --------------------------------------------------------------------------
  if (
    options.mode === "PREFER_ON_DEVICE" &&
    !options.modelFactory &&
    (!normalizedTools || normalizedTools.length === 0) &&
    !hasNonTextMedia(options.contents)
  ) {
    const localModel = await tryCreateChromeNanoModel(
      options.systemInstruction,
      options.generationConfig?.temperature,
    );
    if (localModel) {
      try {
        const localResult = await localModel.generateContent(options.contents);
        if (localResult.response?.inferenceSource === "on_device") {
          const text = localResult.response.text();
          await writeLedgerSafe(ledgerWriter, {
            taskName: options.taskName,
            inferenceSource: "on_device",
            modelName: "gemini-nano",
            payloadSummary: options.payloadSummary,
            containedPersonalData: options.containedPersonalData,
            status: "allowed",
          });
          return {
            text,
            response: localResult.response,
            inferenceSource: "on_device",
            modelName: "gemini-nano",
          };
        }
      } catch {
        // Fall through to cloud proxy ONLY if payload has no personal data.
      }
    }

    if (options.containedPersonalData) {
      await writeLedgerSafe(ledgerWriter, {
        taskName: options.taskName,
        inferenceSource: "blocked_fail_closed",
        modelName: "gemini-nano",
        payloadSummary: `${options.payloadSummary} (personal payload refused cloud fallback)`,
        containedPersonalData: true,
        status: "blocked",
      });
      throw new OnDevicePrivacyError(
        "PERSONAL_DATA_CLOUD_BLOCKED",
        "Refused cloud fallback because payload contains personal data.",
      );
    }
  }

  // --------------------------------------------------------------------------
  // Path C: ONLY_IN_CLOUD (or cloud fallback of PREFER_ON_DEVICE) -> /api/ai/run
  // --------------------------------------------------------------------------
  const cloudModel: RoutableModelLike = options.modelFactory
    ? await options.modelFactory({
        mode: options.mode,
        modelName: cloudModelName,
        tools: normalizedTools,
        generationConfig: options.generationConfig,
      })
    : createServerCloudProxyModel(options, cloudModelName, normalizedTools);

  let rawResult: { response: AiResponseLike };
  try {
    rawResult = await cloudModel.generateContent(options.contents);
  } catch (err) {
    const status: PrivacyLedgerStatus = "error";
    const source: PrivacyInferenceSource = "in_cloud";
    await writeLedgerSafe(ledgerWriter, {
      taskName: options.taskName,
      inferenceSource: source,
      modelName: cloudModelName,
      payloadSummary: `${options.payloadSummary} (model request failed)`,
      containedPersonalData: false,
      status,
    });
    throw err;
  }

  const response = rawResult.response;
  const actualSource: "on_device" | "in_cloud" =
    options.mode === "PREFER_ON_DEVICE" &&
    response?.inferenceSource === "on_device"
      ? "on_device"
      : "in_cloud";

  const reportedModel =
    actualSource === "on_device" ? "gemini-nano" : cloudModelName;
  const text = typeof response.text === "function" ? response.text() : "";

  await writeLedgerSafe(ledgerWriter, {
    taskName: options.taskName,
    inferenceSource: actualSource,
    modelName: reportedModel,
    payloadSummary: options.payloadSummary,
    containedPersonalData: options.containedPersonalData,
    status: "allowed",
  });

  return {
    text,
    response,
    inferenceSource: actualSource,
    modelName: reportedModel,
  };
}
