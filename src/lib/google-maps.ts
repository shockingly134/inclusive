import type {
  NearestTransitStation,
  PlacesAccessibilityOptions,
  PriceLevel,
  VenuePhotoRef,
  VenueReviewSnippet,
  VenueSnapshot,
  WalkingRouteInfo,
} from "@/core/types";

const PLACES_API_BASE = "https://places.googleapis.com/v1";
const ROUTES_API_ENDPOINT =
  "https://routes.googleapis.com/directions/v2:computeRoutes";

const SINGAPORE_RECTANGLE = {
  low: { latitude: 1.15, longitude: 103.6 },
  high: { latitude: 1.48, longitude: 104.09 },
};

export class GoogleMapsApiError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = "GoogleMapsApiError";
    this.statusCode = statusCode;
  }
}

function getMapsApiKey(): string | null {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!key || key.startsWith("your_") || key.startsWith("your-")) {
    return null;
  }
  return key;
}

export function isMapsConfigured(): boolean {
  return getMapsApiKey() !== null;
}

export function parseGoogleMapsInput(input: string): {
  query: string;
  lat?: number;
  lng?: number;
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return { query: "" };
  }

  let lat: number | undefined;
  let lng: number | undefined;

  const atCoordMatch = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(trimmed);
  if (atCoordMatch) {
    const parsedLat = Number.parseFloat(atCoordMatch[1]);
    const parsedLng = Number.parseFloat(atCoordMatch[2]);
    if (Number.isFinite(parsedLat) && Number.isFinite(parsedLng)) {
      lat = parsedLat;
      lng = parsedLng;
    }
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const parsedUrl = new URL(trimmed);

      const placeSegmentMatch = /\/maps\/place\/([^/]+)/.exec(parsedUrl.pathname);
      if (placeSegmentMatch) {
        const decodedPlace = decodeURIComponent(
          placeSegmentMatch[1].replace(/\+/g, " ")
        ).trim();
        if (decodedPlace) {
          return { query: decodedPlace, lat, lng };
        }
      }

      const queryParam =
        parsedUrl.searchParams.get("q") ??
        parsedUrl.searchParams.get("query") ??
        parsedUrl.searchParams.get("destination");
      if (queryParam) {
        const cleaned = queryParam.replace(/\+/g, " ").trim();
        const llMatch = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/.exec(cleaned);
        if (llMatch && lat === undefined) {
          lat = Number.parseFloat(llMatch[1]);
          lng = Number.parseFloat(llMatch[2]);
        }
        return { query: cleaned, lat, lng };
      }

      const llParam = parsedUrl.searchParams.get("ll");
      if (llParam && lat === undefined) {
        const llMatch = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/.exec(llParam);
        if (llMatch) {
          lat = Number.parseFloat(llMatch[1]);
          lng = Number.parseFloat(llMatch[2]);
        }
      }
    } catch {
      // Fall through to plain query
    }
  }

  return { query: trimmed, lat, lng };
}

interface RawPlaceSearchItem {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  priceLevel?: PriceLevel;
  rating?: number;
  userRatingCount?: number;
  photos?: Array<{
    name?: string;
    widthPx?: number;
    heightPx?: number;
    authorAttributions?: Array<{ displayName?: string }>;
  }>;
}

export async function searchSingaporePlaces(
  query: string,
  area?: string
): Promise<
  Array<{
    placeId: string;
    name: string;
    address: string;
    lat: number;
    lng: number;
    priceLevel?: PriceLevel;
    rating?: number | null;
    userRatingCount?: number | null;
    photos?: VenuePhotoRef[];
  }>
> {
  const apiKey = getMapsApiKey();
  if (!apiKey) {
    throw new GoogleMapsApiError(
      "GOOGLE_MAPS_API_KEY is not configured on the server.",
      503
    );
  }

  const parsed = parseGoogleMapsInput(query);
  const parts = [parsed.query, area?.trim()].filter(Boolean);
  let textQuery = parts.join(" ");
  if (!/singapore/i.test(textQuery)) {
    textQuery = `${textQuery} Singapore`.trim();
  }

  const body: Record<string, unknown> = {
    textQuery,
    regionCode: "SG",
    languageCode: "en",
    maxResultCount: 8,
    locationBias:
      parsed.lat !== undefined && parsed.lng !== undefined
        ? {
            circle: {
              center: { latitude: parsed.lat, longitude: parsed.lng },
              radius: 1500.0,
            },
          }
        : {
            rectangle: SINGAPORE_RECTANGLE,
          },
  };

  const response = await fetch(`${PLACES_API_BASE}/places:searchText`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask":
        "places.id,places.displayName,places.formattedAddress,places.location,places.priceLevel,places.rating,places.userRatingCount,places.photos",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    const status =
      response.status === 400 || response.status === 403 || response.status === 404
        ? response.status
        : 502;
    throw new GoogleMapsApiError(
      `Google Places search failed (${response.status}): ${errText.slice(0, 200)}`,
      status
    );
  }

  const data = (await response.json()) as { places?: RawPlaceSearchItem[] };
  const places = Array.isArray(data.places) ? data.places : [];

  return places
    .filter((p) => Boolean(p.id && p.location))
    .map((p) => ({
      placeId: p.id!,
      name: p.displayName?.text ?? "Unnamed Place",
      address: p.formattedAddress ?? "Singapore",
      lat: Number(p.location?.latitude ?? 0),
      lng: Number(p.location?.longitude ?? 0),
      priceLevel: p.priceLevel,
      rating: typeof p.rating === "number" ? p.rating : null,
      userRatingCount:
        typeof p.userRatingCount === "number" ? p.userRatingCount : null,
      photos: (p.photos ?? [])
        .filter((ph) => Boolean(ph.name))
        .slice(0, 3)
        .map((ph) => ({
          name: ph.name!,
          widthPx: ph.widthPx,
          heightPx: ph.heightPx,
          proxyUrl: `/api/places/photo?name=${encodeURIComponent(ph.name!)}`,
          attributions: (ph.authorAttributions ?? [])
            .map((a) => a.displayName)
            .filter((n): n is string => Boolean(n)),
        })),
    }));
}

