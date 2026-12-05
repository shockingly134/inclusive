# InclusiWE: demo and production notes

Status: script review for the full three-minute film. The 0:30-to-0:40 logo insert has been rendered separately in [the logo output folder](/Users/shananth/Documents/inclusive/brag-output). No app code was edited and no commit was made for this work.

The three-minute edit reserves 30 seconds for the opening, 10 seconds for the logo, 24 seconds for architecture, 107 seconds for the product and engineering demonstration, and 9 seconds for the closing. The 355 spoken words leave space for reactions, cursor actions and reading the result. Timing remains a plan until narration and demo footage are measured.

## Use of Gemini and Google services

The spoken script names the repository's defaults: `gemini-2.5-flash` for cloud tasks and `gemini-2.5-flash-preview-tts` for speech. The `GEMINI_CLOUD_MODEL` environment variable can override the cloud model on a deployment, so check the model the captured run reports before locking narration.

| Component | What the code does | What to show |
| --- | --- | --- |
| Gemini Nano | Parses companion notes and writes the family summary with ONLY_ON_DEVICE. The router requires a verified local inference source. | A synthetic note becoming practical needs, and a local privacy-ledger entry. If Nano is unavailable, show presets or the local summary template honestly. |
| Gemini 2.5 Flash | Default cloud model for grounded venue-source discovery; text, photo and video observations; alternatives; conversational refinement; and review-media extraction. | Public venue material becoming a sourced observation. Use the model name actually reported by the run if it differs. |
| Hybrid inference | Private tasks run on device through Chrome's Prompt API; venue research runs in the cloud through the server's Gemini proxy. Anonymous venue questions prefer local inference and may fall back to cloud. | Show which model handles each job. The third lane is the server's evidence checks and deterministic ranking. Never depict private notes flowing through the anonymous fallback lane. |
| Gemini 2.5 Flash TTS | Default in the speech helper for anonymous venue text. The current results-screen read-aloud includes the family summary and explicitly uses local browser speech instead. | Keep this as an implementation note unless a real anonymous-text TTS path is demonstrated. Do not label the family-summary button as cloud Gemini TTS. |
| Google Search and Maps grounding | Source discovery uses grounded response metadata. URLs written only in generated text are not accepted as discovered sources. | One genuine linked source from the run. |
| Google Places and Routes | Next.js server routes resolve public venue details, photos, nearest station and the MRT walking approach. | Venue identity and approach distance. Do not describe this as a certified step-free route or a complete measured home-to-table journey. |
| IndexedDB | Stores private groups, companions and the privacy ledger in the browser. A deterministic TypeScript merger strips profile identity fields from planning requests. | Names and notes staying on the browser side; only practical aspects and importance tiers leaving that panel. |
| Postgres | Stores venue snapshots, community observations, evidence cache and evaluation history. The code has an in-memory fallback. | A successful review save and reuse of the community-cache count. Confirm durable Postgres before calling this persistent storage in a deployed demo. |
| Cloud Run and Cloud SQL | The Dockerfile and setup guide support these deployment targets. | Use these hosting labels only after the deployed project's configuration is confirmed. The repository alone does not establish where a running deployment is hosted. |

Model defaults come from `src/ai/firebase-client.ts` and `.env.example`. Inference modes and the on-device source check come from `src/ai/model-router.ts`. These establish what the code asks for, not successful calls by a deployment.

The implemented flow is: local companion profiles and optional Nano parsing; identity-free practical requirements; venue discovery and Maps data; extracted observations; server evidence checks and deterministic scoring; results and a local family summary. Find and Rank uses structured venue data and cached observations; Deep Vet adds the richer photo and video investigation.

## Technical merit

The engineering challenge worth explaining is keeping private tasks local while making model observations inspectable and useful for a repeatable score.

The private-task router omits cloud parameters, checks the returned inference source and discards cloud or unverified responses. Missing Nano does not trigger a private-note cloud fallback. The local merger omits names, ages, profile IDs, group IDs, raw notes and personal reasons from the requirement set.

