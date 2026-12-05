"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Accessibility,
  Calendar,
  CalendarClock,
  Car,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Coffee,
  Compass,
  Film,
  Footprints,
  GitCompareArrows,
  Heart,
  Landmark,
  List as ListIcon,
  Loader2,
  Lock,
  Map as MapIcon,
  MapPin,
  Mic,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  TrainFront,
  Trees,
  Upload,
  Users,
  Utensils,
  X,
  Youtube,
} from "lucide-react";
import { isCloudAiReady } from "@/ai/firebase-client";
import { runRoutedModel } from "@/ai/model-router";
import { BottomSheet } from "@/components/BottomSheet";
import {
  PlacePhotoHeader,
  TrivagoRatingBadge,
} from "@/components/RankedAlternativesList";
import {
  SingaporeMapView,
  type SingaporeMapPin,
} from "@/components/SingaporeMapView";
import { evaluateVenue } from "@/core";
import type {
  AnonymousRequirementSet,
  JourneyContext,
  PlacesAccessibilityOptions,
  PriceLevel,
  StayDuration,
  TransportMode,
  VenueSnapshot,
  VerdictCode,
  VerifiedClaim,
} from "@/core/types";
import {
  extractVideoKeyFrames,
  startVoiceRecording,
  type ExtractedVideoKeyFrame,
  type VoiceRecordingHandle,
} from "@/lib/media-utils";

export interface VetSubmitPayload {
  venueQuery: string;
  placeId?: string;
  youtubeUrl: string;
  uploadedFrames: ExtractedVideoKeyFrame[];
}

export interface FindSubmitPayload {
  activity: string;
  area: string;
  radiusMeters: number;
}

export interface JourneyFormProps {
  mode: "vet" | "find";
  onModeChange?: (mode: "vet" | "find") => void;
  venueQuery: string;
  onVenueQueryChange: (val: string) => void;
  youtubeUrl: string;
  onYoutubeUrlChange: (val: string) => void;
  uploadedFrames: ExtractedVideoKeyFrame[];
  onUploadedFramesChange: (frames: ExtractedVideoKeyFrame[]) => void;
  activity: string;
  onActivityChange: (val: string) => void;
  area: string;
  onAreaChange: (val: string) => void;
  radiusMeters: number;
  onRadiusMetersChange: (val: number) => void;
  journey: JourneyContext;
  onJourneyChange: (next: JourneyContext) => void;
  requirements?: AnonymousRequirementSet;
  isRunning: boolean;
  onSubmitVet: (payload: VetSubmitPayload) => void;
  onSubmitFind: (payload: FindSubmitPayload) => void;
  selectedMemberCount?: number;
  onOpenFamilyTab?: () => void;
}

interface FeaturedVenueMeta {
  id: string;
  placeId: string | null;
  address: string;
  photoUrl: string | null;
  googleRating: number | null;
}

type CategoryFilter =
  | "All"
  | "Dining"
  | "Cafes"
  | "Parks"
  | "Museums"
  | "Malls";

interface RecommendedPlace {
  id: string;
  name: string;
  query: string;
  area: string;
  shortArea: string;
  lat: number;
  lng: number;
  category: Exclude<CategoryFilter, "All">;
  tags: Array<Exclude<CategoryFilter, "All">>;
  starRating: string;
  priceLevel: PriceLevel;
  highlight: string;
  compareActivity: string;
  nearestMrt: string;
  mrtWalkMeters: number;
  accessibilityOptions: PlacesAccessibilityOptions;
  baselineClaims: Array<
    Pick<VerifiedClaim, "aspect" | "polarity" | "quoteOrNote" | "appliesWhen">
  >;
}

const EMPTY_REQUIREMENTS: AnonymousRequirementSet = {
  items: [],
  hasMobilityOrStaminaNeed: false,
  requirementHash: "default-empty",
  memberCount: 0,
};

