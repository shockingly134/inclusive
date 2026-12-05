import type { AspectKey, RequirementItem } from "./types";

export interface AspectMeta {
  label: string;
  category: string;
  positiveHint: string;
  negativeHint: string;
  questionTemplate: string;
}

export interface DisabilityPreset {
  id: string;
  label: string;
  description: string;
  requirements: RequirementItem[];
}

export interface SingaporeDemoVenue {
  id: string;
  name: string;
  query: string;
  area: string;
  tagline: string;
}

export const ASPECT_META: Record<AspectKey, AspectMeta> = {
  entrance_steps: {
    label: "Step-Free Entrance",
    category: "Mobility & Entry",
    positiveHint: "Level or step-free entry confirmed",
    negativeHint: "Steps or raised kerb reported at entry",
    questionTemplate:
      "Is the main entrance step-free with no raised lip?",
  },
  ramp: {
    label: "Entry Ramp",
    category: "Mobility & Entry",
    positiveHint: "Gentle ramp available at entry",
    negativeHint: "No ramp or steep slope reported",
    questionTemplate:
      "Is a permanent or portable ramp available at the entrance?",
  },
  alt_entrance: {
    label: "Alternate Step-Free Entry",
    category: "Mobility & Entry",
    positiveHint: "Step-free side or rear entry available",
    negativeHint: "Alternate step-free entry unavailable or locked",
    questionTemplate:
      "Is there a step-free side entrance guests can use?",
  },
  building_lift: {
    label: "Building Lift",
    category: "Mobility & Entry",
    positiveHint: "Working lift connects carpark, lobby, and dining levels",
    negativeHint: "Stairs-only floor or lift out of service reported",
    questionTemplate:
      "Does a lift go straight from arrival to the main area?",
  },
  station_lift: {
    label: "MRT / Transit Lift",
    category: "Whole Journey",
    positiveHint: "Working lift from MRT platform to street exit",
    negativeHint: "Escalator-only exit or lift detour reported near station",
    questionTemplate:
      "Which exit from the nearest MRT station has a working lift to street level?",
  },
  toilet_accessible: {
    label: "Step-Free Restroom & Grab Bars",
    category: "Restrooms & Care",
    positiveHint: "Step-free restroom with grab bars and turning room on site",
    negativeHint: "No step-free restroom or restroom only reachable via stairs",
    questionTemplate:
      "Is there a step-free restroom with grab bars on the same floor?",
  },
  toilet_any: {
    label: "On-Site Restroom",
    category: "Restrooms & Care",
    positiveHint: "Restroom available on site or close by",
    negativeHint: "No restroom on site or long walk required",
    questionTemplate:
      "Are restrooms located inside the venue or on the same level?",
  },
  baby_changing: {
    label: "Baby Changing Station",
    category: "Restrooms & Care",
    positiveHint: "Dedicated changing table available",
    negativeHint: "No baby changing table reported",
    questionTemplate:
      "Is there a baby changing table inside the venue or nearby mall restroom?",
  },
  nursing_room: {
    label: "Nursing / Feeding Room",
    category: "Restrooms & Care",
    positiveHint: "Private nursing room available nearby",
    negativeHint: "No private nursing room reported",
    questionTemplate:
      "Is there a private nursing or feeding room on the same level?",
  },
  seating: {
    label: "Supportive Seating",
    category: "Seating & Space",
    positiveHint: "Plenty of seated tables with back support",
    negativeHint: "High stools, standing areas, or limited seating",
    questionTemplate:
      "Can we book a regular table with sturdy chairs and back support?",
  },
  aisle_space: {
    label: "Wide Aisles & Turning Space",
    category: "Seating & Space",
    positiveHint: "Wide walkways with room for wheelchairs or mobility aids",
    negativeHint: "Tight tables or narrow corridors reported",
    questionTemplate:
      "Are aisles wide enough for a wheelchair or power chair to reach tables easily?",
  },
  queue: {
    label: "Seated or Low-Wait Queue",
    category: "Seating & Space",
    positiveHint: "Reservations, virtual queue, or short wait reported",
    negativeHint: "Long standing queues reported during peak hours",
    questionTemplate:
      "Do you accept advance reservations or offer seated waiting during busy hours?",
  },
  noise: {
    label: "Calm Sound & Clear Speech",
    category: "Sensory & Acoustics",
    positiveHint: "Calm sound level where conversation is clear",
    negativeHint: "Loud music, echo, or heavy clatter reported",
    questionTemplate:
      "How loud is the music and background noise around our visit time?",
  },
  crowding: {
    label: "Space & Low Crowds",
    category: "Sensory & Acoustics",
    positiveHint: "Spacious layout with breathing room",
    negativeHint: "Tightly packed during busy hours",
    questionTemplate:
      "Which hours are usually least crowded for a calmer visit?",
  },
  quiet_corner: {
    label: "Quiet Corner Table",
    category: "Sensory & Acoustics",
    positiveHint: "Quieter corner, booth, or calm side area available",
    negativeHint: "Busy open layout with no quiet corner",
    questionTemplate:
      "Could we request a quieter corner table away from speakers and the kitchen?",
  },
  lighting_level: {
    label: "Clear, Even Lighting",
    category: "Sensory & Acoustics",
    positiveHint: "Bright, even lighting for menus and walkways",
    negativeHint: "Very dim lighting or harsh glare reported",
    questionTemplate:
      "Is the seating area evenly lit enough to read menus and spot floor changes?",
  },
  lighting_flashing: {
    label: "Steady Lighting (No Strobe)",
    category: "Sensory & Acoustics",
    positiveHint: "Steady ambient lighting without strobe or flicker",
    negativeHint: "Flashing screens, strobes, or flickering lights reported",
    questionTemplate:
      "Are there any flashing lights, strobes, or bright animated LED walls near seating?",
  },
  indoor: {
    label: "Indoor Space",
    category: "Weather & Comfort",
    positiveHint: "Fully indoor area protected from outdoor weather",
    negativeHint: "Open-air layout exposed to rain or sun",
    questionTemplate:
      "Is indoor seating available if it rains?",
  },
  aircon: {
    label: "Air-Conditioned Seating",
    category: "Weather & Comfort",
    positiveHint: "Air-conditioned indoor space",
    negativeHint: "Fan-cooled or non-air-conditioned space reported",
    questionTemplate:
      "Is the seating area air-conditioned in the afternoon?",
  },
  walk_shelter: {
    label: "Sheltered Walkway",
    category: "Whole Journey",
    positiveHint: "Covered walkway from MRT or drop-off to entrance",
    negativeHint: "Uncovered stretch exposed to rain or midday sun",
    questionTemplate:
      "Is there a sheltered walkway from the drop-off bay or nearest MRT exit to your door?",
  },
  parking_dropoff: {
    label: "Step-Free Drop-Off & Parking",
    category: "Whole Journey",
    positiveHint: "Level kerbside drop-off bay or wide parking lots nearby",
    negativeHint: "No nearby drop-off bay or steep kerb reported",
    questionTemplate:
      "Where is the closest level kerbside drop-off bay or wide parking lot to your entrance?",
  },
  food_halal: {
    label: "Halal Food Options",
    category: "Dining Options",
    positiveHint: "Halal-certified or Muslim-owned options confirmed",
    negativeHint: "No halal options reported",
    questionTemplate:
      "Are halal-certified dishes available at this venue?",
  },
  food_vegetarian: {
    label: "Vegetarian Food Options",
    category: "Dining Options",
    positiveHint: "Dedicated vegetarian dishes available",
    negativeHint: "Limited vegetarian choices reported",
    questionTemplate:
      "Are full vegetarian main dishes available on the menu?",
  },
};

