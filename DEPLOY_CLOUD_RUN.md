# Deploying InclusiWE to Google Cloud Run (3-Minute Guide)

Deploys InclusiWE directly from source to **Google Cloud Run** (`asia-southeast1` — Singapore) using only `GOOGLE_MAPS_API_KEY`, `GEMINI_API_KEY`, and `GCP_PROJECT_ID` (automatic in-memory store when `DATABASE_URL` is omitted).

---

## Prerequisites (30 seconds)

```bash
# 1. Authenticate gcloud and set your project
gcloud auth login
gcloud config set project YOUR_GCP_PROJECT_ID

# 2. Enable Cloud Run, Cloud Build, and Artifact Registry APIs
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
```

Make sure `.env` (or `.env.local`) contains `GCP_PROJECT_ID`, `GOOGLE_MAPS_API_KEY`, and `GEMINI_API_KEY` (see `ENV_SETUP.md`).

---

## Option A: Fast 1-Command Deploy (Recommended for Hackathon / < 3 mins)

Run the helper script (reads `.env` / `.env.local` without printing any secret values):

```bash
./scripts/deploy-cloud-run.sh
```

Or run `gcloud` directly with env vars from your shell:

```bash
gcloud run deploy inclusiwe \
  --source . \
  --project "$GCP_PROJECT_ID" \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --min-instances 0 \
  --memory 1Gi \
  --port 8080 \
  --set-env-vars "GOOGLE_MAPS_API_KEY=$GOOGLE_MAPS_API_KEY,GEMINI_API_KEY=$GEMINI_API_KEY,GEMINI_CLOUD_MODEL=${GEMINI_CLOUD_MODEL:-gemini-3.5-flash-lite}"
```

---

## Option B: Secret Manager Deploy (Recommended for Production)

Stores `GOOGLE_MAPS_API_KEY` and `GEMINI_API_KEY` in Google Cloud Secret Manager and mounts them via `--set-secrets`:

```bash
# Enable Secret Manager once
gcloud services enable secretmanager.googleapis.com

# Deploy using Secret Manager mode (auto-creates/updates secrets from .env)
./scripts/deploy-cloud-run.sh --secrets
```

Or run manually after creating secrets `GOOGLE_MAPS_API_KEY` and `GEMINI_API_KEY`:

```bash
gcloud run deploy inclusiwe \
  --source . \
  --project "$GCP_PROJECT_ID" \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --min-instances 0 \
  --memory 1Gi \
  --port 8080 \
  --set-env-vars "GEMINI_CLOUD_MODEL=${GEMINI_CLOUD_MODEL:-gemini-3.5-flash-lite}" \
  --set-secrets "GOOGLE_MAPS_API_KEY=GOOGLE_MAPS_API_KEY:latest,GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

---

## Post-Deploy Verification

Replace `<SERVICE_URL>` with the URL printed by Cloud Run (e.g. `https://inclusiwe-xxxx-as.a.run.app`):

```bash
# 1. Health check (confirm status: "ok", mapsConfigured: true, geminiConfigured/ai ready)
curl -fsS "<SERVICE_URL>/api/health"

# 2. Landing page HTTP 200 smoke check
curl -fsSI "<SERVICE_URL>/" | head -n 5

# 3. Live Singapore Places search smoke check
curl -fsS -X POST "<SERVICE_URL>/api/places/search" \
  -H "Content-Type: application/json" \
  -d '{"query":"National Gallery Singapore"}' | head -c 400 && echo ""

# 4. Community reviews endpoint smoke check
curl -fsS "<SERVICE_URL>/api/reviews?placeId=smoke-test"
```

---

## Optional: Adding Cloud SQL Postgres Later

When ready to upgrade from the built-in in-memory fallback to persistent Postgres:
1. Run `npm run migrate` against your Cloud SQL instance.
2. Add `--add-cloudsql-instances="$INSTANCE_CONNECTION_NAME"` and `DATABASE_URL` (or `INSTANCE_CONNECTION_NAME,DB_USER,DB_PASS,DB_NAME`) to your `gcloud run deploy` command.