The server independently fetches allowed public source URLs and checks extracted text against the retrieved text. Photo checks validate image references and bounding-box geometry; video checks validate timestamps and modalities and reject the batch if the model flags the wrong venue. Those media checks do not independently prove every visual interpretation. Community submissions are observations that can be reused, not independently audited certifications.

Source files:

- [Private model router](/Users/shananth/Documents/inclusive/src/ai/model-router.ts)
- [Local requirement merger](/Users/shananth/Documents/inclusive/src/core/anonymizer.ts)
- [Evidence checks](/Users/shananth/Documents/inclusive/src/core/evidence-gate.ts)
- [Server evaluation flow](/Users/shananth/Documents/inclusive/src/app/api/evaluate/route.ts)
- [AI tasks and their routing modes](/Users/shananth/Documents/inclusive/src/ai/tasks.ts)

### Automated checks

Ran `npm test` during this review on 5 December 2026. Result: 8 test files passed, 67 tests passed.

The suite checks identity stripping, requirement merging, rejection of cloud or unknown sources for private tasks, a local summary fallback, grounded URL filtering, unsupported quote rejection, media-reference validation, barrier penalties, journey and budget changes, evidence freshness/time matching, practical fixes, deterministic ranking, review storage and cache reuse.

The API and model tests use simulated responses, and the database tests used the in-memory fallback. This is local engineering evidence. A deployed end-to-end run remains to be recorded.

### The matrix and ranking

The "hidden matrix" is a visual explanation of deterministic code, not a trained recommendation model or a separate current screen. Each required aspect is paired with evidence and a critical, essential or preference tier. The tier weights are 5.0, 3.0 and 1.2 respectively. Stay duration and expected weather can raise relevant weights.

Evidence is fused using source trust, observation recency and whether its conditions match the planned visit time. Conflicting observations can remain mixed. Missing evidence remains unknown, and missing essential or critical evidence is penalised.

The exact final calculation is:

```text
combined = 0.55 × venue + 0.25 × journey + 0.10 × budget + 0.10 × evidence
barrier multiplier = max(0.25, 0.45^criticalBarriers × 0.82^essentialBarriers)
final score = round(combined × barrier multiplier)
```

Ranking sorts by final score, then by fewer critical barriers, fewer essential barriers, higher journey score, higher evidence score and venue name. A barrier reduces the score; the code does not automatically remove every venue that has one. Show the four weights on screen and explain their meaning in the voiceover.

Source files: [Scoring](/Users/shananth/Documents/inclusive/src/core/scoring.ts), [ranking](/Users/shananth/Documents/inclusive/src/core/ranking.ts), [fix simulations](/Users/shananth/Documents/inclusive/src/core/fixes.ts).

## Execution on the deployed project

No deployed URL was supplied or established from the repository. The user plans to supply demo footage. This draft specifies that capture; it does not claim that a deployed run has been completed.

Record one continuous core task on the deployed URL: select the story's synthetic profiles, enter one real venue and journey, run Vet a Place, inspect its evidence, apply one offered change, and obtain the updated result. Keep the uncut source recording. The final edit may shorten waiting time with a small "Processing shortened" label.

Then record Find and Rank using the same selected companions and updated journey. Record Community Reviews on the demo environment, save a genuine venue observation, and vet that same place again to demonstrate cache reuse.

Before capture, confirm real model and Maps calls succeed. Configuration flags in `/api/health` alone do not prove those calls work. If Nano is unavailable, the successful fallback is evidence of the privacy boundary, but it is not footage of Nano running. Keep the on-screen indicator truthful.

