# InclusiWE: development lifecycle

Status as of 5 December 2026. This document records how InclusiWE moved from a problem to a deployable app, phase by phase, and traces each user story to the code and tests that deliver it. The stories themselves are in [PRODUCT.md](PRODUCT.md); the design is in [ARCHITECTURE.md](ARCHITECTURE.md).

We built InclusiWE iteratively for JUST BUILD LAH: short cycles of plan, build, test and review, with the privacy and evidence rules fixed first because everything else depends on them.

## 1. Planning

**Problem statement.** Families plan outings around the person with the most needs, but the evidence is scattered, and the planner often finds out at the door ([PRODUCT.md §2](PRODUCT.md#2-the-problem)).

**Goal.** One check that says whether a Singapore venue works for everyone coming, shows its evidence, and suggests the smallest fix.

**Constraints.**

| Constraint | Consequence for the design |
| --- | --- |
| Descriptions of people are sensitive, and often about someone who isn't the user | Process them on the device only, with no cloud fallback |
| Model output can be wrong or invented | Gate every claim in code against what the server fetched |
| The verdict must be explainable and repeatable | Deterministic scoring in pure TypeScript, not a model |
| A short hackathon timeline | Next.js monolith, three required keys, an in-memory fallback so it runs without a database |
| Singapore only | Places search, station lookup and time zone fixed to Singapore |

**Risks identified up front.**

| Risk | Mitigation |
| --- | --- |
| Private data leaks to the cloud | Fail-closed router, anonymiser, `containedPersonalData` guard, privacy ledger, tests |
| Invented sources or quotes | Grounding-metadata URLs only; verbatim quote matching against fetched text |
| The app over-promises ("accessible") | Copy guard blocks banned words; unknown is a first-class result |
| Gemini Nano isn't available on most browsers | Presets and a local template replace it; the private path never moves to the cloud |
| Server-side fetching abused (SSRF) | Public-HTTPS-only fetcher that blocks private and metadata addresses |
| Cost and rate limits | Snapshot and evidence caching; Find and Rank uses cached data, while Vet a place does the full investigation |

## 2. Requirements analysis

Requirements came from a needs analysis across ten family types ([PRODUCT.md §4](PRODUCT.md#4-needs-analysis)), five personas, four jobs to be done and a scan of existing tools. Each need was mapped to one or more of the 23 venue aspects in `ASPECT_KEYS`, so every requirement is something the engine can score.

**Functional requirements** are the user stories in [PRODUCT.md §6](PRODUCT.md#6-user-stories-and-their-status), grouped into five epics: describe who is coming, check a place, make it work, learn and share, trust and privacy.

**Non-functional requirements.**

| Area | Requirement |
| --- | --- |
| Privacy | No name, age, ID, note or personal reason leaves the browser |
| Honesty | Every claim has a source; no evidence means unknown; never "accessible", "safe" or "suitable" |
| Accessibility | Voice input, read-aloud, large text, calm mode with motion off, readable contrast ([BRAND_KIT.md](../BRAND_KIT.md)) |
| Explainability | Score formula and weights are fixed and visible; fixes show their exact score change |
| Security | Keys server-side only; input validated with Zod; SSRF-safe fetching |
| Operability | Health endpoint; one-command deploy; works with or without Postgres |

**Prioritisation (MoSCoW).** Must: A1–A3, A5, B1, B2, B5, C1, E1, E3, E4. Should: B6, C2, C3, C6, D1. Could: A4 (full preset set), B3, B4. Won't for the beta: A6, B7, C4, C5, D3, D4.

## 3. Design

- **Architecture:** three lanes (on device, cloud, code) with the data deciding where work runs ([ARCHITECTURE.md §1](ARCHITECTURE.md#1-three-lanes)).
- **Hybrid inference:** one router with three modes, so the privacy rule lives in one place.
- **Data model:** private data in IndexedDB; public venue data, evidence and reviews in four Postgres tables.
- **API contract:** `{ data }` or `{ error: { code, message } }` on every route.
- **UX:** four tabs (Plans, Family, Reviews, Profile); a three-step plan form (what, when, details); evidence viewers for quotes, photo regions and video timestamps.
- **Brand and content:** dignity-first copy rules, a measured colour system with WCAG contrast checks, and a status design that never relies on colour alone ([BRAND_KIT.md](../BRAND_KIT.md)).

## 4. Implementation

| Layer | Location | Notes |
| --- | --- | --- |
| Domain types and pure logic | `src/core` | Anonymiser, evidence gate, scoring, ranking, fixes, presets, copy guard |
| AI | `src/ai` | Router, typed tasks T1–T9, prompts |
| Server | `src/app/api` | Places, evaluate, rank, reviews, Gemini proxy, health |
| UI | `src/components`, `src/app/page.tsx` | Tabs, forms, results, evidence, ledger, accessibility toolbar |
| Persistence | `src/db`, `migrations` | Postgres with in-memory fallback |
| Operations | `Dockerfile`, `scripts/` | Cloud Run deploy, migrations |

Conventions: TypeScript strict mode, pure functions in `src/core` with no I/O, shared types in `src/core/types.ts`, and Singapore time for display.

## 5. Testing

```bash
npm test          # 8 files, 67 tests, passing on 5 December 2026
npm run typecheck
```

| Test file | What it proves |
| --- | --- |
| `src/ai/__tests__/model-router.test.ts` | Unknown inference sources rejected; private tasks never call `/api/ai/run`; personal data blocked from the cloud; the summary template never calls the cloud and emits no banned words; grounded-URL filtering |
| `src/core/__tests__/anonymizer.test.ts` | Personal data stripped; stricter tier wins on merge; deterministic requirement hash |
| `src/core/__tests__/evidence-gate.test.ts` | Ungrounded URLs, short quotes and paraphrases rejected; photo index and box checks |
| `src/core/__tests__/scoring.test.ts` | Barrier multiplier; ramp mitigation; transport, budget, duration and weather effects; time matching; insufficient evidence |
| `src/core/__tests__/fixes.test.ts` | Exact positive score changes; no invented entrance workaround |
| `src/core/__tests__/ranking.test.ts` | Score ordering and tie-breakers |
| `src/core/__tests__/copy-guard.test.ts` | Banned words caught and sanitised; Singapore time formatting; presets and venues clean |
| `src/app/api/__tests__/server-gate.test.ts` | SSRF guard; HTML stripping; response envelopes; a saved review reused by `/api/evaluate`; snapshot and evidence caching; `/api/rank` over cached venues |

**Limits of the current testing.** Model and API tests use simulated responses, and database tests use the in-memory store. There are no browser end-to-end tests yet. Before any claim about live behaviour, record one end-to-end run on the deployment: a real Vet a place, an applied fix, Find and Rank, and a saved review reused by a later check.

## 6. Deployment

- Container: multi-stage `Dockerfile` on `node:22-alpine`.
- Target: Google Cloud Run, `asia-southeast1`, via `./scripts/deploy-cloud-run.sh` (`--secrets` for Secret Manager).
- Database: optional Cloud SQL Postgres; `npm run migrate` applies the schema.
- Verification: `/api/health`, a landing-page check, a live Places search and a reviews call ([DEPLOY_CLOUD_RUN.md](../DEPLOY_CLOUD_RUN.md#post-deploy-verification)).

## 7. Maintenance and monitoring

- **Health:** `/api/health` reports which services are configured. It doesn't prove live calls work.
- **Privacy audit:** the privacy ledger shows every model call and where it ran; a private task with a cloud source would appear as blocked.
- **Models:** cloud and speech models are environment settings, so a model change needs no code change. Re-run the tests and one live check after changing them.
- **Data freshness:** snapshots refresh after six hours; claims keep their observation dates, so old evidence weighs less.
- **Known cleanup:** remove the unused `NEXT_PUBLIC_FIREBASE_*` build arguments from the Dockerfile; rename `src/ai/firebase-client.ts`, which now only holds model defaults and Nano status.

## 8. Traceability matrix

| Story | Requirement | Code | Tests |
| --- | --- | --- | --- |
| A1 | Needs from free text, privately | `tasks.ts` `parseMemberNoteOnDevice`, `model-router.ts` | `model-router.test.ts` |
| A2 | Reusable companions | `FamilyTab.tsx`, `lib/idb-store.ts` | Manual |
| A3 | Need tiers | `core/types.ts`, `scoring.ts`, `anonymizer.ts` | `anonymizer.test.ts`, `scoring.test.ts` |
| A4 | Presets | `core/presets.ts` | `copy-guard.test.ts` (four presets) |
| A5 | Voice input | `FamilyTab.tsx`, `CompanionDrawer.tsx` | Manual |
| B1 | Search, journey details | `JourneyForm.tsx`, `/api/places/*`, `lib/google-maps.ts` | `server-gate.test.ts` (envelopes) |
| B2 | Evidence per concern | `evidence-gate.ts`, `ResultsDashboard.tsx`, evidence viewers | `evidence-gate.test.ts` |
| B3 | Station approach | `/api/places/snapshot`, Routes API | Manual |
| B5 | Planned-time matching | `scoring.ts` | `scoring.test.ts` |
| B6 | Read-aloud, large text | `AccessibilityToolbar.tsx` | Manual |
| C1 | Smallest fix | `fixes.ts` | `fixes.test.ts` |
| C2 | Alternatives | `tasks.ts` `suggestSingaporeAlternatives`, `/api/rank`, `ranking.ts` | `ranking.test.ts`, `server-gate.test.ts` (`/api/rank`) |
| C3 | Venue questions | `tasks.ts` `generateVenueQuestions` | Manual |
| C6 | Conversational refinement | `RefinementChat.tsx`, `tasks.ts` `parseConversationalRefinement` | Manual |
| D1 | Community observations | `/api/reviews`, `ReviewsTab.tsx`, `db/pool.ts` | `server-gate.test.ts` (review reuse) |
| E1 | Privacy ledger | `model-router.ts`, `PrivacyLedgerModal.tsx` | `model-router.test.ts` |
| E3 | No over-promising | `copy-guard.ts` | `copy-guard.test.ts`, `scoring.test.ts` |
| E4 | Fail-closed private path | `model-router.ts`, T7 template | `model-router.test.ts` |

"Manual" means checked by running the app, without an automated test. Those are the first candidates for browser end-to-end tests.

## 9. Next iteration

1. Record the end-to-end run on the deployment and add browser tests for the manual rows above.
2. Build the partial stories: a "How did it go?" prompt (D1), venue-confirmed evidence (D2), baby and pregnancy presets (A4).
3. Remove the leftover Firebase build arguments and rename `firebase-client.ts`.
4. Add lightweight, privacy-preserving metrics for the success signals in [PRODUCT.md §3](PRODUCT.md#how-we-would-know-it-worked).
