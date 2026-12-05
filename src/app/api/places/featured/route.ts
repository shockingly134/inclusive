import { ok } from "@/lib/api-response";
import { isMapsConfigured, searchSingaporePlaces } from "@/lib/google-maps";

export interface FeaturedVenueItem {
  id: string;
  placeId: string | null;
  name: string;
  query: string;
  address: string;
  photoUrl: string | null;
  googleRating: number | null;
  userRatingCount: number | null;
}

const FEATURED_VENUE_SEEDS: Array<{
  id: string;
  name: string;
  query: string;
  fallbackAddress: string;
}> = [
  {
    id: "jewel-changi-airport",
    name: "Jewel Changi Airport",
    query: "Jewel Changi Airport, 78 Airport Blvd, Singapore",
    fallbackAddress: "78 Airport Blvd, Singapore 819666",
  },
  {
    id: "national-gallery-singapore",
    name: "National Gallery Singapore",
    query: "National Gallery Singapore, 1 St Andrew's Rd, Singapore",
    fallbackAddress: "1 St Andrew's Rd, Singapore 178957",
  },
  {
    id: "tiong-bahru-market",
    name: "Tiong Bahru Market",
    query: "Tiong Bahru Market, 30 Seng Poh Rd, Singapore",
    fallbackAddress: "30 Seng Poh Rd, Singapore 168898",
  },
  {
    id: "lau-pa-sat",
    name: "Lau Pa Sat",
    query: "Lau Pa Sat, 18 Raffles Quay, Singapore",
    fallbackAddress: "18 Raffles Quay, Singapore 048582",
  },
  {
    id: "gardens-flower-dome",
    name: "Gardens by the Bay Flower Dome",
    query: "Flower Dome, Gardens by the Bay, Singapore",
    fallbackAddress: "18 Marina Gardens Dr, Singapore 018953",
  },
  {
    id: "artscience-museum",
    name: "ArtScience Museum",
    query: "ArtScience Museum, 6 Bayfront Ave, Singapore",
    fallbackAddress: "6 Bayfront Ave, Singapore 018974",
  },
];

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
let cachedFeatured: {
  expiresAtMs: number;
  venues: FeaturedVenueItem[];
} | null = null;

export async function GET() {
  if (!isMapsConfigured()) {
    return ok({
      venues: FEATURED_VENUE_SEEDS.map((seed) => ({
        id: seed.id,
        placeId: null,
        name: seed.name,
        query: seed.query,
        address: seed.fallbackAddress,
        photoUrl: null,
        googleRating: null,
        userRatingCount: null,
      })),
    });
  }

  if (cachedFeatured && Date.now() < cachedFeatured.expiresAtMs) {
    return ok({ venues: cachedFeatured.venues });
  }

  const settled = await Promise.allSettled(
    FEATURED_VENUE_SEEDS.map(async (seed): Promise<FeaturedVenueItem> => {
      try {
        const matches = await searchSingaporePlaces(seed.query);
        const top = matches[0];
        if (!top) {
          return {
            id: seed.id,
            placeId: null,
            name: seed.name,
            query: seed.query,
            address: seed.fallbackAddress,
            photoUrl: null,
            googleRating: null,
            userRatingCount: null,
          };
        }

        const firstPhotoName = top.photos?.[0]?.name;
        const photoUrl = firstPhotoName
          ? `/api/places/photo?name=${encodeURIComponent(firstPhotoName)}&maxWidthPx=900`
          : null;

        return {
          id: seed.id,
          placeId: top.placeId,
          name: seed.name,
          query: seed.query,
          address: top.address || seed.fallbackAddress,
          photoUrl,
          googleRating: top.rating ?? null,
          userRatingCount: top.userRatingCount ?? null,
        };
      } catch {
        return {
          id: seed.id,
          placeId: null,
          name: seed.name,
          query: seed.query,
          address: seed.fallbackAddress,
          photoUrl: null,
          googleRating: null,
          userRatingCount: null,
        };
      }
    })
  );

  const venues: FeaturedVenueItem[] = settled.map((res, idx) =>
    res.status === "fulfilled"
      ? res.value
      : {
          id: FEATURED_VENUE_SEEDS[idx].id,
          placeId: null,
          name: FEATURED_VENUE_SEEDS[idx].name,
          query: FEATURED_VENUE_SEEDS[idx].query,
          address: FEATURED_VENUE_SEEDS[idx].fallbackAddress,
          photoUrl: null,
          googleRating: null,
          userRatingCount: null,
        }
  );

  // Cache only if at least one live photo or placeId resolved
  if (venues.some((v) => v.placeId !== null)) {
    cachedFeatured = {
      expiresAtMs: Date.now() + CACHE_TTL_MS,
      venues,
    };
  }

  return ok({ venues });
}