| Capture | Film time | Finish with visible evidence |
| --- | --- | --- |
| Local parsing and privacy ledger | 0:40 to 1:04 | Verified local source, or the clearly labelled local fallback. |
| Companions and planning inputs | 1:04 to 1:18 | One group, one venue and the chosen travel/time context. |
| Vet result and source inspection | 1:18 to 1:39 | Actual verdict, source quote, photo region, video timestamp and one unknown. |
| Engine explanation | 1:39 to 1:57 | Real aspect labels and statuses, plus the exact four-factor weights. This is an editorial overlay. |
| Apply Fix and Re-Score | 1:57 to 2:15 | Offered change, updated field, previous score, new score and remaining concerns. |
| Find and Rank | 2:15 to 2:28 | Actual alternatives with their reasons and breakdowns. |
| Review and reuse | 2:28 to 2:40 | Save confirmation and increased or reused community evidence on a subsequent check. |
| Local test proof | 2:40 to 2:49 | Rendered interface cards based on the real local test JSON; label simulated failure cases as local tests. |

Keep the same venue identity through the core check and fix. Record actual scores and timestamps before building overlays. The script intentionally contains no invented outcome numbers.

## Wow factor

The memorable product moment is a plan visibly changing after "Apply Fix & Re-Score". The viewer has just met the people affected, so a shorter approach or an evidence-supported visit-time change has a clear human purpose. Show what changed in the inputs alongside the score.

Choose the venue for this sequence by checking its real available evidence. A time change needs observations that distinguish visit windows; an arrival change needs the app to offer a positive projected change. If neither exists, pick a different evidenced example before recording. Never turn an unknown into a positive claim to manufacture the reveal.

The review return adds a second payoff: the next evaluation can reuse a visitor's specific observation. This demonstrates shared usefulness without claiming that the app learns new model weights from reviews.

## Story, motion and tools

The opening shows a group missing information and people choosing to sit an outing out. Film each person at eye level, already preparing to join. Avoid lingering distress shots or a soundtrack that treats them as tragic. The closing keeps their wheelchairs, sensory supports and care needs visible.

Mei's medical dietary needs cannot be verified by the current engine. Its food aspects cover halal and vegetarian options only. She stays in the story, with direct venue confirmation outside the automated score. The app must not appear to certify a prescribed diet. Sara's lighting preference is her individual need. Do not use strobe footage, flashing transitions or sudden loud audio to illustrate it.

The four story frames form a shared plan and then the actual logo. They do not represent incomplete people. Use the current [four-part mark](/Users/shananth/Documents/inclusive/brand/logo/inclusiwe-mark.svg) and [outlined lockup](/Users/shananth/Documents/inclusive/brand/logo/inclusiwe-lockup.svg). The product name is InclusiWE, matching the repo. Use the existing "Everyone deserves memories" tagline.

HyperFrames is the master timeline for the rendered logo insert, and the planned master for the story footage, real demo clips, captions and closing. Explainroo is the planned tool for a narration timing pass and synchronized diagram inserts. Import the approved narration or finished inserts into the master timeline; do not create two competing edits. The logo insert has music and sound effects, with room for the approved narration in the full edit.

Motion direction follows motion-doctrine: carry the same object through a transition when possible, keep the screen's direction consistent, and let a real action cause the next reveal. The camera travels right through the technical explanation, so content exits left and the next content enters from the right while travelling left. Use story-frame-to-logo and evidence-row-to-matrix morphs, plus ordinary hard cuts for the live-action opening. Allow a short pause before the score update. Avoid decorative drifting, flashing, generic glowing AI graphics and repeated transition effects.

For the finished 16:9 edit, target 1920 × 1080 at 30 fps. Use the logo's warm paper, forest, teal and saffron colours from [brand tokens](/Users/shananth/Documents/inclusive/brand/tokens.css), while retaining the real app's existing appearance in footage. Keep captions readable on a phone, avoid covering controls, and show one important action at a time. Duck music beneath speech. At 2:49, return to the original crayon cast for a family photograph; at 2:56, cut to the normal InclusiWE logo. The closing invitation is “Join us in creating memories for everyone! InclusiWE!”

Applied skills: HyperFrames, hyperframes-creative, motion-doctrine, Explainroo, Unslop and Humanizer, with brag and keyframe guidance for the rendered logo insert. Unslop informed the specific visual direction and the removal of generic promotional language; no UI redesign was performed. Humanizer informed the final wording and varied spoken rhythm. The full film remains in text review; the requested logo insert is a separate HyperFrames deliverable.

