# InclusiWE

**Everyone deserves memories.** InclusiWE checks whether a Singapore outing works for everyone coming, before the family gets to the door.

A planner describes the people coming in their own words: "Ah Ma uses a wheelchair", "Ethan finds loud places hard", "Sara gets migraines from flashing lights". InclusiWE turns that into practical venue needs on the device, researches the venue's public evidence with Gemini, checks every claim in code, and returns a scored verdict. Each concern links to its source: a quote, a photo region or a video timestamp. When a place almost works, it proposes the smallest change that fixes it. When it doesn't, it finds checked alternatives nearby.

Built for JUST BUILD LAH.

## Why it matters

Families in Singapore plan outings around the person with the most needs, and the information they need is scattered. Whether there are steps at the entrance, how loud it gets at 7pm, how far the walk is from the MRT, whether there is a seat with a back: these sit across a Maps listing, a few photos, an old review and someone's video. Parents research by hand, often the night before, and still find out at the door.

When that research fails, the cost lands on one person. The grandparent stays home and asks for pictures. The autistic child's outing ends early. A friend quietly declines again. InclusiWE aims to make the research fast, honest and private, so those people get invited and the outing still works.

| For | Today | With InclusiWE |
| --- | --- | --- |
| The planner | Hours of manual research, still surprised at the door | One check with the evidence attached, plus questions to send the venue |
| The person with needs | Left out, or described as a problem | Described by practical needs that never leave the planner's browser |
| The family | Restart the plan when one thing fails | Apply the smallest fix (time, transport, entrance, a pre-request) and re-score |
| The next family | Starts from nothing | Reuses dated community observations of the same venue |

The longer-term aim is a loop: each check and each visitor observation makes the next family's check better, and the gaps families keep hitting become specific, cheap fixes for venues. The needs analysis, personas and user stories are in [docs/PRODUCT.md](docs/PRODUCT.md).

## What was built

- **Companions and private needs.** Save the people you plan for in the Family tab. Describe them by typing or by voice (Web Speech API), or start from one of four presets: wheelchair, older adult fatigue, sensory and neurodivergent, hearing and low vision. Each need is marked critical, must or prefer.
- **Vet a place.** Search a Singapore venue or paste a Maps link, then choose who is coming, when, how long, how you travel and a budget. InclusiWE builds a venue snapshot, finds public sources, extracts observations from text, photos and video, gates them, and scores the venue on 23 practical aspects, from entrance steps and lifts to noise, crowding, flashing lights, shelter, halal and vegetarian food.
- **Evidence you can inspect.** Each observation shows its source: the quoted sentence, the highlighted photo region or the video timestamp. Anything without evidence stays unknown.
- **Apply Fix & Re-Score.** Deterministic fixes (time shift, transport switch, entrance workaround, venue pre-request, duration or budget) are simulated against the scorer, so each shows its exact score change before you apply it.
- **Find and rank alternatives.** Nearby Singapore places of the same kind, ranked by the same engine.
- **Questions for the venue.** Ready-to-send questions for every unknown that matters.
- **Conversational refinement.** Change the plan by typing or speaking ("make it earlier", "we'll take a taxi").
- **Community reviews.** Visitors save dated observations of a venue, and later checks reuse them.
- **Privacy ledger.** "What Left Your Device" lists every AI call, where it ran and a sanitised summary of what was sent.
- **Accessible itself.** Large Text, Calm Mode (low glare, motion switched off), read-aloud, keyboard-navigable tabs, and a copy guard that blocks the words "accessible", "safe" and "suitable" so the app only reports what the evidence shows.

## How Gemini is used: hybrid inference

InclusiWE splits AI work by what the data is. Private descriptions of people run on the device. Public venue research runs in the cloud. Scoring runs in plain code.

