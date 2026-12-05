# InclusiWE: architecture

Status as of 5 December 2026. This document explains how InclusiWE turns a private description of the people coming into a scored, evidenced verdict without that description leaving the browser. Product reasoning is in [PRODUCT.md](PRODUCT.md); the build process is in [SDLC.md](SDLC.md).

## 1. Three lanes

The design rule is that **the data decides where work runs**:

```text
 BROWSER (private)                     SERVER (public data, keys)             CLOUD GEMINI (public data)
 ─────────────────                     ──────────────────────────             ──────────────────────────
 Companions in IndexedDB               /api/places/*  Places + Routes         Source discovery
 Gemini Nano: note → needs             /api/ai/run    Gemini proxy ─────────► (Search + Maps grounding)
 Anonymiser: needs → requirement set   /api/evaluate  evidence gate          Text claims (URL context)
 Gemini Nano: family summary           /api/rank      scoring, ranking       Photo / video / review-media claims
 Privacy ledger                        /api/reviews   community data          Alternatives, plan refinement, TTS
            │                                   ▲
            └── anonymous requirement set ──────┘   (no names, ages, IDs, notes or reasons)
```

1. **On device.** Anything about a person: their description, their name, the family summary. Gemini Nano runs in Chrome through the built-in Prompt API (`globalThis.LanguageModel`, or the legacy `globalThis.ai.languageModel`).
2. **Cloud.** Anything about a public venue: its pages, photos, reviews and videos. Gemini 2.5 Flash, called only through the server route `POST /api/ai/run`, which holds the `GEMINI_API_KEY`.
3. **Code.** Everything that decides the verdict: the evidence gate, evidence fusion, scoring, ranking and fixes. Pure TypeScript in `src/core`, so it is testable and explainable.

## 2. Hybrid inference

Every model call goes through `runRoutedModel` in [`src/ai/model-router.ts`](../src/ai/model-router.ts) with one of three modes.

| Mode | Behaviour |
| --- | --- |
| `ONLY_ON_DEVICE` | Runs on Gemini Nano only. Never calls `/api/ai/run`. The response's inference source must verify as on-device (`verifyOnDeviceSource`). A cloud, missing or unknown source is discarded, logged with status `blocked` and source `blocked_fail_closed`, and raised as `OnDevicePrivacyError`. |
| `PREFER_ON_DEVICE` | Tries Nano first and may fall back to cloud Gemini. Used only for payloads that are already public. |
| `ONLY_IN_CLOUD` | Calls `/api/ai/run`. Refuses any call flagged `containedPersonalData: true` (`PERSONAL_DATA_CLOUD_BLOCKED`). Normalises tool names to the Gemini REST format. |

### Task map

From [`src/ai/tasks.ts`](../src/ai/tasks.ts):

| Task | Function | Mode | Gemini features used |
| --- | --- | --- | --- |
| T1 Needs from a companion note | `parseMemberNoteOnDevice` | `ONLY_ON_DEVICE` | Gemini Nano |
| T2 Source discovery | `discoverVenueSources` | `ONLY_IN_CLOUD` | Google Search grounding, Google Maps grounding |
| T3 Claims from text | `extractTextEvidence` | `ONLY_IN_CLOUD` | URL context; Places reviews passed inline |
| T4 Claims from photos | `extractPhotoEvidence` | `ONLY_IN_CLOUD` | Multimodal input (inline images), bounding boxes |
| T5 Claims from video | `extractVideoEvidenceFromYouTube`, `extractVideoEvidenceFromKeyFrames` | `ONLY_IN_CLOUD` | Video understanding from a YouTube URL, or from extracted key frames, with timestamps |
| T6 Alternatives | `suggestSingaporeAlternatives` | `ONLY_IN_CLOUD` | Google Maps and Google Search grounding |
| T7 Family summary | `writeFamilySummaryOnDevice` | `ONLY_ON_DEVICE` | Gemini Nano; local template fallback |
| T8 Venue questions | `generateVenueQuestions` | `PREFER_ON_DEVICE` | Nano, with cloud fallback for public data |
| T9 Plan refinement | `parseConversationalRefinement` | `ONLY_IN_CLOUD` | Text or audio input, structured output |
| Review media | `extractReviewEvidenceFromMedia` | `ONLY_IN_CLOUD` | Multimodal input from visitor photos and video |
| Read-aloud | `speakTextReadAloud` | `ONLY_IN_CLOUD` | Gemini TTS (`responseModalities: ["AUDIO"]`) for anonymous venue text |

