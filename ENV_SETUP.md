# InclusiWE — Environment & Credentials Setup Guide

InclusiWE deploys directly to **Google Cloud Run** using **only 3 required keys** (`GOOGLE_MAPS_API_KEY`, `GEMINI_API_KEY`, `GCP_PROJECT_ID`). PostgreSQL is optional — when `DATABASE_URL` is unset, the app automatically runs with an in-memory cache/review store.

> **Security rule:** Never commit `.env` or `.env.local` to git (both are in `.gitignore`). Both `GOOGLE_MAPS_API_KEY` and `GEMINI_API_KEY` stay strictly on the server inside `src/app/api/**`.

---

## Required Keys (3 Variables)

Copy `.env.example` to `.env` (or `.env.local`) and fill in:

### 1. `GOOGLE_MAPS_API_KEY` (Places API New + Routes API)
Used server-side for Singapore venue search, place details/photos, nearest MRT lookup, and walking routes.
1. Open [Google Cloud Console](https://console.cloud.google.com/) and select your project.
2. Enable both APIs under **APIs & Services → Library**:
   - **Places API (New)** (`places.googleapis.com`)
   - **Routes API** (`routes.googleapis.com`)
3. Go to **APIs & Services → Credentials → Create Credentials → API key**.
4. Restrict the key to **Places API (New)** and **Routes API**, then paste it into `GOOGLE_MAPS_API_KEY`.

### 2. `GEMINI_API_KEY` (Gemini API)
Used server-side for grounded evidence extraction, photo bounding-box analysis, video key-frame analysis, voice audio transcription, and conversational plan refinement.
1. Open [Google AI Studio](https://aistudio.google.com/apikey) (or **APIs & Services → Credentials** in GCP with **Generative Language API** enabled).
2. Click **Create API key** and paste it into `GEMINI_API_KEY`.
3. Optional: override the default model via `GEMINI_CLOUD_MODEL=gemini-3.5-flash-lite`.

### 3. `GCP_PROJECT_ID` (Google Cloud Project ID)
Used by `scripts/deploy-cloud-run.sh` to deploy InclusiWE to Google Cloud Run in `asia-southeast1` (Singapore).
1. Copy your **Project ID** (not Project Name/Number) from the top bar of [Google Cloud Console](https://console.cloud.google.com/).
2. Paste it into `GCP_PROJECT_ID`.

---

## Optional: Chrome On-Device Gemini Nano (Local Private Parsing)

Companion names, ages, and raw notes stay strictly in browser IndexedDB (`ONLY_ON_DEVICE`). On supported Chrome Desktop builds (v138+):
1. `chrome://flags/#optimization-guide-on-device-model` → **Enabled BypassPerfRequirement**
2. `chrome://flags/#prompt-api-for-gemini-nano` → **Enabled**
3. Restart Chrome and update **Optimization Guide On Device Model** in `chrome://components`.
4. Non-Nano browsers fail closed safely: private notes never leave the device, and presets/chips work locally.

---

## Optional (Persistence Upgrade): PostgreSQL / Cloud SQL Postgres

Not required to run or deploy. Add this only if you want community reviews and cached venue evidence to persist across Cloud Run restarts.

1. **Local Postgres:** Set `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/inclusiwe` and run `npm run migrate`.
2. **Cloud SQL Postgres:** Create a PostgreSQL instance in `asia-southeast1`, attach it to your Cloud Run service, and set either `DATABASE_URL` or `INSTANCE_CONNECTION_NAME` + `DB_USER` + `DB_PASS` + `DB_NAME`, then run `npm run migrate`.
