import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api-response";
import {
  GoogleMapsApiError,
  isMapsConfigured,
  searchSingaporePlaces,
} from "@/lib/google-maps";

const SearchRequestSchema = z.object({
  query: z.string().trim().min(1, "query is required").max(400),
  area: z.string().trim().max(120).optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("invalid_json", "Request body must be valid JSON.", 400);
  }

  const parsed = SearchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      "validation_error",
      parsed.error.issues.map((i) => i.message).join("; "),
      400
    );
  }

  if (!isMapsConfigured()) {
    return fail(
      "maps_not_configured",
      "GOOGLE_MAPS_API_KEY is not configured on the server. See ENV_SETUP.md.",
      503
    );
  }

  try {
    const places = await searchSingaporePlaces(
      parsed.data.query,
      parsed.data.area
    );
    return ok({ places });
  } catch (err) {
    const status = err instanceof GoogleMapsApiError ? err.statusCode : 502;
    return fail(
      "places_search_failed",
      err instanceof Error ? err.message : "Failed to search Singapore places.",
      status
    );
  }
}