Default models, both overridable by environment variables:

- Cloud: `gemini-2.5-flash` (`GEMINI_CLOUD_MODEL` on the server, `NEXT_PUBLIC_GEMINI_CLOUD_MODEL` in the browser)
- Speech: `gemini-2.5-flash-preview-tts` (`NEXT_PUBLIC_GEMINI_TTS_MODEL`)

The family summary is read aloud with the browser's own `speechSynthesis`, never cloud TTS, because it contains names.

### When Nano isn't available

Private tasks never fall back to the cloud:

- T1: the planner picks needs from presets and the aspect checklist instead.
- T7: a deterministic in-browser template writes the summary, filtered by the copy guard.

The ledger records the fallback, so the boundary stays visible to the planner.

## 3. The privacy boundary in data

- **Companions and groups** (`FamilyGroup`, `GroupMember`) live only in IndexedDB ([`src/lib/idb-store.ts`](../src/lib/idb-store.ts)).
- **The anonymiser** ([`src/core/anonymizer.ts`](../src/core/anonymizer.ts)) merges every companion's needs into one `AnonymousRequirementSet`. When two companions need the same aspect, the stricter tier wins. Names, ages, profile IDs, group IDs, raw notes and personal reasons are stripped. A deterministic, order-independent `requirementHash` identifies the set for caching.
- **The privacy ledger** writes one sanitised `PrivacyLedgerEntry` per model call: task, mode, model, inference source, status and a payload summary that never contains the payload itself. The planner sees it as "What Left Your Device".
- **Server payloads** contain the requirement set, the journey context (time, duration, transport, budget) and public venue data only.

## 4. Pipeline: vet a place

```text
0  Planner input        place (search or Maps link) + companions + date/time + duration + transport + budget
1  Needs                browser: Nano or presets → anonymiser → requirement set
2  Venue snapshot       server: Places Details, accessibility options, photos, reviews;
                        nearest MRT/transit station and walking approach from the Routes API
3  Source discovery     cloud: Gemini with Search + Maps grounding; only URLs from grounding metadata are kept
4  Evidence extraction  cloud, in parallel: text (URL context), photos, video, review media
5  Gate                 server: verify every claim, drop failures
6  Fuse and score       server: claims × requirements × planned window → score, concerns, unknowns
7  Fix                  server: simulate each practical fix against the scorer
8  Explain              browser: family summary (Nano or template); venue questions
9  Learn                community reviews saved and reused by later checks
```

Find and Rank (`/api/rank`) scores up to six candidates from structured venue data and cached observations. Vet a place (`/api/evaluate`) adds the full photo and video investigation for one venue.

## 5. The evidence gate

[`src/core/evidence-gate.ts`](../src/core/evidence-gate.ts) treats Gemini's output as a proposal, not a fact.

| Claim type | Accepted only if |
| --- | --- |
| Web text | The URL came from this run's grounding metadata or Places data, and the quote (at least 12 normalised characters) appears verbatim in the page text the server fetched itself |
| Places review | The quote appears verbatim in the review text the server holds |
| Photo | The photo index exists and the bounding box is valid (ordered coordinates and a minimum area of 2,000 box units) |
| Video | Timestamps fall inside the video and the modality is valid; the whole batch is rejected if the model reports a different venue |

