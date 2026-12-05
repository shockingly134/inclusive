export const BANNED_UI_REGEX = /\b(accessible|safe|suitable)\b/gi;

const SGT_TIMEZONE = "Asia/Singapore";

function matchCase(source: string, replacement: string): string {
  if (source.length === 0) return replacement;
  if (source === source.toUpperCase()) {
    return replacement.toUpperCase();
  }
  if (source[0] === source[0].toUpperCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

export function findBannedUiWords(text: string): string[] {
  const regex = new RegExp(BANNED_UI_REGEX.source, BANNED_UI_REGEX.flags);
  const matches: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    matches.push(match[0]);
  }
  return matches;
}

export function assertCleanUiCopy(text: string): void {
  const found = findBannedUiWords(text);
  if (found.length > 0) {
    throw new Error(
      `Found banned UI word(s): ${Array.from(new Set(found)).join(", ")}`
    );
  }
}

export function sanitizeUiCopy(text: string): string {
  const regex = new RegExp(BANNED_UI_REGEX.source, BANNED_UI_REGEX.flags);
  return text.replace(regex, (matched) => {
    const lower = matched.toLowerCase();
    if (lower === "accessible") {
      return matchCase(matched, "step-free");
    }
    if (lower === "safe") {
      return matchCase(matched, "clear");
    }
    if (lower === "suitable") {
      return matchCase(matched, "well-matched");
    }
    return matched;
  });
}

export function formatSingaporeTime(isoUtc: string): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    return "Date unknown";
  }

  const formatted = new Intl.DateTimeFormat("en-SG", {
    timeZone: SGT_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);

  return `${formatted} SGT`;
}