const RECOMMENDED_SG_PLACES: RecommendedPlace[] = [
  {
    id: "jewel-changi-airport",
    name: "Jewel Changi Airport",
    query: "Jewel Changi Airport, 78 Airport Blvd, Singapore",
    area: "Changi",
    shortArea: "78 Airport Blvd, Changi",
    lat: 1.3602,
    lng: 103.9898,
    category: "Malls",
    tags: ["Malls", "Dining", "Cafes"],
    starRating: "4.8",
    priceLevel: "PRICE_LEVEL_MODERATE",
    highlight: "Step-free lifts · Indoor aircon · MRT 140m",
    compareActivity: "family dining",
    nearestMrt: "Changi Airport MRT",
    mrtWalkMeters: 140,
    accessibilityOptions: {
      wheelchairAccessibleEntrance: true,
      wheelchairAccessibleRestroom: true,
      wheelchairAccessibleSeating: true,
      wheelchairAccessibleParking: true,
    },
    baselineClaims: [
      {
        aspect: "building_lift",
        polarity: 1,
        quoteOrNote: "Passenger lifts across all concourse and dining levels",
        appliesWhen: "always",
      },
      {
        aspect: "walk_shelter",
        polarity: 1,
        quoteOrNote: "Covered air-conditioned linkway from Changi Airport MRT",
        appliesWhen: "always",
      },
      {
        aspect: "aircon",
        polarity: 1,
        quoteOrNote: "Fully indoor air-conditioned complex",
        appliesWhen: "always",
      },
      {
        aspect: "station_lift",
        polarity: 1,
        quoteOrNote: "Direct lift access from Changi Airport MRT concourse",
        appliesWhen: "always",
      },
      {
        aspect: "aisle_space",
        polarity: 1,
        quoteOrNote: "Wide concourse walkways throughout",
        appliesWhen: "always",
      },
      {
        aspect: "noise",
        polarity: 0,
        quoteOrNote: "Lively near Rain Vortex; calmer corners in side wings",
        appliesWhen: "weekend",
      },
    ],
  },
  {
    id: "national-gallery-singapore",
    name: "National Gallery Singapore",
    query: "National Gallery Singapore, 1 St Andrew's Rd, Singapore",
    area: "City Hall",
    shortArea: "1 St Andrew's Rd, City Hall",
    lat: 1.2902,
    lng: 103.8515,
    category: "Museums",
    tags: ["Museums", "Cafes"],
    starRating: "4.7",
    priceLevel: "PRICE_LEVEL_INEXPENSIVE",
    highlight: "Wide galleries · Gentle ramps · Quiet rest spots",
    compareActivity: "quiet museum cafe",
    nearestMrt: "City Hall MRT",
    mrtWalkMeters: 260,
    accessibilityOptions: {
      wheelchairAccessibleEntrance: true,
      wheelchairAccessibleRestroom: true,
      wheelchairAccessibleSeating: true,
      wheelchairAccessibleParking: true,
    },
    baselineClaims: [
      {
        aspect: "ramp",
        polarity: 1,
        quoteOrNote: "Step-free Coleman Street entrance with gentle slope",
        appliesWhen: "always",
      },
      {
        aspect: "building_lift",
        polarity: 1,
        quoteOrNote: "Large gallery lifts connecting basement to rooftop",
        appliesWhen: "always",
      },
      {
        aspect: "quiet_corner",
        polarity: 1,
        quoteOrNote: "Calm gallery benches and low-traffic reading spaces",
        appliesWhen: "always",
      },
      {
        aspect: "noise",
        polarity: 1,
        quoteOrNote: "Calm museum acoustics away from tour groups",
        appliesWhen: "always",
      },
      {
        aspect: "aircon",
        polarity: 1,
        quoteOrNote: "Climate-controlled indoor galleries",
        appliesWhen: "always",
      },
      {
        aspect: "lighting_flashing",
        polarity: 1,
        quoteOrNote: "Steady gallery lighting in main wings",
        appliesWhen: "always",
      },
    ],
  },
  {
    id: "tiong-bahru-market",
    name: "Tiong Bahru Market",
    query: "Tiong Bahru Market, 30 Seng Poh Rd, Singapore",
    area: "Tiong Bahru",
    shortArea: "30 Seng Poh Rd, Tiong Bahru",
    lat: 1.2851,
    lng: 103.8324,
    category: "Dining",
    tags: ["Dining"],
    starRating: "4.6",
    priceLevel: "PRICE_LEVEL_INEXPENSIVE",
    highlight: "Lift to Level 2 · Seated hawker stalls · Busy lunch",
    compareActivity: "casual family dinner",
    nearestMrt: "Tiong Bahru MRT",
    mrtWalkMeters: 420,
    accessibilityOptions: {
      wheelchairAccessibleEntrance: true,
      wheelchairAccessibleRestroom: true,
      wheelchairAccessibleSeating: true,
    },
    baselineClaims: [
      {
        aspect: "building_lift",
        polarity: 1,
        quoteOrNote: "Passenger lift connects street level to Level 2 food centre",
        appliesWhen: "always",
      },
      {
        aspect: "aircon",
        polarity: -1,
        quoteOrNote: "Open-air fan-cooled hawker hall without air-conditioning",
        appliesWhen: "always",
      },
      {
        aspect: "crowding",
        polarity: -1,
        quoteOrNote: "Dense lunch and weekend morning crowd around popular stalls",
        appliesWhen: "weekend",
      },
      {
        aspect: "noise",
        polarity: -1,
        quoteOrNote: "High ambient chatter and clatter during peak meal hours",
        appliesWhen: "weekend",
      },
      {
        aspect: "queue",
        polarity: -1,
        quoteOrNote: "Standing queues at popular stalls during lunch",
        appliesWhen: "always",
      },
    ],
  },
  {
    id: "lau-pa-sat",
    name: "Lau Pa Sat",
    query: "Lau Pa Sat, 18 Raffles Quay, Singapore",
    area: "Raffles Place",
    shortArea: "18 Raffles Quay, CBD",
    lat: 1.2806,
    lng: 103.8504,
    category: "Dining",
    tags: ["Dining", "Cafes"],
    starRating: "4.5",
    priceLevel: "PRICE_LEVEL_INEXPENSIVE",
    highlight: "Level street entry · Spacious pavilion · Lively evenings",
    compareActivity: "hawker dining",
    nearestMrt: "Telok Ayer MRT",
    mrtWalkMeters: 220,
    accessibilityOptions: {
      wheelchairAccessibleEntrance: true,
      wheelchairAccessibleRestroom: true,
      wheelchairAccessibleSeating: true,
    },
    baselineClaims: [
      {
        aspect: "aisle_space",
        polarity: 1,
        quoteOrNote: "Wide perimeter walkways around historic pavilion",
        appliesWhen: "always",
      },
      {
        aspect: "aircon",
        polarity: -1,
        quoteOrNote: "Open-air breezy pavilion without indoor aircon",
        appliesWhen: "always",
      },
      {
        aspect: "noise",
        polarity: -1,
        quoteOrNote: "Lively evening music and crowd bustle after 7pm",
        appliesWhen: "evening",
      },
      {
        aspect: "station_lift",
        polarity: 1,
        quoteOrNote: "Telok Ayer MRT street lift nearby",
        appliesWhen: "always",
      },
    ],
  },
  {
    id: "gardens-flower-dome",
    name: "Gardens by the Bay Flower Dome",
    query: "Flower Dome, Gardens by the Bay, Singapore",
    area: "Marina Bay",
    shortArea: "18 Marina Gardens Dr",
    lat: 1.2845,
    lng: 103.8648,
    category: "Parks",
    tags: ["Parks", "Museums"],
    starRating: "4.9",
    priceLevel: "PRICE_LEVEL_MODERATE",
    highlight: "Cool indoor conservatory · Step-free paths · Shuttle buggy",
    compareActivity: "indoor garden outing",
    nearestMrt: "Bayfront MRT",
    mrtWalkMeters: 680,
    accessibilityOptions: {
      wheelchairAccessibleEntrance: true,
      wheelchairAccessibleRestroom: true,
      wheelchairAccessibleSeating: true,
      wheelchairAccessibleParking: true,
    },
    baselineClaims: [
      {
        aspect: "indoor",
        polarity: 1,
        quoteOrNote: "Fully enclosed conservatory sheltered from rain and sun",
        appliesWhen: "always",
      },
      {
        aspect: "aircon",
        polarity: 1,
        quoteOrNote: "Cool 23°C indoor climate",
        appliesWhen: "always",
      },
      {
        aspect: "ramp",
        polarity: 1,
        quoteOrNote: "Smooth winding paths with gentle slopes and lifts",
        appliesWhen: "always",
      },
      {
        aspect: "walk_shelter",
        polarity: 0,
        quoteOrNote: "Outdoor stretch from Bayfront MRT; indoor shuttle available",
        appliesWhen: "always",
      },
      {
        aspect: "noise",
        polarity: 1,
        quoteOrNote: "Calm botanical ambience",
        appliesWhen: "always",
      },
    ],
  },
  {
    id: "artscience-museum",
    name: "ArtScience Museum",
    query: "ArtScience Museum, 6 Bayfront Ave, Singapore",
    area: "Bayfront",
    shortArea: "6 Bayfront Ave, Marina Bay",
    lat: 1.2863,
    lng: 103.8593,
    category: "Museums",
    tags: ["Museums", "Malls"],
    starRating: "4.7",
    priceLevel: "PRICE_LEVEL_MODERATE",
    highlight: "Wide lifts · Step-free galleries · Calm morning hours",
    compareActivity: "family museum visit",
    nearestMrt: "Bayfront MRT",
    mrtWalkMeters: 310,
    accessibilityOptions: {
      wheelchairAccessibleEntrance: true,
      wheelchairAccessibleRestroom: true,
      wheelchairAccessibleSeating: true,
      wheelchairAccessibleParking: true,
    },
    baselineClaims: [
      {
        aspect: "building_lift",
        polarity: 1,
        quoteOrNote: "Spacious passenger lifts across all exhibition floors",
        appliesWhen: "always",
      },
      {
        aspect: "lighting_flashing",
        polarity: 0,
        quoteOrNote: "Some digital art rooms feature dark projections and bright LEDs",
        appliesWhen: "always",
      },
      {
        aspect: "lighting_level",
        polarity: 0,
        quoteOrNote: "Dim projection rooms inside Future World",
        appliesWhen: "always",
      },
      {
        aspect: "aircon",
        polarity: 1,
        quoteOrNote: "Fully air-conditioned indoor museum",
        appliesWhen: "always",
      },
      {
        aspect: "walk_shelter",
        polarity: 1,
        quoteOrNote: "Covered linkway via The Shoppes at Marina Bay Sands",
        appliesWhen: "always",
      },
    ],
  },
];

const CATEGORY_MEDALLIONS: Array<{
  id: CategoryFilter;
  label: string;
  bg: string;
  accent: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: "All", label: "All", bg: "#E3F2F3", accent: "#0B5D66", Icon: Compass },
  { id: "Dining", label: "Dining", bg: "#FBF2DC", accent: "#8A5200", Icon: Utensils },
  { id: "Cafes", label: "Cafes", bg: "#EFE7DC", accent: "#6B4423", Icon: Coffee },
  { id: "Parks", label: "Parks", bg: "#E4F4EC", accent: "#0E6844", Icon: Trees },
  { id: "Museums", label: "Museums", bg: "#E7EFFC", accent: "#1D469E", Icon: Landmark },
  { id: "Malls", label: "Malls", bg: "#F3EAEF", accent: "#6E2E52", Icon: ShoppingBag },
];

