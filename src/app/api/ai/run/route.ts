import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api-response";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const FALLBACK_CLOUD_MODEL = "gemini-3.5-flash-lite";

const AiRunRequestSchema = z.object({
  model: z.string().trim().min(1).max(120).optional(),
  systemInstruction: z.union([z.string(), z.record(z.unknown())]).optional(),
  contents: z.unknown(),
  tools: z.array(z.record(z.unknown())).optional(),
  generationConfig: z.record(z.unknown()).optional(),
  taskName: z.string().max(120).optional(),
});

function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key.startsWith("your_") || key.startsWith("your-")) {
    return null;
  }
  return key;
}

function isGeminiConfigured(): boolean {
  return getGeminiApiKey() !== null;
}

function normalizePart(part: unknown): Record<string, unknown> | null {
  if (typeof part === "string") {
    return { text: part };
  }
  if (!part || typeof part !== "object") {
    return null;
  }
  const obj = part as Record<string, unknown>;

  if (typeof obj.text === "string") {
    return { text: obj.text };
  }

  const inline = (obj.inlineData ?? obj.inline_data) as
    | Record<string, unknown>
    | undefined;
  if (inline && typeof inline === "object") {
    return {
      inline_data: {
        mime_type: inline.mimeType ?? inline.mime_type ?? "application/octet-stream",
        data: inline.data,
      },
    };
  }

  const file = (obj.fileData ?? obj.file_data) as
    | Record<string, unknown>
    | undefined;
  if (file && typeof file === "object") {
    const mimeType = file.mimeType ?? file.mime_type;
    const fileUri = file.fileUri ?? file.file_uri;
    return {
      file_data: {
        ...(mimeType ? { mime_type: mimeType } : {}),
        file_uri: fileUri,
      },
    };
  }

  return obj;
}

function normalizeContents(rawContents: unknown): Array<Record<string, unknown>> {
  if (typeof rawContents === "string") {
    return [{ role: "user", parts: [{ text: rawContents }] }];
  }

  if (Array.isArray(rawContents)) {
    const looksLikeContentArray = rawContents.some(
      (item) =>
        item &&
        typeof item === "object" &&
        Array.isArray((item as Record<string, unknown>).parts)
    );

    if (looksLikeContentArray) {
      const normalized: Array<Record<string, unknown>> = [];
      for (const item of rawContents) {
        if (!item || typeof item !== "object") continue;
        const obj = item as Record<string, unknown>;
        const rawParts = Array.isArray(obj.parts) ? obj.parts : [];
        const parts = rawParts
          .map(normalizePart)
          .filter((p): p is Record<string, unknown> => p !== null);
        if (parts.length > 0) {
          normalized.push({
            role: typeof obj.role === "string" ? obj.role : "user",
            parts,
          });
        }
      }
      return normalized;
    }

    // Otherwise treat as array of Parts / strings for a single user turn
    const parts = rawContents
      .map(normalizePart)
      .filter((p): p is Record<string, unknown> => p !== null);
    return parts.length > 0 ? [{ role: "user", parts }] : [];
  }

  if (rawContents && typeof rawContents === "object") {
    const obj = rawContents as Record<string, unknown>;
    if (Array.isArray(obj.parts)) {
      const parts = obj.parts
        .map(normalizePart)
        .filter((p): p is Record<string, unknown> => p !== null);
      return parts.length > 0
        ? [{ role: typeof obj.role === "string" ? obj.role : "user", parts }]
        : [];
    }
    const singlePart = normalizePart(obj);
    return singlePart ? [{ role: "user", parts: [singlePart] }] : [];
  }

  return [];
}

function normalizeTools(
  rawTools?: Array<Record<string, unknown>>
): Array<Record<string, unknown>> | undefined {
  if (!rawTools || rawTools.length === 0) return undefined;
  return rawTools.map((tool) => {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(tool)) {
      if (key === "googleSearch") out.google_search = val ?? {};
      else if (key === "googleMaps") out.google_maps = val ?? {};
      else if (key === "urlContext") out.url_context = val ?? {};
      else out[key] = val;
    }
    return out;
  });
}

