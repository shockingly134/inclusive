import { ok } from "@/lib/api-response";
import { isDbConfigured } from "@/db/pool";
import { isMapsConfigured } from "@/lib/google-maps";

function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && !key.startsWith("your_") && !key.startsWith("your-"));
}

export async function GET() {
  const geminiConfigured = isGeminiConfigured();
  return ok({
    status: "ok",
    mapsConfigured: isMapsConfigured(),
    geminiConfigured,
    dbConfigured: isDbConfigured(),
    firebaseConfigured: geminiConfigured,
    timestampUtc: new Date().toISOString(),
  });
}