interface RawPlaceDetailResponse {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  priceLevel?: PriceLevel;
  rating?: number;
  userRatingCount?: number;
  primaryType?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  accessibilityOptions?: PlacesAccessibilityOptions;
  reviews?: Array<{
    name?: string;
    text?: { text?: string };
    originalText?: { text?: string };
    rating?: number;
    publishTime?: string;
    relativePublishTimeDescription?: string;
    authorAttribution?: { displayName?: string };
  }>;
  photos?: Array<{
    name?: string;
    widthPx?: number;
    heightPx?: number;
    authorAttributions?: Array<{ displayName?: string }>;
  }>;
}

function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function fetchNearestTransitStation(
  apiKey: string,
  lat: number,
  lng: number
): Promise<NearestTransitStation | null> {
  try {
    const response = await fetch(`${PLACES_API_BASE}/places:searchNearby`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.location,places.types",
      },
      body: JSON.stringify({
        includedTypes: ["subway_station", "transit_station"],
        maxResultCount: 5,
        rankPreference: "DISTANCE",
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: 1200.0,
          },
        },
      }),
    });

    if (!response.ok) return null;
    const data = (await response.json()) as {
      places?: Array<{
        id?: string;
        displayName?: { text?: string };
        location?: { latitude?: number; longitude?: number };
        types?: string[];
      }>;
    };

    const candidates = (data.places ?? []).filter(
      (p) => p.id && p.location?.latitude !== undefined && p.location?.longitude !== undefined
    );
    if (candidates.length === 0) return null;

    // Prefer MRT/subway station if close, otherwise closest transit station
    const subway = candidates.find((c) => c.types?.includes("subway_station"));
    const chosen = subway ?? candidates[0];
    const sLat = Number(chosen.location!.latitude);
    const sLng = Number(chosen.location!.longitude);

    return {
      placeId: chosen.id!,
      name: chosen.displayName?.text ?? "Nearest MRT / Transit Stop",
      lat: sLat,
      lng: sLng,
      distanceMeters: haversineMeters(lat, lng, sLat, sLng),
    };
  } catch {
    return null;
  }
}

function parseGoogleDurationSeconds(durationStr?: string): number {
  if (!durationStr) return 0;
  const match = /^(\d+(?:\.\d+)?)s$/.exec(durationStr.trim());
  if (!match) return 0;
  return Math.round(Number.parseFloat(match[1]));
}

async function fetchWalkingRouteFromStation(
  apiKey: string,
  station: NearestTransitStation,
  venueName: string,
  venueLat: number,
  venueLng: number
): Promise<WalkingRouteInfo | null> {
  try {
    const response = await fetch(ROUTES_API_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask":
          "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
      },
      body: JSON.stringify({
        origin: {
          location: {
            latLng: { latitude: station.lat, longitude: station.lng },
          },
        },
        destination: {
          location: {
            latLng: { latitude: venueLat, longitude: venueLng },
          },
        },
        travelMode: "WALK",
        languageCode: "en-US",
        units: "METRIC",
      }),
    });

    if (response.ok) {
      const data = (await response.json()) as {
        routes?: Array<{
          distanceMeters?: number;
          duration?: string;
          polyline?: { encodedPolyline?: string };
        }>;
      };
      const route = data.routes?.[0];
      if (route && typeof route.distanceMeters === "number") {
        const durationSeconds = parseGoogleDurationSeconds(route.duration);
        return {
          distanceMeters: Math.round(route.distanceMeters),
          durationSeconds:
            durationSeconds > 0
              ? durationSeconds
              : Math.max(60, Math.round(route.distanceMeters / 1.2)),
          originName: station.name,
          destinationName: venueName,
          polyline: route.polyline?.encodedPolyline,
        };
      }
    }
  } catch {
    // Fall back to straight-line estimate below
  }

  const straightMeters =
    station.distanceMeters ??
    haversineMeters(station.lat, station.lng, venueLat, venueLng);
  const estimatedWalkMeters = Math.round(straightMeters * 1.25);
  return {
    distanceMeters: estimatedWalkMeters,
    durationSeconds: Math.max(60, Math.round(estimatedWalkMeters / 1.15)),
    originName: station.name,
    destinationName: venueName,
  };
}

