# InclusiWE: product

Status as of 5 December 2026. This document covers why InclusiWE exists, who it serves, what they need, and which user stories the code delivers today. How it works is in [ARCHITECTURE.md](ARCHITECTURE.md); how it was built and tested is in [SDLC.md](SDLC.md).

## 1. The one-line version

A planner types "Ah Ma uses a wheelchair and gets tired standing, Ethan is autistic and finds loud places hard". InclusiWE reads the restaurant's public evidence (its Maps listing, website, photos, reviews and videos), checks each claim, and answers with a score, the concerns behind it and their sources. It then offers the smallest change that fixes the plan, such as an earlier time, a taxi instead of the MRT walk, or a question to send the venue first.

## 2. The problem

Families in Singapore plan outings around the person with the most needs, but that information is scattered and rarely written for them. Whether a place has steps, how loud it gets, how far the walk is from the MRT, whether there is a seat with a back or a toilet nearby: these sit across a Maps listing, a few photos, an old review and someone's video. Parents research by hand, often the night before, and still find out at the door.

The cost is a cancelled outing, a meltdown, an exhausted grandparent, or a family member who stops being invited. The opening of our submission film shows four of these moments: a grandmother whose wheelchair can't manage the steps, a boy worried about noise, a mother who can't tell what she can eat, and a friend who gets migraines from flashing lights. Each asks one practical question, and nobody can answer it.

### Who does the planning

The user is the **planner**: usually a parent, sometimes an adult child planning for their own parents, sometimes a friend. The people with needs are often **not app users**: grandparents, young children, a family member with a disability. So InclusiWE lets the planner describe companions, rather than asking each person to fill in their own limits.

## 3. Impact and aims

InclusiWE aims to make one outing work, and then to make the next one easier for everyone.

```text
Individual   one outing that works      → the grandparent, the autistic child or the wheelchair user is included
Family       repeated success           → confidence to try new places, a wider social life
Community    every check and review     → dated evidence that improves the next family's check
Venues       specific, repeated gaps    → cheap targeted fixes (a portable ramp, a quiet hour)
Policy       anonymised demand          → evidence for where access investment helps most
```

The first step has to work on day one without community data, which is why InclusiWE researches public sources itself instead of waiting for contributions. The first three levels are built; the venue and policy levels are future work (section 7).

Context: Singapore's population is ageing quickly, and the Enabling Masterplan 2030 sets the inclusion of persons with disabilities as a national goal. Check the latest official figures before quoting numbers.

### How we would know it worked

| Signal | Measured by |
| --- | --- |
| Fewer surprises at the door | Community reviews that confirm the verdict for the planned time |
| Outings survive a failed check | Share of checks where an applied fix raises the score above the planner's bar |
| Unknowns get resolved | Venue questions copied, and later reviews answering the same aspect |
| Private data stays private | Privacy ledger entries: zero private tasks with a cloud inference source |

These are the measures we would track in a pilot. The beta has no analytics, so none of them has been measured yet.

## 4. Needs analysis

Each row lists who is affected, what goes wrong today, how families cope now, what failure costs, what InclusiWE changes, and the aspects that cover it in the engine ([`src/core/types.ts`](../src/core/types.ts)).

