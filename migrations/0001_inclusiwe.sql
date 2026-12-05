-- InclusiWE Initial Schema Migration (0001_inclusiwe.sql)
-- Public venue & anonymous community/evaluation tables ONLY.
-- Strict Privacy Invariant: ZERO personal companion data (no names, ages, notes, emails, or user IDs).
-- All timestamps stored in UTC (TIMESTAMPTZ); displayed in Asia/Singapore at the UI layer.

CREATE TABLE IF NOT EXISTS venue_snapshots (
  place_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  price_level TEXT,
  rating DOUBLE PRECISION,
  user_rating_count INTEGER,
  primary_type TEXT,
  website_uri TEXT,
  google_maps_uri TEXT,
  accessibility_options_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  reviews_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  photos_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  nearest_station_json JSONB,
  walking_route_json JSONB,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_venue_snapshots_fetched_at
  ON venue_snapshots (fetched_at DESC);

CREATE TABLE IF NOT EXISTS community_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id TEXT NOT NULL,
  place_name TEXT NOT NULL,
  inclusion_fit_rating SMALLINT NOT NULL CHECK (inclusion_fit_rating BETWEEN 1 AND 5),
  review_text TEXT NOT NULL DEFAULT '',
  voice_transcript TEXT,
  aspect_checks_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  media_thumbnails_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  observed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_reviews_place_created
  ON community_reviews (place_id, created_at DESC);

CREATE TABLE IF NOT EXISTS venue_evidence_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id TEXT NOT NULL,
  review_id UUID REFERENCES community_reviews (id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (
    source_type IN (
      'places_structured',
      'community_verified_media',
      'video_audiovisual',
      'photo_bbox',
      'verbatim_quote',
      'community_text'
    )
  ),
  aspect_key TEXT NOT NULL CHECK (
    aspect_key IN (
      'entrance_steps',
      'ramp',
      'alt_entrance',
      'building_lift',
      'station_lift',
      'toilet_accessible',
      'toilet_any',
      'baby_changing',
      'nursing_room',
      'seating',
      'aisle_space',
      'queue',
      'noise',
      'crowding',
      'quiet_corner',
      'lighting_level',
      'lighting_flashing',
      'indoor',
      'aircon',
      'walk_shelter',
      'parking_dropoff',
      'food_halal',
      'food_vegetarian'
    )
  ),
  polarity SMALLINT NOT NULL CHECK (polarity IN (-1, 0, 1)),
  quote_or_note TEXT NOT NULL,
  source_ref TEXT,
  photo_thumbnail_data TEXT,
  bbox_json JSONB,
  video_timestamp TEXT,
  video_modality TEXT CHECK (
    video_modality IS NULL OR video_modality IN ('visual', 'audio', 'audiovisual')
  ),
  applies_when TEXT NOT NULL DEFAULT 'always',
  observed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_venue_evidence_cache_place_aspect
  ON venue_evidence_cache (place_id, aspect_key);

CREATE INDEX IF NOT EXISTS idx_venue_evidence_cache_place_created
  ON venue_evidence_cache (place_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_venue_evidence_cache_review_id
  ON venue_evidence_cache (review_id)
  WHERE review_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS venue_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id TEXT NOT NULL,
  place_name TEXT NOT NULL DEFAULT '',
  requirement_hash TEXT NOT NULL,
  journey_json JSONB NOT NULL,
  verdict_code TEXT NOT NULL CHECK (
    verdict_code IN (
      'evidence_matches',
      'workable_with_tweaks',
      'evidence_flags_blockers',
      'insufficient_evidence'
    )
  ),
  total_score DOUBLE PRECISION NOT NULL CHECK (total_score >= 0 AND total_score <= 100),
  breakdown_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_venue_evaluations_place_created
  ON venue_evaluations (place_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_venue_evaluations_req_hash
  ON venue_evaluations (requirement_hash, created_at DESC);
