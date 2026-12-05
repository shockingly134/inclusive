const PRIVATE_OR_LOCAL_IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

const MAX_RESPONSE_BYTES = 1_572_864; // 1.5 MB
const FETCH_TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;

function stripIpv6Brackets(hostname: string): string {
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    return hostname.slice(1, -1);
  }
  return hostname;
}

function isBlockedIpv4(ip: string): boolean {
  const match = PRIVATE_OR_LOCAL_IPV4_RE.exec(ip);
  if (!match) return false;
  const octets = match.slice(1, 5).map((part) => Number.parseInt(part, 10));
  if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = octets;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast & reserved

  return false;
}

function extractMappedIpv4FromIpv6(host: string): string | null {
  const lower = host.toLowerCase();
  const mappedPrefix = "::ffff:";
  if (!lower.startsWith(mappedPrefix)) return null;
  const tail = lower.slice(mappedPrefix.length);
  if (PRIVATE_OR_LOCAL_IPV4_RE.test(tail)) {
    return tail;
  }
  // Node's URL parser normalizes ::ffff:127.0.0.1 -> ::ffff:7f00:1
  const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(tail);
  if (hexMatch) {
    const hi = Number.parseInt(hexMatch[1], 16);
    const lo = Number.parseInt(hexMatch[2], 16);
    const a = (hi >> 8) & 0xff;
    const b = hi & 0xff;
    const c = (lo >> 8) & 0xff;
    const d = lo & 0xff;
    return `${a}.${b}.${c}.${d}`;
  }
  return null;
}

function isBlockedIpv6(host: string): boolean {
  const lower = host.toLowerCase();
  if (!lower.includes(":")) return false;

  if (
    lower === "::1" ||
    lower === "::" ||
    lower === "0:0:0:0:0:0:0:1" ||
    lower === "0:0:0:0:0:0:0:0"
  ) {
    return true;
  }

  const mappedIpv4 = extractMappedIpv4FromIpv6(lower);
  if (mappedIpv4) {
    return isBlockedIpv4(mappedIpv4);
  }
  if (lower.startsWith("::ffff:")) {
    return true;
  }

  // Unique local addresses fc00::/7 (fc.. or fd..)
  if (lower.startsWith("fc") || lower.startsWith("fd")) {
    return true;
  }

  // Link-local fe80::/10 (fe80..febf)
  if (/^fe[89ab][0-9a-f]:/i.test(lower) || /^fe[89ab][0-9a-f]$/i.test(lower)) {
    return true;
  }

  return false;
}

export function isSafePublicHttpsUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;

  const rawHost = stripIpv6Brackets(parsed.hostname).toLowerCase().replace(/\.+$/, "");
  if (!rawHost) return false;

  if (
    rawHost === "localhost" ||
    rawHost.endsWith(".localhost") ||
    rawHost.endsWith(".internal") ||
    rawHost.endsWith(".local") ||
    rawHost.endsWith(".arpa")
  ) {
    return false;
  }

  if (PRIVATE_OR_LOCAL_IPV4_RE.test(rawHost)) {
    return !isBlockedIpv4(rawHost);
  }

  if (rawHost.includes(":")) {
    return !isBlockedIpv6(rawHost);
  }

  // Must look like a public domain with a TLD
  if (!rawHost.includes(".")) {
    return false;
  }

  return true;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : " ";
    });
}

export function htmlToPlainText(html: string): string {
  const withoutBlocks = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ");

  const withoutTags = withoutBlocks.replace(/<[^>]+>/g, " ");
  const decoded = decodeHtmlEntities(withoutTags);
  return decoded.replace(/\s+/g, " ").trim();
}

async function readResponseUpToLimit(
  response: Response,
  maxBytes: number
): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) {
    const raw = await response.text();
    const encoded = new TextEncoder().encode(raw);
    if (encoded.byteLength > maxBytes) {
      return {
        text: new TextDecoder("utf-8", { fatal: false }).decode(
          encoded.slice(0, maxBytes)
        ),
        truncated: true,
      };
    }
    return { text: raw, truncated: false };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let truncated = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      if (totalBytes + value.byteLength > maxBytes) {
        const remaining = maxBytes - totalBytes;
        if (remaining > 0) {
          chunks.push(value.slice(0, remaining));
          totalBytes += remaining;
        }
        truncated = true;
        await reader.cancel().catch(() => undefined);
        break;
      }

      chunks.push(value);
      totalBytes += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    text: new TextDecoder("utf-8", { fatal: false }).decode(combined),
    truncated,
  };
}

export async function fetchPublicPageText(
  url: string
): Promise<{ ok: boolean; text: string | null; reason?: string }> {
  if (!isSafePublicHttpsUrl(url)) {
    return {
      ok: false,
      text: null,
      reason: "blocked_unsafe_or_non_https_url",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let currentUrl = url.trim();
    let response: Response | null = null;

    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
      if (!isSafePublicHttpsUrl(currentUrl)) {
        return {
          ok: false,
          text: null,
          reason: "blocked_unsafe_redirect_target",
        };
      }

      response = await fetch(currentUrl, {
        method: "GET",
        signal: controller.signal,
        redirect: "manual",
        headers: {
          "User-Agent": "InclusiWE-EvidenceGate/1.0 (+https://inclusiwe.app)",
          Accept: "text/html, text/plain, application/xhtml+xml;q=0.9",
        },
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get("location")
      ) {
        const location = response.headers.get("location")!;
        const resolved = new URL(location, currentUrl).toString();
        currentUrl = resolved;
        continue;
      }
      break;
    }

    if (!response) {
      return { ok: false, text: null, reason: "no_response" };
    }

    if (response.status >= 300 && response.status < 400) {
      return { ok: false, text: null, reason: "too_many_redirects" };
    }

    if (!response.ok) {
      return {
        ok: false,
        text: null,
        reason: `http_${response.status}`,
      };
    }

    const contentLengthHeader = response.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredLength = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES * 2) {
        return {
          ok: false,
          text: null,
          reason: "response_too_large",
        };
      }
    }

    const { text: rawBody } = await readResponseUpToLimit(
      response,
      MAX_RESPONSE_BYTES
    );
    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    const plainText = contentType.includes("text/plain")
      ? rawBody.replace(/\s+/g, " ").trim()
      : htmlToPlainText(rawBody);

    if (!plainText) {
      return { ok: false, text: null, reason: "empty_text" };
    }

    return { ok: true, text: plainText };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, text: null, reason: "timeout" };
    }
    return {
      ok: false,
      text: null,
      reason: err instanceof Error ? err.message : "fetch_failed",
    };
  } finally {
    clearTimeout(timer);
  }
}