const WIZARD_ACTIVITY_TILES: Array<{
  id: string;
  label: string;
  activityQuery: string;
  category: Exclude<CategoryFilter, "All">;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: "dining", label: "Dining", activityQuery: "casual family dinner", category: "Dining", Icon: Utensils },
  { id: "cafe", label: "Cafe", activityQuery: "quiet afternoon cafe", category: "Cafes", Icon: Coffee },
  { id: "museum", label: "Museum / Gallery", activityQuery: "indoor museum gallery", category: "Museums", Icon: Landmark },
  { id: "park", label: "Park / Garden", activityQuery: "sheltered park garden", category: "Parks", Icon: Trees },
  { id: "mall", label: "Shopping / Mall", activityQuery: "indoor mall dining", category: "Malls", Icon: ShoppingBag },
  { id: "hawker", label: "Food Court", activityQuery: "hawker food court", category: "Dining", Icon: Utensils },
];

const TIME_SLOTS = [
  { id: "morning", label: "Morning", window: "10am–12pm", hour: 10 },
  { id: "afternoon", label: "Afternoon", window: "2pm–4pm", hour: 14 },
  { id: "evening", label: "Evening", window: "7pm–9pm", hour: 19 },
  { id: "late", label: "Late", window: "9pm–11pm", hour: 21 },
] as const;

const TRANSPORT_OPTIONS: Array<{
  value: TransportMode;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { value: "car_wheelchair", label: "Wheelchair Car", Icon: Accessibility },
  { value: "car_standard", label: "Family Car", Icon: Car },
  { value: "taxi_grab", label: "Taxi / Grab", Icon: Car },
  { value: "mrt_bus", label: "MRT / Bus", Icon: TrainFront },
  { value: "walking_mobility_aid", label: "Walking", Icon: Footprints },
];

const STAY_DURATION_OPTIONS: Array<{ value: StayDuration; label: string }> = [
  { value: "quick_under_45m", label: "<45m" },
  { value: "meal_1_to_2h", label: "1–2h" },
  { value: "extended_3h_plus", label: "3h+" },
];

const BUDGET_PRESETS: Array<{ label: string; value: number | null }> = [
  { label: "Up to S$20", value: 20 },
  { label: "S$35", value: 35 },
  { label: "S$60", value: 60 },
  { label: "Any", value: null },
];

const RADIUS_OPTIONS = [
  { label: "1 km", value: 1000 },
  { label: "3 km", value: 3000 },
  { label: "5 km", value: 5000 },
] as const;

interface SgtDayItem {
  isoDate: string;
  weekdayShort: string;
  dayNum: string;
  fullLabel: string;
}

