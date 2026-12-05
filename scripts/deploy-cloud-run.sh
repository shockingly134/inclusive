#!/usr/bin/env bash
set -euo pipefail

# InclusiWE — One-Command Google Cloud Run Deploy (asia-southeast1)
# Usage:
#   ./scripts/deploy-cloud-run.sh            # Fast deploy using --set-env-vars
#   ./scripts/deploy-cloud-run.sh --secrets  # Production deploy using Secret Manager
#
# Reads GCP_PROJECT_ID, GOOGLE_MAPS_API_KEY, GEMINI_API_KEY (and optional
# GEMINI_CLOUD_MODEL / DATABASE_URL) from current environment or .env.local / .env.
# Never prints secret values to stdout/stderr.

SERVICE_NAME="${SERVICE_NAME:-inclusiwe}"
REGION="${REGION:-asia-southeast1}"
USE_SECRETS=false

for arg in "$@"; do
  case "$arg" in
    --secrets)
      USE_SECRETS=true
      ;;
    -h|--help)
      echo "Usage: $0 [--secrets]"
      echo "  default     Deploy with --set-env-vars (fastest for hackathon)"
      echo "  --secrets   Sync keys to Secret Manager and deploy with --set-secrets"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

load_env_file() {
  local env_file="$1"
  [[ -f "$env_file" ]] || return 0
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
    [[ "$line" == *=* ]] || continue
    local key="${line%%=*}"
    local val="${line#*=}"
    key="$(echo "$key" | xargs)"
    # Strip optional matching single/double quotes
    if [[ "$val" =~ ^\"(.*)\"$ ]]; then
      val="${BASH_REMATCH[1]}"
    elif [[ "$val" =~ ^\'(.*)\'$ ]]; then
      val="${BASH_REMATCH[1]}"
    fi
    # Do not overwrite variables already set in the shell
    if [[ -z "${!key:-}" ]]; then
      export "$key=$val"
    fi
  done < "$env_file"
}

load_env_file ".env.local"
load_env_file ".env"

if ! command -v gcloud >/dev/null 2>&1; then
  echo "Error: gcloud CLI is not installed. Install Google Cloud SDK first." >&2
  exit 1
fi

missing=()
[[ -z "${GCP_PROJECT_ID:-}" || "${GCP_PROJECT_ID}" == your-* || "${GCP_PROJECT_ID}" == placeholder-* ]] && missing+=("GCP_PROJECT_ID")
[[ -z "${GOOGLE_MAPS_API_KEY:-}" || "${GOOGLE_MAPS_API_KEY}" == your-* || "${GOOGLE_MAPS_API_KEY}" == placeholder-* ]] && missing+=("GOOGLE_MAPS_API_KEY")
[[ -z "${GEMINI_API_KEY:-}" || "${GEMINI_API_KEY}" == your-* || "${GEMINI_API_KEY}" == placeholder-* ]] && missing+=("GEMINI_API_KEY")

if (( ${#missing[@]} > 0 )); then
  echo "Error: Missing or placeholder required variables: ${missing[*]}" >&2
  echo "Set them in .env / .env.local or export them in your shell (see ENV_SETUP.md)." >&2
  exit 1
fi

GEMINI_MODEL="${GEMINI_CLOUD_MODEL:-gemini-3.5-flash-lite}"

echo "==> Deploying ${SERVICE_NAME} to Google Cloud Run"
echo "    Project: ${GCP_PROJECT_ID}"
echo "    Region:  ${REGION}"
echo "    Model:   ${GEMINI_MODEL}"
echo "    Secrets: ${USE_SECRETS}"

upsert_secret() {
  local secret_name="$1"
  local secret_val="$2"
  if ! gcloud secrets describe "$secret_name" --project="$GCP_PROJECT_ID" >/dev/null 2>&1; then
    gcloud secrets create "$secret_name" \
      --replication-policy="automatic" \
      --project="$GCP_PROJECT_ID" >/dev/null
  fi
  printf '%s' "$secret_val" | gcloud secrets versions add "$secret_name" \
    --data-file=- \
    --project="$GCP_PROJECT_ID" >/dev/null
}

DEPLOY_ARGS=(
  run deploy "$SERVICE_NAME"
  --source .
  --project "$GCP_PROJECT_ID"
  --region "$REGION"
  --allow-unauthenticated
  --min-instances 0
  --memory 1Gi
  --port 8080
  --quiet
)

if [[ "$USE_SECRETS" == true ]]; then
  echo "==> Syncing GOOGLE_MAPS_API_KEY and GEMINI_API_KEY to Secret Manager..."
  upsert_secret "GOOGLE_MAPS_API_KEY" "$GOOGLE_MAPS_API_KEY"
  upsert_secret "GEMINI_API_KEY" "$GEMINI_API_KEY"

  ENV_PAIRS="GEMINI_CLOUD_MODEL=${GEMINI_MODEL}"
  [[ -n "${DATABASE_URL:-}" ]] && ENV_PAIRS="${ENV_PAIRS},DATABASE_URL=${DATABASE_URL}"

  DEPLOY_ARGS+=(
    --set-env-vars "$ENV_PAIRS"
    --set-secrets "GOOGLE_MAPS_API_KEY=GOOGLE_MAPS_API_KEY:latest,GEMINI_API_KEY=GEMINI_API_KEY:latest"
  )
else
  ENV_PAIRS="GOOGLE_MAPS_API_KEY=${GOOGLE_MAPS_API_KEY},GEMINI_API_KEY=${GEMINI_API_KEY},GEMINI_CLOUD_MODEL=${GEMINI_MODEL}"
  [[ -n "${DATABASE_URL:-}" ]] && ENV_PAIRS="${ENV_PAIRS},DATABASE_URL=${DATABASE_URL}"

  DEPLOY_ARGS+=(--set-env-vars "$ENV_PAIRS")
fi

gcloud "${DEPLOY_ARGS[@]}"

SERVICE_URL="$(gcloud run services describe "$SERVICE_NAME" \
  --project "$GCP_PROJECT_ID" \
  --region "$REGION" \
  --format='value(status.url)')"

echo ""
echo "==> Deploy complete: ${SERVICE_URL}"
echo ""
echo "Verify live deployment:"
echo "  curl -fsS \"${SERVICE_URL}/api/health\""
echo "  curl -fsSI \"${SERVICE_URL}/\" | head -n 5"
echo "  curl -fsS -X POST \"${SERVICE_URL}/api/places/search\" -H 'Content-Type: application/json' -d '{\"query\":\"National Gallery Singapore\"}' | head -c 400"
