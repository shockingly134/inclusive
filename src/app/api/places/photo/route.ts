import { NextRequest, NextResponse } from "next/server";
import { fail, ok } from "@/lib/api-response";
import { fetchPlacePhotoBytes, isMapsConfigured } from "@/lib/google-maps";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const name = searchParams.get("name")?.trim() ?? "";
  const format = (searchParams.get("format")?.trim() ?? "raw").toLowerCase();
  const maxWidthRaw = searchParams.get("maxWidthPx");
  const maxWidthPx = maxWidthRaw ? Number.parseInt(maxWidthRaw, 10) : 800;

  if (!name || !name.startsWith("places/")) {
    return fail(
      "invalid_photo_name",
      "Query parameter 'name' must start with 'places/'.",
      400
    );
  }

  if (!/^places\/[^/]+\/photos\/[^/]+$/.test(name)) {
    return fail(
      "invalid_photo_name",
      "Query parameter 'name' is not a valid Places photo resource path.",
      400
    );
  }

  if (format !== "raw" && format !== "base64") {
    return fail(
      "invalid_format",
      "Query parameter 'format' must be 'raw' or 'base64'.",
      400
    );
  }

  if (!isMapsConfigured()) {
    return fail(
      "maps_not_configured",
      "GOOGLE_MAPS_API_KEY is not configured on the server.",
      503
    );
  }

  try {
    const safeWidth = Number.isFinite(maxWidthPx) ? maxWidthPx : 800;
    const { bytes, contentType } = await fetchPlacePhotoBytes(name, safeWidth);

    if (format === "base64") {
      const base64 = Buffer.from(bytes).toString("base64");
      return ok({
        mimeType: contentType,
        base64,
        dataUrl: `data:${contentType};base64,${base64}`,
      });
    }

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch (err) {
    return fail(
      "photo_proxy_failed",
      err instanceof Error ? err.message : "Failed to fetch place photo.",
      502
    );
  }
}