| Family type | Typical needs | What goes wrong today | Current workaround | Cost of failure | What InclusiWE changes | Engine aspects |
| --- | --- | --- | --- | --- | --- | --- |
| **Sandwich family**: parents, children and a grandparent | Short walks, seats with backs, toilet nearby, not late | One place can't suit a 4-year-old and a 78-year-old; nobody checks the MRT walk | Default to the same two malls; the grandparent stays home | Grandparent isolation, parent guilt | Checks the venue and the station approach for both ends of the age range; suggests time and transport changes | `seating`, `toilet_any`, `building_lift`, `station_lift`, `walk_shelter`, `queue` |
| **Child with autism or developmental needs** | Low noise, few crowds, a quiet corner, short queues | Loud at the planned time; a long queue triggers distress | Call ahead, go off-peak, leave early | A meltdown in public; the family stops going out | Noise and crowd evidence matched to the visit time; time-shift fixes; venue questions | `noise`, `crowding`, `quiet_corner`, `queue` |
| **Wheelchair user** | Step-free entrance, accessible toilet, lift from the MRT, space inside | "Accessible" listings that mean one step; the lift is at the other exit | Phone the venue, scout in person, stick to large malls | Turned away at the door | Evidence-backed entrance checks; alternate entrance and transport fixes | `entrance_steps`, `ramp`, `alt_entrance`, `toilet_accessible`, `aisle_space`, `station_lift` |
| **Older adult with frailty or dementia** | Calm, short, seating, toilet close, daytime | Too long, too noisy, confusing | Short visits to familiar places only | Distress, falls, carer exhaustion | Duration and stamina effects in scoring; quiet visit times | `seating`, `noise`, `crowding`, `toilet_any` |
| **Family with a baby or toddler** | Pram access, lift, changing room, nursing room | Stairs at the entrance, no changing table | Carry the pram; change on a bench | Stress; leaving early | Step and lift evidence; baby-room evidence | `entrance_steps`, `building_lift`, `baby_changing`, `nursing_room` |
| **Deaf or hard-of-hearing member** | Low background noise, good lighting | Can't follow conversation over music | Pick quiet cafés from memory | Left out of their own family meal | Noise-by-time evidence; quiet corner and lighting checks | `noise`, `quiet_corner`, `lighting_level` |
| **Blind or low-vision member** | Step-free route, good lighting | Unfamiliar steps and layouts | Go only where someone has been | Dependence; falls | Step and lighting evidence; read-aloud results | `entrance_steps`, `lighting_level` |
| **Light-sensitive member** (migraine, photosensitivity) | No flashing or strobe lighting | Party lights or screens at the venue | Decline the invitation | Pain; missing the event | Flashing-light evidence from photos and video | `lighting_flashing`, `lighting_level` |
| **Pregnancy, chronic illness, recovery** | Shade, air-conditioning, short walks, seating | Singapore heat on an uncovered walk | Taxi everywhere or skip it | Heat exhaustion, fatigue | Shelter and indoor checks; transport fixes | `walk_shelter`, `indoor`, `aircon`, `seating`, `parking_dropoff` |
| **Dietary or faith needs** (secondary) | Halal, vegetarian | Food most can eat but not all | Pick a food court | Someone eats nothing | Halal and vegetarian evidence, never certification | `food_halal`, `food_vegetarian` |