export const DISABILITY_PRESETS: DisabilityPreset[] = [
  {
    id: "wheelchair_power",
    label: "Wheelchair / Power-Chair User",
    description:
      "Step-free entry, working lifts, wide aisles, and a step-free restroom with grab bars.",
    requirements: [
      {
        aspect: "entrance_steps",
        tier: "critical_must",
        reason: "Requires level entry without steps",
      },
      {
        aspect: "ramp",
        tier: "must",
        reason: "Needs gentle ramp where floor levels change",
      },
      {
        aspect: "building_lift",
        tier: "critical_must",
        reason: "Needs working passenger lift across floors",
      },
      {
        aspect: "station_lift",
        tier: "must",
        reason: "Needs working station lift on transit routes",
      },
      {
        aspect: "toilet_accessible",
        tier: "critical_must",
        reason: "Needs step-free restroom with grab bars and turning room",
      },
      {
        aspect: "aisle_space",
        tier: "critical_must",
        reason: "Needs wide clearance between tables and walkways",
      },
      {
        aspect: "parking_dropoff",
        tier: "prefer",
        reason: "Prefers level kerbside drop-off or wide parking bay",
      },
    ],
  },
  {
    id: "older_adult_fatigue",
    label: "Older Adult / Chronic Fatigue & Mobility",
    description:
      "Sturdy seating, short waits, sheltered paths, and nearby step-free restrooms.",
    requirements: [
      {
        aspect: "entrance_steps",
        tier: "must",
        reason: "Avoids stairs at the door",
      },
      {
        aspect: "seating",
        tier: "critical_must",
        reason: "Needs sturdy seating with back support",
      },
      {
        aspect: "queue",
        tier: "must",
        reason: "Avoids long standing waits",
      },
      {
        aspect: "toilet_accessible",
        tier: "must",
        reason: "Needs nearby step-free restroom with grab bars",
      },
      {
        aspect: "walk_shelter",
        tier: "must",
        reason: "Needs sheltered path against heat and rain",
      },
      {
        aspect: "aircon",
        tier: "prefer",
        reason: "Prefers cool indoor seating to conserve energy",
      },
    ],
  },
  {
    id: "sensory_neurodivergent",
    label: "Sensory / Neurodivergent Support",
    description:
      "Calm noise levels, steady lighting, breathing room, and a quiet corner.",
    requirements: [
      {
        aspect: "noise",
        tier: "critical_must",
        reason: "Avoids loud music, clatter, or echo",
      },
      {
        aspect: "lighting_flashing",
        tier: "critical_must",
        reason: "Steady lights without flicker or strobe",
      },
      {
        aspect: "quiet_corner",
        tier: "must",
        reason: "Calmer corner away from busy walkways",
      },
      {
        aspect: "crowding",
        tier: "must",
        reason: "Avoids tightly packed spaces",
      },
      {
        aspect: "lighting_level",
        tier: "prefer",
        reason: "Prefers balanced lighting without harsh glare",
      },
      {
        aspect: "queue",
        tier: "prefer",
        reason: "Prefers predictable wait times or advance booking",
      },
    ],
  },
  {
    id: "hearing_low_vision",
    label: "Hearing-Aid & Low-Vision Support",
    description:
      "Clear speech acoustics, bright even lighting, and clear walkways.",
    requirements: [
      {
        aspect: "noise",
        tier: "critical_must",
        reason: "Needs clear speech acoustics without loud background noise",
      },
      {
        aspect: "lighting_level",
        tier: "critical_must",
        reason: "Needs bright, even lighting to spot edges and read menus",
      },
      {
        aspect: "lighting_flashing",
        tier: "critical_must",
        reason: "Avoids flashing lights and visual glare",
      },
      {
        aspect: "entrance_steps",
        tier: "must",
        reason: "Avoids unmarked steps or abrupt kerb drops",
      },
      {
        aspect: "seating",
        tier: "prefer",
        reason: "Prefers face-to-face seating for clear lip-reading and conversation",
      },
      {
        aspect: "aisle_space",
        tier: "prefer",
        reason: "Prefers clear, uncluttered walkways",
      },
    ],
  },
];

export const SINGAPORE_DEMO_VENUES: SingaporeDemoVenue[] = [
  {
    id: "jewel-changi-airport",
    name: "Jewel Changi Airport",
    query: "Jewel Changi Airport, 78 Airport Blvd, Singapore",
    area: "Changi / East",
    tagline: "Air-conditioned mall with lifts, sheltered MRT links, and family dining",
  },
  {
    id: "tiong-bahru-market",
    name: "Tiong Bahru Market",
    query: "Tiong Bahru Market, 30 Seng Poh Rd, Singapore",
    area: "Tiong Bahru / Central",
    tagline: "Popular hawker centre with a lift to level 2 and lively lunch crowds",
  },
  {
    id: "national-gallery-singapore",
    name: "National Gallery Singapore",
    query: "National Gallery Singapore, 1 St Andrew's Rd, Singapore",
    area: "Civic District / City Hall",
    tagline: "Cool indoor galleries with wide ramps and quiet spots to rest",
  },
  {
    id: "lau-pa-sat",
    name: "Lau Pa Sat",
    query: "Lau Pa Sat, 18 Raffles Quay, Singapore",
    area: "Raffles Place / CBD",
    tagline: "Open-air hawker hall with level entry and busy evening crowds",
  },
];