Failed claims are dropped, never repaired. Server page fetches go through [`src/lib/server-fetch.ts`](../src/lib/server-fetch.ts), which only allows public HTTPS URLs and blocks localhost, private IP ranges, link-local metadata addresses and private IPv6 (SSRF protection).

The gate proves a quote exists and a region or timestamp is well formed. It does not independently prove every visual interpretation, which is why each concern shows its source for the planner to judge.

## 6. Scoring, ranking and fixes

All pure functions in `src/core`, with no database or network access.

**Evidence fusion.** Each claim's weight depends on source trust, recency and whether its conditions match the planned visit, in Asia/Singapore time (matching claims weigh 1.5×, off-window claims 0.4×). Conflicting claims can stay mixed. Missing evidence stays unknown; a required aspect with no verified claims yields `insufficient_evidence`.

**Requirement weights.** Critical 5.0, must 3.0, prefer 1.2. Long stays and expected rain or heat raise relevant weights.

**Score** ([`scoring.ts`](../src/core/scoring.ts)):

```text
combined = 0.55 × venue + 0.25 × journey + 0.10 × budget + 0.10 × evidence
barrier multiplier = max(0.25, 0.45^criticalBarriers × 0.82^essentialBarriers)
final score = round(combined × barrier multiplier)
```

A verified ramp or alternate entrance mitigates entrance steps. Transport mode changes the journey score (a long MRT walk versus a taxi drop-off). The budget score compares the per-person cap with the venue's price level plus transport cost.

**Ranking** ([`ranking.ts`](../src/core/ranking.ts)): by final score, then fewer critical barriers, fewer essential barriers, higher journey score, higher evidence score, then venue name.

**Fixes** ([`fixes.ts`](../src/core/fixes.ts)): time shift, transport switch, entrance workaround, venue pre-request, and duration or budget. Each candidate is re-scored with the real scorer, so its `scoreDelta` is exact. An entrance workaround is offered only when a verified ramp or alternate-entrance claim exists.

**Copy guard** ([`copy-guard.ts`](../src/core/copy-guard.ts)): blocks "accessible", "safe" and "suitable" in user-facing copy and model output, and formats times in Asia/Singapore.

## 7. Storage

| Store | Holds | Notes |
| --- | --- | --- |
| IndexedDB (browser) | Companions, groups, privacy ledger | Never sent to the server |
| Postgres `venue_snapshots` | Places snapshot per venue | 6-hour freshness window in `/api/rank` |
| Postgres `community_reviews` | Visitor observations | Reused by later checks |
| Postgres `venue_evidence_cache` | Gated claims with observation dates | Reused across checks |
| Postgres `venue_evaluations` | Evaluation history | Place, requirement hash, journey, verdict and score |
| In-memory | The same four stores | Used when no database is configured; lost on restart |

The schema is [`migrations/0001_inclusiwe.sql`](../migrations/0001_inclusiwe.sql), applied with `npm run migrate`.

## 8. Keys and security

- `GOOGLE_MAPS_API_KEY` and `GEMINI_API_KEY` are server-only. Photos are proxied by `/api/places/photo`, so no key reaches the browser.
- Requests are validated with Zod; responses use the `{ data }` / `{ error: { code, message } }` envelope.
- Cloud Run can read keys from Secret Manager (`./scripts/deploy-cloud-run.sh --secrets`).
- No accounts in the beta: private data stays in the browser, so there is nothing personal on the server to protect.

## 9. Deployment

A single Next.js container (`node:22-alpine`, multi-stage [`Dockerfile`](../Dockerfile)) deployed from source to Google Cloud Run in `asia-southeast1`. Cloud SQL Postgres is optional. See [DEPLOY_CLOUD_RUN.md](../DEPLOY_CLOUD_RUN.md).

The Dockerfile still declares unused `NEXT_PUBLIC_FIREBASE_*` build arguments from an earlier design. The app doesn't read them; they can be removed.