function getSgtDateParts(date: Date): {
  isoDate: string;
  weekdayShort: string;
  dayNum: string;
  fullLabel: string;
  monthLabel: string;
  hour: number;
} {
  const sgtMs = date.getTime() + 8 * 60 * 60 * 1000;
  const sgt = new Date(sgtMs);
  const isoDate = sgt.toISOString().slice(0, 10);
  const hour = sgt.getUTCHours();

  const weekdayShort = new Intl.DateTimeFormat("en-SG", {
    timeZone: "Asia/Singapore",
    weekday: "short",
  }).format(date);
  const dayNum = new Intl.DateTimeFormat("en-SG", {
    timeZone: "Asia/Singapore",
    day: "numeric",
  }).format(date);
  const fullLabel = new Intl.DateTimeFormat("en-SG", {
    timeZone: "Asia/Singapore",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
  const monthLabel = new Intl.DateTimeFormat("en-SG", {
    timeZone: "Asia/Singapore",
    month: "long",
    year: "numeric",
  }).format(date);

  return { isoDate, weekdayShort, dayNum, fullLabel, monthLabel, hour };
}

function buildSgtDays(startOffsetDays: number, count: number): SgtDayItem[] {
  const base = Date.now();
  const days: SgtDayItem[] = [];
  for (let i = 0; i < count; i += 1) {
    const d = new Date(base + (startOffsetDays + i) * 24 * 60 * 60 * 1000);
    const parts = getSgtDateParts(d);
    days.push({
      isoDate: parts.isoDate,
      weekdayShort: parts.weekdayShort,
      dayNum: parts.dayNum,
      fullLabel: parts.fullLabel,
    });
  }
  return days;
}

function combineSgtDateAndHourToUtc(isoDate: string, hour: number): string {
  const hh = String(hour).padStart(2, "0");
  const parsed = Date.parse(`${isoDate}T${hh}:00:00+08:00`);
  if (!Number.isFinite(parsed)) return new Date().toISOString();
  return new Date(parsed).toISOString();
}

function getVerdictDotClass(verdict: VerdictCode): string {
  switch (verdict) {
    case "evidence_matches":
      return "bg-[var(--iw-ok)]";
    case "workable_with_tweaks":
      return "bg-[var(--iw-warn)]";
    case "evidence_flags_blockers":
      return "bg-[var(--iw-danger)]";
    case "insufficient_evidence":
      return "bg-[var(--iw-unknown)]";
  }
}

function getShortVerdictLabel(verdict: VerdictCode): string {
  switch (verdict) {
    case "evidence_matches":
      return "Good match";
    case "workable_with_tweaks":
      return "Workable";
    case "evidence_flags_blockers":
      return "Has snags";
    case "insufficient_evidence":
      return "Check more";
  }
}

function buildBaselineSnapshot(
  place: RecommendedPlace,
  live?: FeaturedVenueMeta,
): VenueSnapshot {
  return {
    placeId: live?.placeId || place.id,
    name: place.name,
    address: live?.address || place.shortArea,
    lat: place.lat,
    lng: place.lng,
    priceLevel: place.priceLevel,
    rating: live?.googleRating ?? Number(place.starRating),
    accessibilityOptions: place.accessibilityOptions,
    reviews: [],
    photos: [],
    nearestStation: {
      placeId: `${place.id}-mrt`,
      name: place.nearestMrt,
      lat: place.lat,
      lng: place.lng,
      distanceMeters: place.mrtWalkMeters,
    },
    walkingRoute: {
      distanceMeters: place.mrtWalkMeters,
      durationSeconds: Math.round(place.mrtWalkMeters / 1.15),
      originName: place.nearestMrt,
      destinationName: place.name,
    },
    fetchedAtUtc: "2026-12-01T00:00:00.000Z",
  };
}

function buildBaselineVerifiedClaims(place: RecommendedPlace): VerifiedClaim[] {
  const claims: VerifiedClaim[] = [];
  if (place.accessibilityOptions.wheelchairAccessibleEntrance) {
    claims.push({
      id: `${place.id}-places-entry`,
      aspect: "entrance_steps",
      polarity: 1,
      sourceType: "places_structured",
      quoteOrNote: "Step-free entrance listed on Google Places",
      appliesWhen: "always",
      observedAtUtc: "2026-12-01T00:00:00.000Z",
    });
  }
  if (place.accessibilityOptions.wheelchairAccessibleRestroom) {
    claims.push({
      id: `${place.id}-places-restroom`,
      aspect: "toilet_accessible",
      polarity: 1,
      sourceType: "places_structured",
      quoteOrNote: "Step-free restroom listed on Google Places",
      appliesWhen: "always",
      observedAtUtc: "2026-12-01T00:00:00.000Z",
    });
  }
  if (place.accessibilityOptions.wheelchairAccessibleSeating) {
    claims.push({
      id: `${place.id}-places-seating`,
      aspect: "seating",
      polarity: 1,
      sourceType: "places_structured",
      quoteOrNote: "Step-free seating listed on Google Places",
      appliesWhen: "always",
      observedAtUtc: "2026-12-01T00:00:00.000Z",
    });
  }
  if (place.accessibilityOptions.wheelchairAccessibleParking) {
    claims.push({
      id: `${place.id}-places-parking`,
      aspect: "parking_dropoff",
      polarity: 1,
      sourceType: "places_structured",
      quoteOrNote: "Priority parking listed on Google Places",
      appliesWhen: "always",
      observedAtUtc: "2026-12-01T00:00:00.000Z",
    });
  }
  place.baselineClaims.forEach((b, idx) => {
    claims.push({
      id: `${place.id}-base-${idx}`,
      aspect: b.aspect,
      polarity: b.polarity,
      sourceType: "community_text",
      quoteOrNote: b.quoteOrNote,
      appliesWhen: b.appliesWhen,
      observedAtUtc: "2026-11-15T00:00:00.000Z",
    });
  });
  return claims;
}

export function JourneyForm({
  mode,
  onModeChange,
  venueQuery,
  onVenueQueryChange,
  youtubeUrl,
  onYoutubeUrlChange,
  uploadedFrames,
  onUploadedFramesChange,
  activity,
  onActivityChange,
  area,
  onAreaChange,
  radiusMeters,
  onRadiusMetersChange,
  journey,
  onJourneyChange,
  requirements = EMPTY_REQUIREMENTS,
  isRunning,
  onSubmitVet,
  onSubmitFind,
  selectedMemberCount = 0,
  onOpenFamilyTab,
}: JourneyFormProps) {
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [showDateStrip, setShowDateStrip] = useState(false);
  const [selectedDayKey, setSelectedDayKey] = useState<string>("any");
  const [dayPageOffset, setDayPageOffset] = useState(0);
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("All");
  const [selectedTileId, setSelectedTileId] = useState<string>("dining");
  const [savedPlaceIds, setSavedPlaceIds] = useState<Record<string, boolean>>(
    {},
  );
  const [featuredById, setFeaturedById] = useState<
    Record<string, FeaturedVenueMeta>
  >({});

  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);

  const [extractingVideo, setExtractingVideo] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isParsingVoice, setIsParsingVoice] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const recordingRef = useRef<VoiceRecordingHandle | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/places/featured")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (json: { data?: { venues?: FeaturedVenueMeta[] } } | null) => {
          if (!active || !json?.data?.venues) return;
          const map: Record<string, FeaturedVenueMeta> = {};
          for (const v of json.data.venues) {
            map[v.id] = v;
          }
          setFeaturedById(map);
        },
      )
      .catch(() => {
        // Fallback editorial SVG cover renders cleanly
      });
    return () => {
      active = false;
    };
  }, []);

  const sgtStripDays = useMemo(
    () => buildSgtDays(dayPageOffset, 7),
    [dayPageOffset],
  );
  const calendarDays = useMemo(() => buildSgtDays(0, 14), []);

  const plannedSgtParts = useMemo(() => {
    const parsed = Date.parse(journey.plannedAtUtc);
    return getSgtDateParts(
      new Date(Number.isFinite(parsed) ? parsed : Date.now()),
    );
  }, [journey.plannedAtUtc]);

  const activeTimeSlot = useMemo(() => {
    const h = plannedSgtParts.hour;
    if (h < 13) return TIME_SLOTS[0];
    if (h < 17) return TIME_SLOTS[1];
    if (h < 20) return TIME_SLOTS[2];
    return TIME_SLOTS[3];
  }, [plannedSgtParts.hour]);

  // Live deterministic matrix score calculation per featured venue using current requirements & journey
  const evaluatedRecommendations = useMemo(() => {
    const q = venueQuery.trim().toLowerCase();
    const filtered = RECOMMENDED_SG_PLACES.filter((place) => {
      const catMatch =
        selectedCategory === "All" || place.tags.includes(selectedCategory);
      if (!catMatch) return false;
      if (!q || q.includes("http")) return true;
      const matchesText =
        place.name.toLowerCase().includes(q) ||
        place.area.toLowerCase().includes(q) ||
        place.highlight.toLowerCase().includes(q);
      return (
        matchesText ||
        RECOMMENDED_SG_PLACES.some((p) => p.query.toLowerCase() === q)
      );
    });

    return filtered.map((place) => {
      const live = featuredById[place.id];
      const snapshot = buildBaselineSnapshot(place, live);
      const verifiedClaims = buildBaselineVerifiedClaims(place);
      const evaluation = evaluateVenue({
        snapshot,
        requirements,
        journey,
        verifiedClaims,
        rejectedClaims: [],
      });
      return {
        place,
        live,
        evaluation,
        matrixScore: Math.round(evaluation.breakdown.totalScore),
        estimatedCost: evaluation.breakdown.estimatedCostPerPersonSgd,
      };
    });
  }, [selectedCategory, venueQuery, featuredById, requirements, journey]);

  const mapPins = useMemo<SingaporeMapPin[]>(
    () =>
      evaluatedRecommendations.map(({ place, live, evaluation, matrixScore, estimatedCost }) => ({
        id: place.id,
        name: place.name,
        address: live?.address || place.shortArea,
        lat: place.lat,
        lng: place.lng,
        photoUrl: live?.photoUrl ?? null,
        matrixScore,
        verdict: evaluation.verdict,
        verdictLabel: getShortVerdictLabel(evaluation.verdict),
        starRating:
          live?.googleRating !== null && live?.googleRating !== undefined
            ? live.googleRating.toFixed(1)
            : place.starRating,
        highlight: place.highlight,
        costLabel:
          estimatedCost !== null ? `Est. S$${Math.round(estimatedCost)}` : undefined,
        categoryLabel: place.category,
      })),
    [evaluatedRecommendations],
  );

  const handleSelectDay = (isoDate: string) => {
    setSelectedDayKey(isoDate);
    if (isoDate === "any") return;
    onJourneyChange({
      ...journey,
      plannedAtUtc: combineSgtDateAndHourToUtc(isoDate, activeTimeSlot.hour),
    });
  };

  const handleSelectTimeSlot = (hour: number) => {
    const targetDate =
      selectedDayKey !== "any" ? selectedDayKey : plannedSgtParts.isoDate;
    onJourneyChange({
      ...journey,
      plannedAtUtc: combineSgtDateAndHourToUtc(targetDate, hour),
    });
  };

  const handleVideoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setVideoError(null);
    setExtractingVideo(true);
    try {
      const frames = await extractVideoKeyFrames(file, 6);
      onUploadedFramesChange(frames);
      setUploadedFileName(file.name);
    } catch (err) {
      setVideoError(
        err instanceof Error
          ? err.message
          : "Couldn't read frames from that video.",
      );
    } finally {
      setExtractingVideo(false);
    }
  };

  const handleVoiceToggle = async () => {
    setVoiceMessage(null);

    if (isRecordingVoice && recordingRef.current) {
      setIsRecordingVoice(false);
      setIsParsingVoice(true);
      try {
        const audio = await recordingRef.current.stop();
        recordingRef.current = null;

        if (!isCloudAiReady()) {
          setVoiceMessage(
            "Voice clip recorded. Add the server Gemini key (see ENV_SETUP.md) to transcribe, or type a place name instead.",
          );
          return;
        }

        const prompt = `Listen to this spoken Singapore outing request (may include Singlish) and extract JSON ONLY:
{
  "transcript": "what the speaker said",
  "venueQuery": "specific Singapore venue name if mentioned, else empty string",
  "activity": "cuisine or outing activity if searching, else empty string",
  "area": "Singapore neighbourhood/MRT area if mentioned, else empty string",
  "transportMode": "car_wheelchair | car_standard | taxi_grab | mrt_bus | walking_mobility_aid | null",
  "budgetPerPersonSgd": number_or_null,
  "expectRainOrHeat": boolean_or_null
}
Keep transcript concrete and descriptive of places and travel modes only.`;

        const result = await runRoutedModel({
          taskName: "VoiceQuery_parse_outing",
          mode: "ONLY_IN_CLOUD",
          contents: [
            { text: prompt },
            {
              inlineData: {
                mimeType: audio.mimeType || "audio/webm",
                data: audio.base64,
              },
            },
          ],
          payloadSummary:
            "Voice search transcription for place and trip details",
          containedPersonalData: false,
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        });

        const parsed = JSON.parse(result.text) as Record<string, unknown>;
        if (
          typeof parsed.venueQuery === "string" &&
          parsed.venueQuery.trim()
        ) {
          onVenueQueryChange(parsed.venueQuery.trim());
        } else if (
          typeof parsed.transcript === "string" &&
          parsed.transcript.trim()
        ) {
          onVenueQueryChange(parsed.transcript.trim());
        }

        if (typeof parsed.activity === "string" && parsed.activity.trim()) {
          onActivityChange(parsed.activity.trim());
        }
        if (typeof parsed.area === "string" && parsed.area.trim()) {
          onAreaChange(parsed.area.trim());
        }

        const nextJourney = { ...journey };
        if (
          typeof parsed.transportMode === "string" &&
          TRANSPORT_OPTIONS.some((t) => t.value === parsed.transportMode)
        ) {
          nextJourney.transportMode = parsed.transportMode as TransportMode;
        }
        if (
          typeof parsed.budgetPerPersonSgd === "number" &&
          Number.isFinite(parsed.budgetPerPersonSgd) &&
          parsed.budgetPerPersonSgd >= 0
        ) {
          nextJourney.budgetPerPersonSgd = Math.round(
            parsed.budgetPerPersonSgd,
          );
        }
        if (typeof parsed.expectRainOrHeat === "boolean") {
          nextJourney.expectRainOrHeat = parsed.expectRainOrHeat;
        }
        onJourneyChange(nextJourney);

        setVoiceMessage(
          typeof parsed.transcript === "string" && parsed.transcript.trim()
            ? `Heard: "${parsed.transcript.trim()}"`
            : "Updated your plan from voice.",
        );
      } catch (err) {
        setVoiceMessage(
          err instanceof Error
            ? err.message
            : "Couldn't catch that. Try speaking again or typing.",
        );
      } finally {
        setIsParsingVoice(false);
      }
      return;
    }

    try {
      const handle = await startVoiceRecording();
      recordingRef.current = handle;
      setIsRecordingVoice(true);
    } catch (err) {
      setVoiceMessage(
        err instanceof Error
          ? err.message
          : "Mic access is blocked. Allow microphone access in your browser.",
      );
    }
  };

  const handleQuickCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRunning || !venueQuery.trim()) return;
    onModeChange?.("vet");
    onSubmitVet({
      venueQuery: venueQuery.trim(),
      youtubeUrl: youtubeUrl.trim(),
      uploadedFrames,
    });
  };

  const handleVetCard = (place: RecommendedPlace) => {
    if (isRunning) return;
    const live = featuredById[place.id];
    onModeChange?.("vet");
    onVenueQueryChange(place.query);
    onSubmitVet({
      venueQuery: place.query,
      ...(live?.placeId ? { placeId: live.placeId } : {}),
      youtubeUrl: youtubeUrl.trim(),
      uploadedFrames,
    });
  };

  const handleCompareCard = (place: RecommendedPlace) => {
    if (isRunning) return;
    onModeChange?.("find");
    onActivityChange(place.compareActivity);
    onAreaChange(place.area);
    onSubmitFind({
      activity: place.compareActivity,
      area: place.area,
      radiusMeters,
    });
  };

  const handleWizardSubmit = () => {
    if (isRunning) return;
    setWizardOpen(false);
    if (mode === "vet") {
      const query = venueQuery.trim() || activity.trim();
      if (!query) return;
      onSubmitVet({
        venueQuery: query,
        youtubeUrl: youtubeUrl.trim(),
        uploadedFrames,
      });
    } else {
      if (!activity.trim() || !area.trim()) return;
      onSubmitFind({
        activity: activity.trim(),
        area: area.trim(),
        radiusMeters,
      });
    }
  };

  const toggleSaved = (id: string) => {
    setSavedPlaceIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const transportLabel =
    TRANSPORT_OPTIONS.find((t) => t.value === journey.transportMode)?.label ??
    "MRT / Bus";

  const wizardSummaryLine = `${
    mode === "vet"
      ? venueQuery.split(",")[0] || "Pick a place"
      : activity || "Pick activity"
  } · ${plannedSgtParts.weekdayShort} ${activeTimeSlot.label} · ${journey.groupSize} ${
    journey.groupSize === 1 ? "person" : "people"
  } · ${transportLabel}${
    journey.budgetPerPersonSgd !== null
      ? ` · up to S$${journey.budgetPerPersonSgd}`
      : ""
  }`;

  return (
    <div className="space-y-5">
      {/* 1. Editorial Plans Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[28px] font-semibold tracking-[-0.015em] text-[var(--iw-ink)] leading-tight">
            Find a Place
          </h1>
          <p className="text-xs text-[var(--iw-ink-muted)]">
            Singapore · Live matrix fit for{" "}
            {selectedMemberCount > 0
              ? `${selectedMemberCount} joining`
              : "your outing"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onOpenFamilyTab && (
            <button
              type="button"
              onClick={onOpenFamilyTab}
              className="app-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#B8B0A0] bg-[var(--iw-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--iw-ink)]"
            >
              <Users className="h-3.5 w-3.5 text-[var(--iw-brand)]" strokeWidth={1.75} aria-hidden="true" />
              <span className="tabular-nums">
                {selectedMemberCount} joining
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setWizardStep(1);
              setWizardOpen(true);
            }}
            aria-label="New 3-step plan"
            title="New 3-step plan"
            className="app-press inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--iw-brand)] text-[var(--iw-brand-ink)] shadow-xs hover:bg-[var(--iw-brand-hover)]"
          >
            <Plus className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 2. Editorial Search Pill + Circular Filter Button (matching Image #1) */}
      <form onSubmit={handleQuickCheck} className="space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-2 rounded-full border border-[#B8B0A0] bg-[var(--iw-surface)] px-4 py-1 shadow-xs focus-within:border-[var(--iw-brand)]">
            <Search
              className="h-[18px] w-[18px] shrink-0 text-[var(--iw-ink-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              type="text"
              value={venueQuery}
              onChange={(e) => onVenueQueryChange(e.target.value)}
              placeholder="Search Singapore places or Maps link"
              aria-label="Search Singapore places or Maps link"
              className="min-h-[42px] min-w-0 flex-1 bg-transparent text-[16px] text-[var(--iw-ink)] placeholder:text-[var(--iw-ink-muted)] focus:outline-none"
            />

            {venueQuery && (
              <button
                type="button"
                onClick={() => onVenueQueryChange("")}
                aria-label="Clear search"
                className="app-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--iw-ink-muted)] hover:bg-[var(--iw-surface-alt)]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={handleVoiceToggle}
              disabled={isParsingVoice}
              aria-pressed={isRecordingVoice}
              aria-label={
                isRecordingVoice ? "Stop voice search" : "Search by voice"
              }
              className={`app-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                isRecordingVoice
                  ? "bg-[var(--iw-danger-soft)] text-[var(--iw-danger-ink)]"
                  : "text-[var(--iw-brand)] hover:bg-[var(--iw-surface-alt)]"
              }`}
            >
              {isParsingVoice ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              ) : isRecordingVoice ? (
                <Square className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Mic className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            <button
              type="submit"
              disabled={isRunning || !venueQuery.trim()}
              className="app-press inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-full bg-[var(--iw-brand)] px-4 text-xs font-medium text-[var(--iw-brand-ink)] hover:bg-[var(--iw-brand-hover)] disabled:opacity-50"
            >
              {isRunning ? "Checking…" : "Check"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setWizardStep(1);
              setWizardOpen(true);
            }}
            aria-label="Open 3-step plan filters"
            title="Plan filters"
            className="app-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#B8B0A0] bg-[var(--iw-surface)] text-[var(--iw-ink)] shadow-xs hover:border-[var(--iw-brand)]"
          >
            <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Dual Date & Time | Filter pill row (matching Image #2) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setShowDateStrip((v) => !v)}
            aria-expanded={showDateStrip}
            className={`app-press flex min-h-[42px] items-center justify-center gap-2 rounded-full border px-4 text-xs font-medium shadow-xs ${
              showDateStrip
                ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                : "border-[#B8B0A0] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
            }`}
          >
            <Calendar className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">
              {selectedDayKey === "any"
                ? "Date & Time"
                : `${plannedSgtParts.weekdayShort} ${plannedSgtParts.dayNum} · ${activeTimeSlot.label}`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setWizardStep(2);
              setWizardOpen(true);
            }}
            className="app-press flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-[#B8B0A0] bg-[var(--iw-surface)] px-4 text-xs font-medium text-[var(--iw-ink)] shadow-xs"
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">
              {transportLabel}
              {journey.budgetPerPersonSgd !== null
                ? ` · ≤S$${journey.budgetPerPersonSgd}`
                : ""}
            </span>
          </button>
        </div>

        {voiceMessage && (
          <p className="rounded-2xl border border-[var(--iw-cloud-border)] bg-[var(--iw-cloud-soft)] px-3.5 py-2 text-xs text-[var(--iw-cloud)]">
            {voiceMessage}
          </p>
        )}
      </form>

      {/* Collapsible SGT Day-Strip */}
      {showDateStrip && (
        <div className="space-y-2.5 rounded-2xl border border-[#C9C1B2] bg-[#EFEAE0]/70 p-3.5">
          <div className="flex items-center justify-between text-xs text-[var(--iw-ink-muted)]">
            <span>{plannedSgtParts.monthLabel} · SG time</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDayPageOffset((d) => Math.max(0, d - 7))}
                aria-label="Previous week"
                className="app-press inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--iw-surface)]"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDayPageOffset(0);
                  setSelectedDayKey("any");
                }}
                className="app-press rounded-full px-2.5 py-1 text-xs font-medium text-[var(--iw-ink)] hover:bg-[var(--iw-surface)]"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setDayPageOffset((d) => d + 7)}
                aria-label="Next week"
                className="app-press inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--iw-surface)]"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="touch-rail gap-2 pb-1">
            <button
              type="button"
              onClick={() => handleSelectDay("any")}
              aria-pressed={selectedDayKey === "any"}
              className={`touch-rail-item app-press flex min-h-[58px] w-[54px] flex-col items-center justify-center gap-1 rounded-2xl border text-xs font-medium ${
                selectedDayKey === "any"
                  ? "border-[var(--iw-brand)] bg-[var(--iw-brand)] text-[var(--iw-brand-ink)]"
                  : "border-[#D5CEC0] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
              }`}
            >
              <span>Any</span>
              <Calendar className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>

            {sgtStripDays.map((day) => {
              const active = selectedDayKey === day.isoDate;
              return (
                <button
                  key={day.isoDate}
                  type="button"
                  onClick={() => handleSelectDay(day.isoDate)}
                  aria-pressed={active}
                  className={`touch-rail-item app-press flex min-h-[58px] w-[54px] flex-col items-center justify-center gap-0.5 rounded-2xl border ${
                    active
                      ? "border-[var(--iw-brand)] bg-[var(--iw-brand)] text-[var(--iw-brand-ink)]"
                      : "border-[#D5CEC0] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                  }`}
                >
                  <span className="text-[11px] opacity-80">
                    {day.weekdayShort}
                  </span>
                  <span className="tabular-nums text-sm font-semibold">
                    {day.dayNum}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="touch-rail gap-1.5 pb-0.5">
            {TIME_SLOTS.map((slot) => {
              const selected = activeTimeSlot.id === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => handleSelectTimeSlot(slot.hour)}
                  className={`touch-rail-item app-press min-h-[36px] whitespace-nowrap rounded-full border px-3 text-xs font-medium ${
                    selected
                      ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                      : "border-[#D5CEC0] bg-[var(--iw-surface)] text-[var(--iw-ink-secondary)]"
                  }`}
                >
                  {slot.label} ({slot.window})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Serif Prompt + Circular Category Medallions (matching Image #1) */}
      <section aria-label="Outing categories" className="space-y-3">
        <h2 className="font-serif text-[22px] font-medium tracking-[-0.015em] text-[var(--iw-ink)] leading-snug">
          What kind of place are you looking for?
        </h2>

        <div className="touch-rail gap-3.5 pb-1">
          {CATEGORY_MEDALLIONS.map((cat) => {
            const Icon = cat.Icon;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                aria-pressed={active}
                className="touch-rail-item app-press flex w-[70px] flex-col items-center gap-1.5 text-center"
              >
                <span
                  style={{ backgroundColor: cat.bg, color: cat.accent }}
                  className={`relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 shadow-xs ${
                    active
                      ? "border-[var(--iw-brand)] ring-2 ring-[var(--iw-brand)]/25"
                      : "border-[#D5CEC0]"
                  }`}
                >
                  {/* Subtle editorial botanical/architectural ring accent */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-1.5 rounded-full border border-current/15"
                  />
                  <Icon className="relative h-6 w-6" strokeWidth={1.65} aria-hidden="true" />
                </span>
                <span
                  className={`text-xs ${
                    active
                      ? "font-semibold text-[var(--iw-brand)]"
                      : "font-medium text-[var(--iw-ink-secondary)]"
                  }`}
                >
                  {cat.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Framed Editorial Location Cards OR Singapore Map View */}
      {viewMode === "list" ? (
        <section
          aria-label="Recommended Singapore outing places"
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {evaluatedRecommendations.map(
              ({ place, live, evaluation, matrixScore, estimatedCost }, idx) => {
                const displayRating =
                  live?.googleRating !== null &&
                  live?.googleRating !== undefined
                    ? live.googleRating.toFixed(1)
                    : place.starRating;
                const isSaved = Boolean(savedPlaceIds[place.id]);

                return (
                  <article
                    key={place.id}
                    className="app-press-surface flex flex-col justify-between rounded-[20px] border-[1.5px] border-[#C9C1B2] bg-[#EFEAE0] p-3.5 shadow-xs transition-transform duration-150"
                  >
                    {/* Inset Rounded Photo with Circular Actions */}
                    <div className="relative overflow-hidden rounded-xl border border-[#D5CEC0]/80">
                      <PlacePhotoHeader
                        photoUrl={live?.photoUrl ?? null}
                        alt={place.name}
                        heightClass="h-44"
                        variantSeed={idx}
                        topRightBadges={
                          <button
                            type="button"
                            onClick={() => toggleSaved(place.id)}
                            aria-label={
                              isSaved
                                ? `Remove ${place.name} from saved`
                                : `Save ${place.name}`
                            }
                            aria-pressed={isSaved}
                            className="app-press inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D5CEC0] bg-[#FAF8F4]/95 text-[var(--iw-brand)] shadow-xs backdrop-blur-sm"
                          >
                            <Heart
                              className={`h-4 w-4 ${isSaved ? "fill-current" : ""}`}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          </button>
                        }
                      />

                      {/* Bottom-right circular Compare nearby button (matching Image #1) */}
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() => handleCompareCard(place)}
                        aria-label={`Compare places near ${place.name}`}
                        title={`Compare nearby (${place.area})`}
                        className="app-press absolute right-3 bottom-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D5CEC0] bg-[#FAF8F4]/95 text-[var(--iw-brand)] shadow-xs backdrop-blur-sm disabled:opacity-50"
                      >
                        <GitCompareArrows
                          className="h-4 w-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    {/* Below Inset Photo (inside warm linen frame) */}
                    <div className="mt-3 space-y-2.5 px-0.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <h3 className="font-serif text-[20px] font-medium leading-snug tracking-[0.01em] text-[var(--iw-ink)]">
                            {place.name}
                          </h3>

                          <p className="flex items-center gap-1.5 truncate text-xs text-[var(--iw-ink-secondary)]">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--iw-ink-muted)]" strokeWidth={1.75} aria-hidden="true" />
                            <span className="truncate">
                              {live?.address || place.shortArea}
                            </span>
                          </p>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--iw-ink-secondary)]">
                            <span className="tabular-nums inline-flex items-center gap-1 font-medium text-[var(--iw-warn-ink)]">
                              <Star className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} aria-hidden="true" />
                              <span>{displayRating}</span>
                            </span>
                            <span className="text-[var(--iw-ink-muted)]">·</span>
                            <span className="truncate text-[11px] text-[var(--iw-ink-muted)]">
                              {place.highlight}
                            </span>
                          </div>
                        </div>

                        <TrivagoRatingBadge
                          score={matrixScore}
                          hasCriticalBlocker={
                            evaluation.breakdown.criticalBlockers.length > 0
                          }
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-[#D5CEC0]/80 pt-2.5">
                        <span className="text-[11px] font-medium text-[var(--iw-ink-muted)]">
                          {estimatedCost !== null
                            ? `Est. ~S$${Math.round(estimatedCost)}/pax`
                            : place.shortArea}
                        </span>
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => handleVetCard(place)}
                          className="app-press shrink-0 rounded-full border border-[#8E8677] bg-[#FAF8F4]/70 px-4 py-2 text-xs font-medium text-[var(--iw-brand)] hover:bg-[#FFFEFB] disabled:opacity-50"
                        >
                          Vet →
                        </button>
                      </div>
                    </div>
                  </article>
                );
              },
            )}
          </div>
        </section>
      ) : (
        <SingaporeMapView
          pins={mapPins}
          onVetPlace={(pin) => {
            const matched = RECOMMENDED_SG_PLACES.find((p) => p.id === pin.id);
            if (matched) handleVetCard(matched);
          }}
          onComparePlace={(pin) => {
            const matched = RECOMMENDED_SG_PLACES.find((p) => p.id === pin.id);
            if (matched) handleCompareCard(matched);
          }}
        />
      )}

      {/* 5. Floating Deep-Teal [ List | Map ] Toggle Pill (matching Image #1 & #2) */}
      <div className="sticky bottom-20 z-20 mx-auto w-fit md:bottom-6">
        <div
          role="group"
          aria-label="View mode"
          className="inline-flex items-center gap-1 rounded-full bg-[var(--iw-brand)] p-1 text-[var(--iw-brand-ink)] shadow-lg"
        >
          <button
            type="button"
            onClick={() => setViewMode("list")}
            aria-pressed={viewMode === "list"}
            className={`app-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-medium ${
              viewMode === "list"
                ? "bg-[#FAF8F4] text-[var(--iw-brand)]"
                : "text-[var(--iw-brand-ink)]"
            }`}
          >
            <ListIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>List</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode("map")}
            aria-pressed={viewMode === "map"}
            className={`app-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-medium ${
              viewMode === "map"
                ? "bg-[#FAF8F4] text-[var(--iw-brand)]"
                : "text-[var(--iw-brand-ink)]"
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Map</span>
          </button>
        </div>
      </div>

      {/* 6. Interactive 3-Step Plan Builder inside BottomSheet */}
      <BottomSheet
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title="Plan an outing"
        subtitle="Pick a place, time, and how you'll get there"
        maxHeight="tall"
        footer={
          <div className="space-y-2.5">
            <p className="truncate text-xs text-[var(--iw-ink-muted)]">
              {wizardSummaryLine}
            </p>
            <div className="flex items-center gap-2">
              {wizardStep > 1 && (
                <button
                  type="button"
                  onClick={() => setWizardStep((s) => (s === 3 ? 2 : 1))}
                  className="app-press min-h-[48px] rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface)] px-5 text-sm font-medium text-[var(--iw-ink)]"
                >
                  Back
                </button>
              )}

              {wizardStep < 3 ? (
                <button
                  type="button"
                  onClick={() => setWizardStep((s) => (s === 1 ? 2 : 3))}
                  className="app-press flex min-h-[48px] flex-1 items-center justify-center rounded-2xl bg-[var(--iw-brand)] px-5 text-sm font-medium text-[var(--iw-brand-ink)] hover:bg-[var(--iw-brand-hover)]"
                >
                  Next
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    isRunning ||
                    (mode === "vet"
                      ? !venueQuery.trim() && !activity.trim()
                      : !activity.trim() || !area.trim())
                  }
                  onClick={handleWizardSubmit}
                  className="app-press flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--iw-brand)] px-5 text-sm font-medium text-[var(--iw-brand-ink)] hover:bg-[var(--iw-brand-hover)] disabled:opacity-50"
                >
                  {mode === "vet" ? "Check place" : "Find & rank"}
                </button>
              )}
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {/* 3-Step Progress Bar */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { step: 1 as const, label: "1. What" },
              { step: 2 as const, label: "2. When" },
              { step: 3 as const, label: "3. Details" },
            ].map((item) => {
              const active = wizardStep >= item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => setWizardStep(item.step)}
                  className="text-left"
                >
                  <div
                    className={`h-1 w-full rounded-full ${
                      active ? "bg-[var(--iw-ink)]" : "bg-[var(--iw-border)]"
                    }`}
                  />
                  <span
                    className={`mt-1.5 block text-xs ${
                      wizardStep === item.step
                        ? "font-semibold text-[var(--iw-ink)]"
                        : "text-[var(--iw-ink-muted)]"
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          {wizardStep === 1 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface-alt)]/70 p-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--iw-surface)] text-[var(--iw-brand)]">
                    <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-medium text-[var(--iw-ink)]">
                      Local privacy guard
                    </p>
                    <p className="flex items-center gap-1 text-[11px] text-[var(--iw-local)]">
                      <Lock className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        Notes stay on this device. Nothing private leaves.
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {onModeChange && (
                <div className="grid grid-cols-2 gap-1 rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface-alt)] p-1">
                  <button
                    type="button"
                    onClick={() => onModeChange("vet")}
                    className={`app-press min-h-[44px] rounded-xl text-xs font-medium ${
                      mode === "vet"
                        ? "bg-[var(--iw-surface)] text-[var(--iw-brand)] shadow-xs"
                        : "text-[var(--iw-ink-secondary)]"
                    }`}
                  >
                    Check a place
                  </button>
                  <button
                    type="button"
                    onClick={() => onModeChange("find")}
                    className={`app-press min-h-[44px] rounded-xl text-xs font-medium ${
                      mode === "find"
                        ? "bg-[var(--iw-surface)] text-[var(--iw-brand)] shadow-xs"
                        : "text-[var(--iw-ink-secondary)]"
                    }`}
                  >
                    Compare options
                  </button>
                </div>
              )}

              <div>
                <h3 className="mb-2.5 text-lg font-semibold text-[var(--iw-ink)]">
                  What are you up for?
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {WIZARD_ACTIVITY_TILES.map((tile) => {
                    const TileIcon = tile.Icon;
                    const active = selectedTileId === tile.id;
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => {
                          setSelectedTileId(tile.id);
                          onActivityChange(tile.activityQuery);
                          setSelectedCategory(tile.category);
                        }}
                        className={`app-press flex min-h-[56px] items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left text-sm font-medium ${
                          active
                            ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                            : "border-[#E6E0D5] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                        }`}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--iw-surface-alt)] text-[var(--iw-ink-secondary)]">
                          <TileIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        <span className="truncate">{tile.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {mode === "vet" ? (
                <div>
                  <label
                    htmlFor="wizard-vet-venue"
                    className="mb-1.5 block text-xs font-medium text-[var(--iw-ink-secondary)]"
                  >
                    Place name or Google Maps link
                  </label>
                  <input
                    id="wizard-vet-venue"
                    type="text"
                    value={venueQuery}
                    onChange={(e) => onVenueQueryChange(e.target.value)}
                    placeholder="Jewel Changi Airport, Tiong Bahru Market..."
                    className="min-h-[48px] w-full rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface-alt)]/70 px-4 text-[16px] text-[var(--iw-ink)] placeholder:text-[var(--iw-ink-muted)]"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="wizard-find-area"
                      className="mb-1.5 block text-xs font-medium text-[var(--iw-ink-secondary)]"
                    >
                      Singapore area or MRT
                    </label>
                    <input
                      id="wizard-find-area"
                      type="text"
                      value={area}
                      onChange={(e) => onAreaChange(e.target.value)}
                      placeholder="Tiong Bahru, Bugis, Changi"
                      className="min-h-[48px] w-full rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface-alt)]/70 px-4 text-[16px] text-[var(--iw-ink)]"
                    />
                  </div>
                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-[var(--iw-ink-secondary)]">
                      Search radius
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {RADIUS_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onRadiusMetersChange(opt.value)}
                          className={`app-press min-h-[48px] rounded-2xl border text-xs font-medium tabular-nums ${
                            radiusMeters === opt.value
                              ? "border-[var(--iw-brand)] bg-[var(--iw-brand)] text-[var(--iw-brand-ink)]"
                              : "border-[#E6E0D5] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {wizardStep === 2 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-semibold text-[var(--iw-ink)]">
                  When are you going?
                </h3>
                <p className="mt-0.5 text-xs text-[var(--iw-ink-muted)]">
                  Pick a day and time slot in Singapore time.
                </p>
              </div>

              <div className="grid grid-cols-7 gap-1.5 rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface)] p-3">
                {calendarDays.map((day) => {
                  const isSelected = plannedSgtParts.isoDate === day.isoDate;
                  return (
                    <button
                      key={day.isoDate}
                      type="button"
                      onClick={() => handleSelectDay(day.isoDate)}
                      className={`app-press flex min-h-[48px] flex-col items-center justify-center rounded-xl text-xs ${
                        isSelected
                          ? "bg-[var(--iw-ink)] font-semibold text-[var(--iw-ink-inverse)]"
                          : "text-[var(--iw-ink)] hover:bg-[var(--iw-surface-alt)]"
                      }`}
                    >
                      <span className="text-[10px] opacity-75">
                        {day.weekdayShort.slice(0, 2)}
                      </span>
                      <span className="tabular-nums">{day.dayNum}</span>
                    </button>
                  );
                })}
              </div>

              <p className="text-sm font-semibold text-[var(--iw-ink)]">
                {plannedSgtParts.fullLabel}
              </p>

              <div className="space-y-2">
                {TIME_SLOTS.map((slot) => {
                  const selected = activeTimeSlot.id === slot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => handleSelectTimeSlot(slot.hour)}
                      className={`app-press-surface flex min-h-[48px] w-full items-center gap-3 rounded-2xl border px-4 py-2.5 text-left text-sm ${
                        selected
                          ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                          : "border-[#E6E0D5] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded border ${
                          selected
                            ? "border-[var(--iw-brand)] bg-[var(--iw-brand)] text-white"
                            : "border-[var(--iw-border-strong)]"
                        }`}
                      >
                        {selected && "✓"}
                      </span>
                      <span className="font-medium">{slot.label}</span>
                      <span className="text-xs text-[var(--iw-ink-muted)]">
                        {slot.window}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div>
                <span className="mb-2 block text-xs font-medium text-[var(--iw-ink-secondary)]">
                  How you&apos;re getting there
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {TRANSPORT_OPTIONS.map((opt) => {
                    const Icon = opt.Icon;
                    const active = journey.transportMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onJourneyChange({
                            ...journey,
                            transportMode: opt.value,
                          })
                        }
                        className={`app-press flex min-h-[48px] items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-medium ${
                          active
                            ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                            : "border-[#E6E0D5] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {wizardStep === 3 && (
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-[var(--iw-ink)]">
                Comfort &amp; media details
              </h3>

              <div>
                <span className="mb-2 block text-xs font-medium text-[var(--iw-ink-secondary)]">
                  Stay length
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {STAY_DURATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onJourneyChange({ ...journey, stayDuration: opt.value })
                      }
                      className={`app-press min-h-[48px] rounded-2xl border text-xs font-medium ${
                        journey.stayDuration === opt.value
                          ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                          : "border-[#E6E0D5] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-2 block text-xs font-medium text-[var(--iw-ink-secondary)]">
                  Budget cap per person
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {BUDGET_PRESETS.map((b) => (
                    <button
                      key={b.label}
                      type="button"
                      onClick={() =>
                        onJourneyChange({
                          ...journey,
                          budgetPerPersonSgd: b.value,
                        })
                      }
                      className={`app-press min-h-[48px] rounded-2xl border text-xs font-medium tabular-nums ${
                        journey.budgetPerPersonSgd === b.value
                          ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                          : "border-[#E6E0D5] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onJourneyChange({
                    ...journey,
                    expectRainOrHeat: !journey.expectRainOrHeat,
                  })
                }
                className={`app-press flex min-h-[48px] w-full items-center justify-between rounded-2xl border px-4 py-2 text-sm font-medium ${
                  journey.expectRainOrHeat
                    ? "border-[var(--iw-brand)] bg-[var(--iw-brand-soft)] text-[var(--iw-brand)]"
                    : "border-[#E6E0D5] bg-[var(--iw-surface)] text-[var(--iw-ink)]"
                }`}
              >
                <span className="flex items-center gap-2">
                  <CloudRain className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Prefer sheltered paths (rain / heat)</span>
                </span>
                <span className="rounded-full bg-[var(--iw-surface)] px-2.5 py-0.5 text-xs">
                  {journey.expectRainOrHeat ? "On" : "Off"}
                </span>
              </button>

              {mode === "vet" && (
                <div className="space-y-3 border-t border-[#E6E0D5] pt-3">
                  <div>
                    <label
                      htmlFor="wizard-youtube-url"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--iw-ink-secondary)]"
                    >
                      <Youtube className="h-4 w-4 text-[var(--iw-danger)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Optional YouTube walkthrough URL</span>
                    </label>
                    <input
                      id="wizard-youtube-url"
                      type="url"
                      value={youtubeUrl}
                      onChange={(e) => onYoutubeUrlChange(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="min-h-[48px] w-full rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface-alt)]/70 px-4 text-[16px] text-[var(--iw-ink)]"
                    />
                  </div>

                  <div>
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/*"
                      onChange={handleVideoUpload}
                      className="sr-only"
                      id="wizard-video-upload"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="wizard-video-upload"
                        className="app-press inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-2xl border border-[#E6E0D5] bg-[var(--iw-surface)] px-4 py-2 text-xs font-medium text-[var(--iw-ink)]"
                      >
                        {extractingVideo ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin text-[var(--iw-brand)]" strokeWidth={1.75} aria-hidden="true" />
                            <span>Sampling video frames…</span>
                          </>
                        ) : (
                          <>
                            <Upload className="h-4 w-4 text-[var(--iw-brand)]" strokeWidth={1.75} aria-hidden="true" />
                            <span>
                              {uploadedFrames.length > 0
                                ? `Replace video (${uploadedFrames.length} frames)`
                                : "Upload short video clip"}
                            </span>
                          </>
                        )}
                      </label>

                      {uploadedFrames.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onUploadedFramesChange([]);
                            setUploadedFileName(null);
                            if (videoInputRef.current) {
                              videoInputRef.current.value = "";
                            }
                          }}
                          className="app-press min-h-[48px] rounded-2xl border border-[var(--iw-danger-border)] bg-[var(--iw-danger-soft)] px-3 text-xs font-medium text-[var(--iw-danger-ink)]"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    {videoError && (
                      <p className="mt-1.5 text-xs text-[var(--iw-danger-ink)]">
                        {videoError}
                      </p>
                    )}

                    {uploadedFrames.length > 0 && (
                      <div className="mt-2 flex items-center gap-2 overflow-x-auto pb-1">
                        {uploadedFrames.map((f) => (
                          <div
                            key={f.timestamp}
                            className="shrink-0 overflow-hidden rounded-xl border border-[#E6E0D5] bg-[var(--iw-surface)]"
                          >
                            <img
                              src={f.dataUrl}
                              alt={`Frame ${f.timestamp}`}
                              className="h-12 w-20 object-cover"
                            />
                            <span className="block px-1.5 py-0.5 font-mono text-[10px]">
                              {f.timestamp}
                            </span>
                          </div>
                        ))}
                        {uploadedFileName && (
                          <span className="text-[11px] text-[var(--iw-ink-muted)]">
                            {uploadedFileName}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