What the engine deliberately does not cover: medical or prescribed diets (Mei's case in the film needs direct confirmation with the venue), and diagnoses of any kind. InclusiWE stores needs such as "no steps at the entrance", never conditions.

### Jobs to be done

1. When I'm planning an outing, I want to know whether the place works for everyone coming, so we don't find out at the door.
2. When a place doesn't work, I want the smallest change that fixes it, so I don't have to restart the plan.
3. When I describe my mother's needs, I want them kept private and treated with respect, so planning doesn't feel like filing a medical report.
4. When the evidence is unclear, I want to know exactly what to ask the venue, so one message settles it.

### Why existing tools don't solve it

Crowd-sourced access maps rely on tags and ratings of uneven quality and coverage. Sensory maps cover noise only. Single-purpose checkers cover entrances or pavements for one kind of need. Singapore's own building ratings and barrier-free routes cover parts of the journey. None takes a **group** with several different needs, reads **all** public evidence including photos and video, checks it against the **planned time**, and proposes **fixes**.

## 5. Personas

- **Mei, 41, mum of two, daughter of Ah Ma (78).** Plans most weekend outings. Ah Ma uses a wheelchair. Her son Ethan, 9, is autistic and sensitive to noise.
- **Rahul, 36, dad.** His daughter Anya, 7, uses a wheelchair. He plans birthday lunches and trips to attractions.
- **Siti, 29, new mum.** Baby Aqil, 5 months, and her father, who has a heart condition. She needs pram access, a nursing room and shade.
- **Daniel, 52, caregiver.** His father has early dementia. He wants calm, short, familiar-feeling outings.
- **Priya, 27, friend organiser.** Her friend Sara gets migraines from flashing lights, and the group keeps choosing loud bars with party lighting.

## 6. User stories and their status

**Built**: in the code and covered by the app flow. **Partial**: part of the story is built; the gap is stated. **Planned**: not built.

### Epic A: Describe who is coming

| ID | Story | Status | Where |
| --- | --- | --- | --- |
| A1 | As Mei, I want to describe Ah Ma in my own words ("uses a wheelchair, gets tired standing, hates loud places"), so I don't have to fill in a medical form. | Built | Family tab; `parseMemberNoteOnDevice` (Gemini Nano, on device) |
| A2 | As Mei, I want to save Ah Ma and Ethan as companions and reuse them, so I describe them once. | Built | Family tab; IndexedDB |
| A3 | As Rahul, I want to mark each need as critical, must or prefer, so one missing nice-to-have doesn't rule out a good place. | Built | Requirement tiers in `src/core/types.ts`, weights in `scoring.ts` |
| A4 | As Siti, I want presets to start from, so I'm done in seconds. | Partial | Four presets (wheelchair, older adult fatigue, sensory and neurodivergent, hearing and low vision). No baby or pregnancy preset yet |
| A5 | As Daniel, I want to speak the description instead of typing, so I can do it while caring for my father. | Built | Voice input through the Web Speech API in the Family tab and companion drawer |
| A6 | As a companion who later joins, I want to see and edit what was said about me, so I stay in control. | Planned | Needs accounts and sharing |

### Epic B: Check a place

| ID | Story | Status | Where |
| --- | --- | --- | --- |
| B1 | As Mei, I want to search a place or paste a Maps link, pick who is coming and when, and check it. | Built | Plans tab, `JourneyForm`; `/api/places/search`, `/api/places/snapshot` |
| B2 | As Mei, I want concerns ranked by seriousness, each with its evidence (quote, photo, video timestamp, date), so I can judge for myself. | Built | `ResultsDashboard`, `PhotoEvidenceViewer`, `VideoEvidenceCard`; evidence gate |
| B3 | As Rahul, I want the whole journey checked, so the lift isn't at the wrong exit. | Partial | Nearest station and walking approach from the Routes API, plus station-lift evidence. Not a full home-to-table route |
| B4 | As Siti, I want to know whether the walk is sheltered and the venue air-conditioned. | Partial | `walk_shelter`, `indoor` and `aircon` aspects. Minutes of sun on the route are not computed |
| B5 | As Mei, I want the check to use the planned time, so "loud after 8pm" doesn't count against a 5pm lunch. | Built | Time matching in evidence fusion (`scoring.ts`) |
| B6 | As Daniel, I want results read aloud and shown in large text, so I can use it with my father beside me. | Built | Accessibility toolbar: Read aloud, Large Text, Calm Mode |
| B7 | As Priya, I want to check a group plan from a group chat app the same way. | Planned | Integration not built |

### Epic C: Make it work

| ID | Story | Status | Where |
| --- | --- | --- | --- |
| C1 | As Mei, when a place doesn't work, I want the smallest change that fixes it (time, transport, entrance, a request), so the family's choice survives. | Built | `generatePracticalFixes` in `src/core/fixes.ts`; Apply Fix & Re-Score |
| C2 | As Rahul, when no change works, I want nearby alternatives of the same kind, already checked. | Built | `suggestSingaporeAlternatives` (Gemini with Maps grounding); `/api/rank` |
| C3 | As Mei, I want a ready-to-send question for every unknown that matters. | Built | `generateVenueQuestions` (prefers on device); copy button |
| C4 | As Siti, I want a split-plan suggestion when one part doesn't fit. | Planned | Not in the fix catalogue |
| C5 | As Priya, I want to send the fix to my group to vote on. | Planned | Integration not built |
| C6 | As Mei, I want to adjust the plan by saying what changed ("we'll take a taxi"), so I don't refill the form. | Built | `RefinementChat`; `parseConversationalRefinement` (text or audio, anonymous) |

### Epic D: Learn and share

| ID | Story | Status | Where |
| --- | --- | --- | --- |
| D1 | As Mei, after the outing, I want to record how it went, so the next family benefits. | Partial | Reviews tab saves dated observations, which later checks reuse. No automatic "How did it go?" prompt yet |
| D2 | As Rahul, when the venue answers my question, I want to record that as dated evidence. | Partial | Can be saved as a community observation; not marked as venue-confirmed |
| D3 | As a venue owner, I want to see the specific gaps families report, so I can fix them. | Planned | |
| D4 | As a public agency or mall operator, I want anonymised demand data, so investment goes where it helps. | Planned | |

### Epic E: Trust and privacy

| ID | Story | Status | Where |
| --- | --- | --- | --- |
| E1 | As Mei, I want to see exactly what left my device for every check. | Built | Privacy ledger, "What Left Your Device" |
| E2 | As Mei, I want companion details never shown to anyone else, only the verdict. | Built for this app | Companions live only in IndexedDB; sharing with others is not built |
| E3 | As any user, I want the app never to call a place "accessible" or "safe", only what the evidence shows and when it was found. | Built | `src/core/copy-guard.ts` |
| E4 | As Mei, I want private descriptions to stay on my device even when on-device AI isn't available. | Built | Fail-closed router; preset and template fallbacks |

## 7. Product principles

1. **Evidence or unknown.** Every claim cites a quote, a photo region or a timestamp. No evidence means unknown.
2. **Places, not people.** Concerns describe the venue ("3 steps at the entrance"), never the person.
3. **Needs, not diagnoses.** Store "no steps at the entrance", never a condition.
4. **Private by default.** Descriptions of people are processed on the device. The cloud sees only an anonymous requirement set.
5. **Smallest change first.** Tweak the plan before replacing it.
6. **People decide.** InclusiWE never books, changes a plan or contacts a venue by itself.
7. **Accessible itself.** Voice input, read-aloud, large text, calm mode, readable contrast.

## 8. Scope

In scope for the beta: Singapore venues, the planner flow above, community observations, Cloud Run hosting.

Next, in order: a "How did it go?" prompt after the planned date (D1), venue-confirmed evidence (D2), baby and pregnancy presets (A4), split plans (C4), then sharing and group integration (A6, B7, C5). Venue and agency dashboards (D3, D4) come only after there is enough real data to aggregate responsibly.