async function callGeminiRest(
  apiKey: string,
  model: string,
  payload: Record<string, unknown>
): Promise<Response> {
  const cleanModel = model.replace(/^models\//, "").trim();
  return fetch(
    `${GEMINI_API_BASE}/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("invalid_json", "Request body must be valid JSON.", 400);
  }

  const parsed = AiRunRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      "validation_error",
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      400
    );
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return fail(
      "gemini_not_configured",
      "GEMINI_API_KEY is not configured on the server. See ENV_SETUP.md.",
      503
    );
  }

  const contents = normalizeContents(parsed.data.contents);
  if (contents.length === 0) {
    return fail("validation_error", "contents must include at least one part.", 400);
  }

  const requestedModel =
    parsed.data.model ||
    process.env.GEMINI_CLOUD_MODEL?.trim() ||
    FALLBACK_CLOUD_MODEL;

  const tools = normalizeTools(parsed.data.tools);

  const buildPayload = (includeResponseMimeType: boolean): Record<string, unknown> => {
    const payload: Record<string, unknown> = { contents };

    if (parsed.data.systemInstruction) {
      payload.system_instruction =
        typeof parsed.data.systemInstruction === "string"
          ? { parts: [{ text: parsed.data.systemInstruction }] }
          : parsed.data.systemInstruction;
    }

    if (tools && tools.length > 0) {
      payload.tools = tools;
    }

    if (parsed.data.generationConfig) {
      const genCfg = { ...parsed.data.generationConfig };
      if (!includeResponseMimeType) {
        delete genCfg.responseMimeType;
        delete genCfg.response_mime_type;
      }
      if (Object.keys(genCfg).length > 0) {
        payload.generationConfig = genCfg;
      }
    }

    return payload;
  };

  try {
    let modelUsed = requestedModel;
    let payload = buildPayload(true);
    let response = await callGeminiRest(apiKey, modelUsed, payload);

    // Fallback to gemini-3.5-flash-lite if requested model is unavailable (404)
    if (response.status === 404 && modelUsed !== FALLBACK_CLOUD_MODEL) {
      modelUsed = FALLBACK_CLOUD_MODEL;
      response = await callGeminiRest(apiKey, modelUsed, payload);
    }

    // Some Gemini endpoints reject responseMimeType combined with grounding tools; retry cleanly without responseMimeType
    if (response.status === 400 && tools && tools.length > 0 && parsed.data.generationConfig) {
      const retryPayload = buildPayload(false);
      const retryRes = await callGeminiRest(apiKey, modelUsed, retryPayload);
      if (retryRes.ok) {
        response = retryRes;
      }
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      const status =
        response.status === 401 || response.status === 403
          ? 502
          : response.status === 429
            ? 429
            : 502;
      return fail(
        "gemini_api_error",
        `Gemini API request failed (${response.status}): ${errText.slice(0, 300)}`,
        status
      );
    }

    const resultJson = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            text?: string;
            thought?: boolean;
            inlineData?: { mimeType?: string; data?: string };
            inline_data?: { mime_type?: string; data?: string };
          }>;
        };
        groundingMetadata?: Record<string, unknown>;
      }>;
    };

    const candidate = resultJson.candidates?.[0];
    const parts = candidate?.content?.parts ?? [];

    const text = parts
      .filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text!)
      .join("")
      .trim();

    let audioData: { mimeType: string; data: string } | null = null;
    for (const part of parts) {
      const inline = part.inlineData ?? part.inline_data;
      if (!inline) continue;
      const mimeType =
        ("mimeType" in inline ? inline.mimeType : undefined) ??
        ("mime_type" in inline ? inline.mime_type : undefined) ??
        "";
      const data = inline.data;
      if (mimeType.startsWith("audio/") && typeof data === "string" && data.length > 0) {
        audioData = { mimeType, data };
        break;
      }
    }

    return ok({
      text,
      groundingMetadata: candidate?.groundingMetadata ?? null,
      audioData,
      modelUsed,
      inferenceSource: "in_cloud" as const,
    });
  } catch (err) {
    return fail(
      "gemini_proxy_failed",
      err instanceof Error ? err.message : "Failed to reach Gemini API.",
      502
    );
  }
}
