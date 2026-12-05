// Zero-Firebase client AI configuration & Chrome Built-in AI (Gemini Nano) status helper.
// Cloud Gemini calls route securely through our own Next.js server endpoint `POST /api/ai/run`
// backed by the server-only Gemini API key.
// Private on-device calls use Chrome's native Prompt API (`globalThis.LanguageModel`) directly.

export type OnDeviceNanoStatus = "available" | "downloadable" | "unavailable";

export const DEFAULT_CLOUD_MODEL =
  process.env.NEXT_PUBLIC_GEMINI_CLOUD_MODEL || "gemini-3.5-flash-lite";

export const DEFAULT_TTS_MODEL =
  process.env.NEXT_PUBLIC_GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";

export interface CloudAiHealth {
  ready: boolean;
  geminiConfigured: boolean;
  mapsConfigured: boolean;
  dbConfigured: boolean;
}

/**
 * Legacy type kept exported for backwards compatibility with any existing imports.
 */
export interface FirebaseAiContext {
  cloudModel: string;
  ttsModel: string;
  mode: "server_proxy";
}

let cachedHealth: { value: CloudAiHealth; fetchedAtMs: number } | null = null;
const HEALTH_CACHE_TTL_MS = 15_000;

/**
 * Returns true in the browser because Cloud Gemini is served via our own
 * server route `POST /api/ai/run` with zero client-side Firebase configuration
 * required. On the server (SSR), returns false so `/api/health` owns secret checks.
 */
export function isCloudAiReady(): boolean {
  return typeof window !== "undefined";
}

/**
 * Backwards-compatible alias kept so existing UI imports continue working
 * seamlessly without Firebase.
 */
export function isFirebaseConfigured(): boolean {
  return isCloudAiReady();
}

/**
 * Queries `/api/health` to verify live server readiness for Gemini, Google Maps,
 * and Postgres. Never throws.
 */
export async function checkCloudAiHealth(
  forceRefresh = false,
): Promise<CloudAiHealth> {
  if (
    !forceRefresh &&
    cachedHealth &&
    Date.now() - cachedHealth.fetchedAtMs < HEALTH_CACHE_TTL_MS
  ) {
    return cachedHealth.value;
  }

  if (typeof window === "undefined" || typeof fetch === "undefined") {
    return {
      ready: false,
      geminiConfigured: false,
      mapsConfigured: false,
      dbConfigured: false,
    };
  }

  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Health check failed with status ${res.status}`);
    }
    const json = (await res.json()) as {
      data?: {
        geminiConfigured?: boolean;
        mapsConfigured?: boolean;
        dbConfigured?: boolean;
      };
    };
    const data = json.data ?? {};
    const geminiConfigured = Boolean(data.geminiConfigured);
    const value: CloudAiHealth = {
      ready: geminiConfigured,
      geminiConfigured,
      mapsConfigured: Boolean(data.mapsConfigured),
      dbConfigured: Boolean(data.dbConfigured),
    };
    cachedHealth = { value, fetchedAtMs: Date.now() };
    return value;
  } catch {
    return {
      ready: false,
      geminiConfigured: false,
      mapsConfigured: false,
      dbConfigured: false,
    };
  }
}

/**
 * Backwards-compatible context accessor returning server-proxy model config.
 * Zero Firebase SDK initialization occurs.
 */
export async function getFirebaseAiContext(): Promise<FirebaseAiContext | null> {
  if (!isCloudAiReady()) return null;
  return {
    cloudModel: DEFAULT_CLOUD_MODEL,
    ttsModel: DEFAULT_TTS_MODEL,
    mode: "server_proxy",
  };
}

interface ChromeLanguageModelApi {
  availability?: () => Promise<string>;
  capabilities?: () => Promise<{ available?: string }>;
}

/**
 * Safely checks whether Chrome's native Built-in AI Prompt API (Gemini Nano)
 * is available on this browser without throwing on non-Chrome / SSR runtimes.
 */
export async function checkOnDeviceNanoStatus(): Promise<OnDeviceNanoStatus> {
  if (typeof globalThis === "undefined" || typeof window === "undefined") {
    return "unavailable";
  }

  const g = globalThis as unknown as {
    LanguageModel?: ChromeLanguageModelApi;
    ai?: { languageModel?: ChromeLanguageModelApi };
  };

  try {
    // Current Chrome Prompt API standard: globalThis.LanguageModel.availability()
    if (g.LanguageModel && typeof g.LanguageModel.availability === "function") {
      const state = await g.LanguageModel.availability();
      if (state === "available" || state === "readily") return "available";
      if (
        state === "downloadable" ||
        state === "downloading" ||
        state === "after-download"
      ) {
        return "downloadable";
      }
      return "unavailable";
    }

    // Legacy Chrome Prompt API: window.ai.languageModel
    const legacy = g.ai?.languageModel;
    if (legacy && typeof legacy.availability === "function") {
      const state = await legacy.availability();
      if (state === "available" || state === "readily") return "available";
      if (
        state === "downloadable" ||
        state === "downloading" ||
        state === "after-download"
      ) {
        return "downloadable";
      }
      return "unavailable";
    }

    if (legacy && typeof legacy.capabilities === "function") {
      const caps = await legacy.capabilities();
      const state = caps?.available;
      if (state === "readily" || state === "available") return "available";
      if (state === "after-download" || state === "downloadable") {
        return "downloadable";
      }
    }
  } catch {
    return "unavailable";
  }

  return "unavailable";
}