| Lane | Model | Tasks | What it sees |
| --- | --- | --- | --- |
| On device | **Gemini Nano** through Chrome's built-in Prompt API (`LanguageModel`) | Parse a companion's note into practical needs; write the family summary with names | Private descriptions and names, which are never sent anywhere |
| Prefer on device | Gemini Nano, falling back to cloud Gemini | Draft questions for the venue | Venue name and unknown aspects only |
| Cloud | **Gemini 2.5 Flash** (`gemini-2.5-flash`) through the server route `POST /api/ai/run` | Source discovery with **Google Search and Google Maps grounding**; text evidence with **URL context**; photo evidence from inline images; **video evidence** from YouTube URLs or key frames; review-media extraction; nearby alternatives; plan refinement from text or **audio** | The anonymous requirement set and public venue material |
| Cloud speech | Gemini 2.5 Flash TTS (`gemini-2.5-flash-preview-tts`) | Read anonymous venue text aloud | Public venue text. The family summary uses the browser's own speech instead |
| Code | None | Evidence gate, scoring, ranking, fixes | Anonymous requirements and gated claims |

The privacy boundary is enforced in [`src/ai/model-router.ts`](src/ai/model-router.ts):

- `ONLY_ON_DEVICE` tasks never call the server. Every response must report an on-device inference source. A cloud or missing source is discarded, logged as `blocked_fail_closed` and raised as an error.
- If Nano is unavailable, private tasks do **not** fall back to the cloud. Needs come from presets and the family summary from a local template.
- `ONLY_IN_CLOUD` tasks refuse any call flagged as containing personal data.
- A local merger ([`src/core/anonymizer.ts`](src/core/anonymizer.ts)) strips names, ages, profile IDs, group IDs, notes and personal reasons before anything is sent.
- Every call writes a sanitised entry to the privacy ledger in IndexedDB.

Gemini's output is never trusted directly ([`src/core/evidence-gate.ts`](src/core/evidence-gate.ts)). Source URLs must come from grounding metadata, not generated text. The server fetches each public page itself and rejects quotes that don't appear in it. Photo claims need a valid image and bounding box, video claims a valid timestamp, and a video batch is rejected if the model says it found the wrong venue. Rejected claims are dropped, never repaired.

The full design is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Scoring

Scoring is deterministic TypeScript in [`src/core/scoring.ts`](src/core/scoring.ts), not a trained model:

```text
combined = 0.55 × venue + 0.25 × journey + 0.10 × budget + 0.10 × evidence
barrier multiplier = max(0.25, 0.45^criticalBarriers × 0.82^essentialBarriers)
final score = round(combined × barrier multiplier)
```

Requirement tiers weigh 5.0 (critical), 3.0 (must) and 1.2 (prefer). Evidence is fused by source trust, recency and whether it matches the planned visit time, so "loud after 8pm" doesn't count against a 5pm lunch.

## Tech stack

- Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4
- Gemini Nano (Chrome Prompt API) and the Gemini API with a server-side key
- Google Maps Platform: Places API (New) and Routes API, server-side only
- IndexedDB (`idb`) for companions, groups and the privacy ledger
- PostgreSQL (`pg`) for venue snapshots, community observations, the evidence cache and evaluation history, with an in-memory fallback
- Zod for request validation, Vitest for tests
- Google Cloud Run (`asia-southeast1`), optionally with Cloud SQL

## Quick start

Prerequisites: Node.js 22 (the Docker image uses `node:22-alpine`), npm, a Google Maps Platform key with Places API (New) and Routes API enabled, and a Gemini API key.

```bash
npm install
cp .env.example .env.local
```

Fill in the keys in `.env.local`, then:

```bash
npm run dev
```

Open http://localhost:3000. `GET /api/health` shows which services are configured. A configured flag only means a key is set, not that live calls succeed.

### On-device Gemini Nano (optional)

Private parsing and the family summary use Gemini Nano when desktop Chrome provides it. Without it the app still works: needs come from presets and the summary from a local template, and nothing private moves to the cloud. Setup notes are in [ENV_SETUP.md](ENV_SETUP.md).

## Configuration