export async function fetchPlaceSnapshot(
  placeId: string
): Promise<VenueSnapshot> {
  const apiKey = getMapsApiKey();
  if (!apiKey) {
    throw new GoogleMapsApiError(
      "GOOGLE_MAPS_API_KEY is not configured on the server.",
      503
    );
  }

  const cleanPlaceId = placeId.replace(/^places\//, "").trim();
  if (!cleanPlaceId) {
    throw new GoogleMapsApiError("placeId is required.", 400);
  }

  const response = await fetch(
    `${PLACES_API_BASE}/places/${encodeURIComponent(cleanPlaceId)}`,
    {
      method: "GET",
      headers: {
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask":
          "id,displayName,formattedAddress,location,priceLevel,rating,userRatingCount,primaryType,websiteUri,googleMapsUri,accessibilityOptions,reviews,photos,regularOpeningHours",
      },
    }
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    const status =
      response.status === 400 || response.status === 403 || response.status === 404
        ? response.status
        : 502;
    throw new GoogleMapsApiError(
      `Google Place Details failed (${response.status}): ${errText.slice(0, 200)}`,
      status
    );
  }

  const raw = (await response.json()) as RawPlaceDetailResponse;
  const venueName = raw.displayName?.text ?? "Unknown Place";
  const lat = Number(raw.location?.latitude ?? 0);
  const lng = Number(raw.location?.longitude ?? 0);

  const reviews: VenueReviewSnippet[] = (raw.reviews ?? [])
    .map((r, index) => {
      const text = r.originalText?.text ?? r.text?.text ?? "";
      return {
        id: r.name ?? `places_review_${index}`,
        text: text.trim(),
        rating: r.rating,
        publishTimeUtc: r.publishTime ?? null,
        relativePublishTimeDescription: r.relativePublishTimeDescription,
        authorAttribution: r.authorAttribution?.displayName,
      };
    })
    .filter((r) => r.text.length > 0);

  const photos: VenuePhotoRef[] = (raw.photos ?? [])
    .filter((p) => Boolean(p.name))
    .slice(0, 8)
    .map((p) => ({
      name: p.name!,
      widthPx: p.widthPx,
      heightPx: p.heightPx,
      proxyUrl: `/api/places/photo?name=${encodeURIComponent(p.name!)}`,
      attributions: (p.authorAttributions ?? [])
        .map((a) => a.displayName)
        .filter((name): name is string => Boolean(name)),
    }));

  const nearestStation =
    lat !== 0 && lng !== 0
      ? await fetchNearestTransitStation(apiKey, lat, lng)
      : null;

  const walkingRoute =
    nearestStation && lat !== 0 && lng !== 0
      ? await fetchWalkingRouteFromStation(
          apiKey,
          nearestStation,
          venueName,
          lat,
          lng
        )
      : null;

  return {
    placeId: raw.id ?? cleanPlaceId,
    name: venueName,
    address: raw.formattedAddress ?? "Singapore",
    lat,
    lng,
    priceLevel: raw.priceLevel ?? null,
    rating: raw.rating ?? null,
    userRatingCount: raw.userRatingCount ?? null,
    primaryType: raw.primaryType ?? null,
    websiteUri: raw.websiteUri ?? null,
    googleMapsUri: raw.googleMapsUri ?? null,
    accessibilityOptions: raw.accessibilityOptions ?? {},
    reviews,
    photos,
    nearestStation,
    walkingRoute,
    fetchedAtUtc: new Date().toISOString(),
  };
}

export async function fetchPlacePhotoBytes(
  photoName: string,
  maxWidthPx = 800
): Promise<{ bytes: ArrayBuffer; contentType: string }> {
  const apiKey = getMapsApiKey();
  if (!apiKey) {
    throw new Error("GOOGLE_MAPS_API_KEY is not configured on the server.");
  }

  const cleanName = photoName.trim();
  if (!/^places\/[^/]+\/photos\/[^/]+$/.test(cleanName)) {
    throw new Error("Invalid Google Places photo resource name.");
  }

  const clampedWidth = Math.max(100, Math.min(1600, Math.round(maxWidthPx)));
  const url = `${PLACES_API_BASE}/${cleanName}/media?maxWidthPx=${clampedWidth}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "X-Goog-Api-Key": apiKey,
    },
  });

  if (!response.ok) {
    throw new Error(`Google Places photo fetch failed (${response.status}).`);
  }

  const contentType = response.headers.get("content-type") ?? "image/jpeg";
  const bytes = await response.arrayBuffer();
  return { bytes, contentType };
}