| Variable | Required | Purpose |
| --- | --- | --- |
| `GOOGLE_MAPS_API_KEY` | Yes | Places API (New) and Routes API, server only |
| `GEMINI_API_KEY` | Yes | Cloud Gemini through `POST /api/ai/run`, server only |
| `GCP_PROJECT_ID` | For deploy | Cloud Run project |
| `GEMINI_CLOUD_MODEL` | No | Overrides the cloud model (default `gemini-2.5-flash`) |
| `DATABASE_URL` | No | Postgres connection. Unset means the in-memory store |
| `INSTANCE_CONNECTION_NAME`, `DB_USER`, `DB_PASS`, `DB_NAME` | No | Cloud SQL Unix socket on Cloud Run |

Keys never reach the browser: Maps photos go through `/api/places/photo`, and cloud Gemini through `/api/ai/run`. Never commit `.env` or `.env.local`. Details are in [ENV_SETUP.md](ENV_SETUP.md).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build`, then `npm start` | Production build and server |
| `npm test` | Vitest suite (8 files, 67 tests passing on 5 December 2026) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run migrate` | Applies `migrations/0001_inclusiwe.sql` to `DATABASE_URL` |
| `./scripts/deploy-cloud-run.sh` | Deploys from source to Cloud Run; `--secrets` uses Secret Manager |

## API routes

Every route returns `{ data }` or `{ error: { code, message } }`.

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Which services are configured |
| `POST /api/ai/run` | Server proxy for cloud Gemini tasks |
| `POST /api/places/search` | Singapore place search |
| `GET /api/places/featured` | Featured Singapore venues |
| `POST /api/places/snapshot` | Venue snapshot with nearest station and walking approach |
| `GET /api/places/photo` | Places photo proxy |
| `POST /api/evaluate` | Gate evidence and score one venue (Vet a place) |
| `POST /api/rank` | Score and rank several venues (Find and rank) |
| `GET /api/reviews`, `POST /api/reviews` | Read and save community observations |

## Project layout

```text
src/
├── ai/          model router (privacy boundary), Gemini tasks, prompts
├── app/         Next.js page and API routes
├── components/  Plans, Family, Reviews and Profile tabs, evidence viewers, privacy ledger
├── core/        pure logic: anonymiser, evidence gate, scoring, ranking, fixes, copy guard
├── db/          Postgres pool with in-memory fallback
└── lib/         Maps client, safe server fetch, IndexedDB store, media helpers
migrations/      Postgres schema
scripts/         Cloud Run deploy, migrations
brand/           logo, tokens and brand page
docs/            product, architecture, development lifecycle, video and design notes
```

## Testing

```bash
npm test
npm run typecheck
```

The suite covers identity stripping and requirement merging, rejection of cloud or unknown sources for private tasks, the local summary fallback, grounded URL filtering, unsupported quote rejection, media-reference checks, barrier penalties, journey and budget effects, evidence freshness and time matching, practical fixes, deterministic ranking, and review storage with cache reuse. Model and API tests use simulated responses, and database tests use the in-memory store, so a recorded end-to-end run on a deployment is still needed before claiming live behaviour.

## Deployment

[DEPLOY_CLOUD_RUN.md](DEPLOY_CLOUD_RUN.md) covers the Cloud Run deploy, Secret Manager mode, smoke checks and adding Cloud SQL later.

## Documentation

- [docs/PRODUCT.md](docs/PRODUCT.md): problem, impact, needs analysis, personas, user stories and their status
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): hybrid inference, privacy boundary, evidence gate, scoring, data
- [docs/SDLC.md](docs/SDLC.md): how it was built, from requirements to maintenance, with a traceability matrix
- [ENV_SETUP.md](ENV_SETUP.md) and [DEPLOY_CLOUD_RUN.md](DEPLOY_CLOUD_RUN.md): setup and deployment
- [BRAND_KIT.md](BRAND_KIT.md): voice, dignity-first copy rules, colour and contrast
- [docs/video/](docs/video/): the submission film scripts and demo notes

## Limits

- InclusiWE reports evidence; it does not certify a venue. "Unknown" is a real answer.
- Dietary checks cover halal and vegetarian options only. Medical or prescribed diets need direct confirmation with the venue.
- The walking approach starts at the nearest station. It is not a certified step-free route or a full home-to-table journey.
- Community reviews are reusable observations, not audited certifications.
- InclusiWE never books, changes a plan or contacts a venue by itself.
