# InclusiWE — Brand & Colour Design Kit

**Edition:** Civic-Humanist Singapore Release (`v1.0`)  
**Tokens file:** [`src/app/brand-tokens.css`](src/app/brand-tokens.css)  
**Target domain:** Disability-inclusive whole-journey outing planning in Singapore, grounded in verified multimodal venue evidence and strict on-device privacy.

---

## 1. Brand Positioning & Personality

**InclusiWE** is a calm, warm, civic-humanist planning companion for families, friends, and community groups across Singapore — including power-chair and manual wheelchair users, older adults managing fatigue, neurodivergent and sensory-sensitive people, and people with hearing or low-vision needs.

### Core Brand Pillars
1. **Dignity First — Places Have Barriers, People Do Not:** Every evaluation describes the physical space, lighting, acoustics, or journey path — never the person. Everyone is complete as they are.
2. **Evidence Over Guesswork:** Every verdict shows *what* was verified (structured Maps metadata, verbatim quotes, photo bounding boxes, timestamped video, or community reviews), *when* it was observed (in `Asia/Singapore` SGT), and *what remains unverified*.
3. **Calm Civic Trust (Singapore Context):** Inspired by warm heritage paper, Peranakan civic teal, and botanical emerald — avoiding sterile clinical hospital blues, garish neon "tech" gradients, or pure `#FFFFFF` glare that triggers photophobia and migraines.
4. **Honest On-Device Privacy:** Personal group notes, names, and ages never leave the browser. The visual language cleanly separates local on-device work (`--iw-local` jade + lock/chip icon) from sanitized public cloud research (`--iw-cloud` cobalt + cloud icon).

---

## 2. Voice & Dignity-First Copy Rules

### Tone
- **Clear, grounded, neighbourly:** Write like a thoughtful Singapore friend who checked the MRT lift and the cafe entrance ahead of time.
- **Specific over vague:** State exact facts ("12cm step at main door; level rear entrance via Block B lift") instead of generic labels.
- **No paternalism, no drama:** Never say "unfortunately" about a person's needs, and never declare a venue universally good or bad — report how current evidence aligns with the group's stated needs.

### Strict Banned UI Words Guardrail
The following three words are **strictly banned** in all user-facing UI copy, labels, headings, tooltips, and verdict summaries (enforced programmatically by `src/core/copy-guard.ts`):

| Banned Word | Why It Fails | Use Instead |
| :--- | :--- | :--- |
| **"accessible"** | Treats disability as a binary checkbox and implies one standard fits all. | `step-free`, `usable`, `with grab bars`, `wide aisles`, `verified for [need]` |
| **"safe"** | Over-promises medical/physical guarantees an app cannot certify. | `clear`, `verified`, `confirmed`, `calm`, `well-lit`, `low-glare` |
| **"suitable"** | Sounds clinical and implies judging whether a person "fits" a venue. | `well-matched`, `evidence aligns`, `strong Inclusion Fit`, `workable with tweaks` |

### Writing Checklists
- Always describe **venue & journey properties** ("Evidence flags loud acoustics at dinner peak") rather than **people's limitations** ("Not good for sensitive people").
- Always format dates and timestamps in **`Asia/Singapore` (SGT)** using tabular monospace numerals.
- Always state unknowns honestly ("No recent restroom photo or quote found yet — worth confirming before travelling").

---

## 3. Logo Mark Concept — "Shared Path & Verification"

### Geometric Concept
The **InclusiWE** mark combines three legible civic-humanist forms inside a rounded square tile (`rx="10"` on a `40×40` grid):
1. **Two Companions ("WE"):** Two warm circles of subtly different proportions seated side-by-side — representing intergenerational family, friends, and diverse bodies travelling together.
2. **One Continuous Step-Free Path:** A smooth, unbroken ascending arc sweeping beneath both figures — symbolizing whole-journey continuity from MRT/drop-off to table with zero abrupt steps.
3. **Grounded Verification Tick:** The right terminus of the path lifts cleanly into a crisp checkmark — distinguishing InclusiWE as *evidence-verified* planning rather than unverified opinion.

### Primary Mark SVG (`40×40` Master Grid)
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40" role="img" aria-label="InclusiWE logo">
  <!-- Rounded civic tile in Peranakan Teal (--iw-brand) -->
  <rect x="2" y="2" width="36" height="36" rx="10" fill="#0B5D66" />
  <!-- Two companions (varied scale, warm inclusive pairing) -->
  <circle cx="14.5" cy="14" r="3.4" fill="#FFFEFB" />
  <circle cx="24" cy="15.2" r="2.6" fill="#E3F2F3" />
  <!-- Continuous step-free journey path rising into a verification check -->
  <path
    d="M8.5 25.5 C12.5 21.5, 17.5 21.5, 20.5 24.5 L24 28 L31.5 19"
    fill="none"
    stroke="#FFFEFB"
    stroke-width="3.2"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
</svg>
```

### Usage & Clear Space
- **Minimum size:** `24×24px` for UI headers; `16×16px` simplified favicon (keep `stroke-width="3.6"`).
- **Clear space:** Maintain at least `0.25×` tile width (`10px` at `40px` height) around the mark before the wordmark.
- **Wordmark lockup:** Set **Inclusi** in `Newsreader` 600 (`--iw-ink` `#1A1917`) and **WE** in `Plus Jakarta Sans` 700 (`--iw-brand` `#0B5D66`, subtle `+0.02em` tracking) so the collective "WE" anchors the brand visually without sacrificing legibility at large text sizes.
- **Monochrome fallback:** Replace `#0B5D66` with `#1A1917` and `#E3F2F3` with `#FFFEFB` for print/high-contrast forced-colours modes.

---

## 4. Typography Pairing

| Role | Font Family | Weights | CSS Variable | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **UI & Body** | **Plus Jakarta Sans** | 400, 500, 600, 700 | `--iw-font-sans` | Body copy, buttons, chips, form inputs, navigation, checklist items. Open apertures and generous x-height aid low-vision reading. |
| **Editorial Headings** | **Newsreader** | 500, 600, 700 | `--iw-font-serif` | Page titles, venue names, verdict headlines, calm civic warmth. Never used below `18px`. |
| **Data & Verification** | **JetBrains Mono** | 500, 600 | `--iw-font-mono` | Inclusion Fit scores (`0–100`), SGT timestamps (`12:04 SGT`), walking distances (`180 m`), bounding-box ratios, privacy hashes. Always set `font-variant-numeric: tabular-nums;`. |

### Type Scale & Accessibility Floors
- **Base body size:** `16px` (`100%`), line-height `1.55`. Under `html.large-text`, root scales to `118%` (`18.88px` base) with zero overlapping containers.
- **Minimum readable label size:** Never drop below `13px` (`0.8125rem`) even for timestamps or micro-badges.
- **Line length:** Cap narrative prose (verdicts, review notes, fixes) at `65ch` to reduce visual tracking fatigue for neurodivergent and low-vision readers.

---

## 5. Colour System & Measurement Audit

**Use-case route:** Web App + Civic Brand Palette (high-stakes legibility for low vision, photophobia/migraines, neurodivergent sensory load, and colour-vision deficiency).

### 5.1 60–30–10 Area Balance & Temperature Harmony
- **60% Canvas & Surfaces (`#F9F6F0`, `#FFFEFB`, `#F1ECE2`, `#D5CEC0`):** Warm low-glare paper anchored strictly along a single warm neutral hue axis (`OKLCH H = 84.6°`, chroma `0.004–0.024`). By stepping the main viewport canvas down from pure `#FFFFFF` (`L=1.000`) to `#F9F6F0` (`L=0.974`), we soften harsh screen halation for migraine and photosensitive users while preserving crisp card elevation.
- **30% Ink & Structure (`#1A1917`, `#403E3A`, `#5C5953`):** Warm inkstone graphite on the **exact same `84.6°` hue axis** (`C = 0.004–0.010`), eliminating cool-steel-vs-warm-paper neutral clash.
- **10% Brand & Semantic Accents:** Controlled saturation (`C = 0.072–0.167` for foregrounds, `C = 0.004–0.030` for soft badge fills) so status chips never shout over reading content. All 7 soft badge tints share a unified lightness band (`L = 0.949–0.962`) for calm visual rhythm.

### 5.2 Complete Token Table (Hex, OKLCH, Measured WCAG 2.1 Contrast)

#### Canvas & Surfaces (60%)
| Token | Hex | OKLCH | vs Canvas (`#F9F6F0`) | vs Card (`#FFFEFB`) | Role |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `--iw-canvas` | `#F9F6F0` | `oklch(0.974 0.009 84.6)` | `1.00:1` | `1.07:1` | Warm low-glare page paper |
| `--iw-surface` | `#FFFEFB` | `oklch(0.997 0.004 91.4)` | `1.07:1` | `1.00:1` | Elevated card surface |
| `--iw-surface-alt` | `#F1ECE2` | `oklch(0.944 0.014 84.6)` | `1.09:1` | `1.17:1` | Warm recessed panel / input well |
| `--iw-border` | `#D5CEC0` | `oklch(0.853 0.021 84.6)` | `1.45:1` | `1.55:1` | Crisp `1.5px` structural card divider |
| `--iw-border-strong` | `#857D6E` | `oklch(0.592 0.024 83.2)` | **`3.78:1` (AA-UI)** | **`4.04:1` (AA-UI)** | Interactive input / checkbox borders (WCAG 1.4.11 >= 3:1) |

#### Calm Mode Low-Glare Override (`html.calm-mode`)
Attenuates overall viewport luminance for migraine, photophobia, and visual sensory relief while preserving AAA primary contrast:
| Token (in `html.calm-mode`) | Hex | OKLCH | `--iw-ink` Contrast | `--iw-ink-muted` Contrast |
| :--- | :--- | :--- | :---: | :---: |
| `--iw-canvas` | `#F1ECE2` | `oklch(0.944 0.014 84.6)` | **`14.92:1` (AAA)** | **`5.93:1` (AA+)** |
| `--iw-surface` | `#F8F5EE` | `oklch(0.971 0.010 87.5)` | **`16.13:1` (AAA)** | **`6.41:1` (AA+)** |
| `--iw-surface-alt` | `#E7E0D3` | `oklch(0.909 0.019 83.1)` | **`13.39:1` (AAA)** | **`5.32:1` (AA+)** |

#### Ink & Structure (30%)
| Token | Hex | OKLCH | vs Canvas (`#F9F6F0`) | vs Card (`#FFFEFB`) | vs Alt (`#F1ECE2`) | WCAG Grade |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| `--iw-ink` | `#1A1917` | `oklch(0.214 0.004 84.6)` | **`16.29:1`** | **`17.42:1`** | **`14.92:1`** | **AAA** |
| `--iw-ink-secondary` | `#403E3A` | `oklch(0.364 0.007 84.6)` | **`9.89:1`** | **`10.58:1`** | **`9.06:1`** | **AAA** |
| `--iw-ink-muted` | `#5C5953` | `oklch(0.465 0.010 84.6)` | **`6.47:1`** | **`6.92:1`** | **`5.93:1`** | **AA+** |
| `--iw-ink-inverse` | `#FFFEFB` | `oklch(0.997 0.004 91.4)` | — | — | — | Inverse text on filled controls |

#### Brand Accent & Semantic Status Tokens (10%)
| Token | Hex | OKLCH | vs Canvas | vs Card | Paired Contrast | WCAG Grade |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| `--iw-brand` | `#0B5D66` | `oklch(0.438 0.072 206.8)` | `7.02:1` | `7.51:1` | `7.51:1` (`--iw-brand-ink` on fill) / `6.59:1` (on `--iw-brand-soft`) | **AAA / AA+** |
| `--iw-brand-hover` | `#084A52` | `oklch(0.375 0.061 207.8)` | `9.22:1` | `9.86:1` | `9.86:1` (`--iw-brand-ink` on fill) | **AAA** |
| `--iw-brand-ink` | `#FFFEFB` | `oklch(0.997 0.004 91.4)` | — | — | `7.51:1` on `--iw-brand` | **AAA** |
| `--iw-brand-soft` | `#E3F2F3` | `oklch(0.950 0.016 201.7)` | `1.07:1` | `1.14:1` | Soft brand tint | Surface |
| `--iw-brand-border` | `#76B5BC` | `oklch(0.733 0.065 204.7)` | `2.14:1` | `2.29:1` | Brand callout outline | Decorative |
| `--iw-ok` | `#0E6844` | `oklch(0.459 0.099 160.0)` | `6.32:1` | `6.76:1` | `5.99:1` on `--iw-ok-soft` / `6.76:1` inverse fill | **AA+** |
| `--iw-ok-ink` | `#094E33` | `oklch(0.376 0.080 160.7)` | `9.06:1` | `9.69:1` | **`8.58:1`** on `--iw-ok-soft` | **AAA** |
| `--iw-ok-soft` | `#E4F4EC` | `oklch(0.953 0.020 164.6)` | `1.06:1` | `1.13:1` | Verified badge surface | Surface |
| `--iw-ok-border` | `#76BE9F` | `oklch(0.745 0.086 165.1)` | `2.02:1` | `2.16:1` | Solid border | Pairing |
| `--iw-warn` | `#8A5200` | `oklch(0.492 0.110 66.0)` | `5.92:1` | `6.33:1` | `5.73:1` on `--iw-warn-soft` / `6.33:1` inverse fill | **AA+** |
| `--iw-warn-ink` | `#6E4100` | `oklch(0.420 0.093 66.8)` | `8.05:1` | `8.61:1` | **`7.79:1`** on `--iw-warn-soft` | **AAA** |
| `--iw-warn-soft` | `#FBF2DC` | `oklch(0.962 0.030 88.4)` | `1.03:1` | `1.11:1` | Caution badge surface | Surface |
| `--iw-warn-border` | `#D6AA5B` | `oklch(0.762 0.110 80.5)` | `1.99:1` | `2.13:1` | Dashed border | Pairing |
| `--iw-danger` | `#9E1824` | `oklch(0.452 0.167 23.4)` | `7.46:1` | `7.98:1` | `6.89:1` on `--iw-danger-soft` / `7.98:1` inverse fill | **AAA / AA+** |
| `--iw-danger-ink` | `#80121C` | `oklch(0.389 0.143 23.3)` | `9.63:1` | `10.30:1` | **`8.90:1`** on `--iw-danger-soft` | **AAA** |
| `--iw-danger-soft` | `#FCE9EA` | `oklch(0.949 0.021 13.9)` | `1.08:1` | `1.16:1` | Blocker badge surface | Surface |
| `--iw-danger-border` | `#DF8B92` | `oklch(0.725 0.103 14.5)` | `2.36:1` | `2.53:1` | Heavy left-bar / 2px border | Pairing |
| `--iw-unknown` | `#4A525B` | `oklch(0.435 0.018 251.4)` | `7.35:1` | `7.86:1` | `6.86:1` on `--iw-unknown-soft` | **AAA / AA+** |
| `--iw-unknown-ink` | `#3A4149` | `oklch(0.372 0.017 251.8)` | `9.58:1` | `10.25:1` | **`8.95:1`** on `--iw-unknown-soft` | **AAA** |
| `--iw-unknown-soft` | `#ECEFF1` | `oklch(0.950 0.004 236.5)` | `1.07:1` | `1.15:1` | Unverified badge surface | Surface |
| `--iw-unknown-border` | `#A5AEB8` | `oklch(0.747 0.018 250.9)` | `2.08:1` | `2.23:1` | Dotted border | Pairing |
| `--iw-local` | `#0B6249` | `oklch(0.442 0.087 167.2)` | `6.81:1` | `7.29:1` | `6.41:1` on `--iw-local-soft` | **AA+ / AAA** |
| `--iw-local-soft` | `#E3F3ED` | `oklch(0.951 0.019 171.5)` | `1.06:1` | `1.14:1` | On-device privacy pill tint | Surface |
| `--iw-local-border` | `#70B8A0` | `oklch(0.728 0.081 170.7)` | `2.15:1` | `2.30:1` | On-device pill border | Pairing |
| `--iw-cloud` | `#1D469E` | `oklch(0.421 0.151 262.8)` | `8.04:1` | `8.60:1` | **`7.49:1`** on `--iw-cloud-soft` | **AAA** |
| `--iw-cloud-soft` | `#E7EFFC` | `oklch(0.950 0.020 260.2)` | `1.07:1` | `1.15:1` | Cloud research pill tint | Surface |
| `--iw-cloud-border` | `#86A7DF` | `oklch(0.725 0.090 260.8)` | `2.26:1` | `2.42:1` | Cloud pill border | Pairing |
| `--iw-focus` | `#0B5D66` | `oklch(0.438 0.072 206.8)` | **`7.02:1`** | **`7.51:1`** | `3px solid` keyboard focus ring (`2px` offset) | **AAA** |

> **Tip for UI badges:** Use `--iw-*-ink` (e.g. `--iw-ok-ink`, `--iw-warn-ink`, `--iw-danger-ink`, `--iw-unknown-ink`) for small badge text on `--iw-*-soft` backgrounds to achieve **>= 7.79:1 AAA** across every single status pill!

### 5.3 Hue-Wheel Separation Audit (Distinct Chromatic Roles)
Every distinct functional hue maintains a **>= 42.6° gap** around the OKLCH wheel so users never confuse brand actions, cloud tags, or status levels:
- `--iw-danger` (`23.4°`) → `--iw-warn` (`66.0°`): **`42.6°` gap**
- `--iw-warn` (`66.0°`) → `--iw-ok` (`160.0°`): **`94.0°` gap**
- `--iw-ok` (`160.0°`) → `--iw-brand` (`206.8°`): **`46.8°` gap**
- `--iw-brand` (`206.8°`) → `--iw-cloud` (`262.8°`): **`56.0°` gap**
- `--iw-cloud` (`262.8°`) → `--iw-danger` (`23.4°`): **`120.6°` gap**

*(Note: `--iw-local` at `167.2°` is intentionally an analogous trust-family sibling of `--iw-ok` at `160.0°`, always differentiated by its Lock/CPU icon and `"On-Device"` text label.)*

---

## 6. Colour-Vision Deficiency (CVD) & Multi-Channel Encoding Rule

We simulated our 4 semantic status tokens (`--iw-ok`, `--iw-warn`, `--iw-danger`, `--iw-unknown`) under full-severity (`1.0`) Machado/Viénot linear-sRGB matrices for **Protanopia**, **Deuteranopia**, and **Tritanopia**:

| Pair | Protanopia `ΔE_OK` | Deuteranopia `ΔE_OK` | Tritanopia `ΔE_OK` | Design Takeaway |
| :--- | :---: | :---: | :---: | :--- |
| `ok` vs `warn` | `0.058` | `0.087` | `0.195` | Close in protanopia → **never rely on colour alone** |
| `ok` vs `danger` | `0.123` | `0.053` | `0.271` | Close in deuteranopia → **mandatory icon + label** |
| `warn` vs `danger` | `0.107` | `0.042` | `0.083` | Closest pair in deuteranopia → **border pattern + icon** |
| `ok` vs `unknown` | `0.076` | `0.052` | `0.071` | Similar lightness → **dotted border + `?` icon** |

### Mandatory 4-Channel Status Contract
**Rule:** InclusiWE NEVER conveys status by hue alone. Every status chip, aspect row, and verdict banner MUST combine all four channels:

| Status / Verdict | Colour Pair | Distinct Icon (`lucide-react`) | Explicit Text Label | Border / Structural Pattern |
| :--- | :--- | :--- | :--- | :--- |
| **Evidence Matches** | `--iw-ok-ink` on `--iw-ok-soft` | `CheckCircle2` (solid circle + check) | `Evidence Matches` / `Confirmed` | `1.5px solid var(--iw-ok-border)` |
| **Workable with Tweaks** | `--iw-warn-ink` on `--iw-warn-soft` | `AlertTriangle` (triangle) | `Workable with Tweaks` / `Caution` | `1.5px dashed var(--iw-warn-border)` |
| **Evidence Flags Blockers** | `--iw-danger-ink` on `--iw-danger-soft` | `OctagonAlert` / `XCircle` (octagon) | `Barrier Flagged` / `Blocker` | `2px solid var(--iw-danger-border)` + `4px` left accent bar |
| **Insufficient / Unknown** | `--iw-unknown-ink` on `--iw-unknown-soft` | `HelpCircle` (question mark) | `Unverified` / `Needs Check` | `1.5px dotted var(--iw-unknown-border)` |
| **On-Device Private** | `--iw-local` on `--iw-local-soft` | `Lock` or `Cpu` | `On-Device Only` | `1.5px solid var(--iw-local-border)` |
| **Cloud Public Research** | `--iw-cloud` on `--iw-cloud-soft` | `Cloud` | `Cloud (Public Data)` | `1.5px solid var(--iw-cloud-border)` |

---

## 7. Photo Bounding-Box Overlay Palette

Venue photographs (Singapore hawker centres, kopitiams, malls, sheltered walkways) contain wildly unpredictable backgrounds: dark timber, bright tiled floors, neon menus, and tropical sunlight. Standard coloured rectangles vanish over busy photos.

### Dual-Ring Halo Architecture
Every bounding box (`[ymin, xmin, ymax, xmax]` in `0..1000` normalized coordinates) MUST render with:
1. **Outer opaque dark halo:** `2px` shadow/stroke in `--iw-bbox-halo` (`#0E1115`, `92%–100%` opacity) so the box pops off bright sun-drenched concrete or white tiles.
2. **Inner high-luminance vivid stroke:** `2.5px` stroke calibrated for **`>= 7.6:1` AAA** against `--iw-bbox-halo`, plus distinct dash pattern for CVD users.
3. **Solid label pill:** Anchored to the top-left corner of the box in `--iw-bbox-label-bg` (`#111519`) with `--iw-bbox-label-fg` (`#FFFEFB`, **`18.18:1` AAA**) plus a matching colour dot and icon.

| Overlay Token | Hex | OKLCH | Contrast vs Halo (`#0E1115`) | Stroke Style | Meaning |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `--iw-bbox-halo` | `#0E1115` | `oklch(0.176 0.010 255.6)` | — | `2px` outer dark outline | Universal backdrop separator |
| `--iw-bbox-ok` | `#34D399` | `oklch(0.773 0.153 163.2)` | **`9.84:1` (AAA)** | `2.5px solid` | Verified positive feature (ramp, wide aisle, grab bar, quiet booth) |
| `--iw-bbox-warn` | `#FBBF24` | `oklch(0.837 0.164 84.4)` | **`11.34:1` (AAA)** | `2.5px dashed (6 3)` | Partial / conditional feature (tight turn, partial shelter, steep lip) |
| `--iw-bbox-danger` | `#FF7A8F` | `oklch(0.739 0.162 12.1)` | **`7.60:1` (AAA)** | `2.5px solid` + corner ticks | Flagged barrier (entrance steps, blocked corridor, strobe light) |
| `--iw-bbox-info` | `#38BDF8` | `oklch(0.754 0.139 232.7)` | **`8.83:1` (AAA)** | `2.5px dotted (2 3)` | Neutral landmark / alternate entrance / signage reference |
| `--iw-bbox-label-bg` | `#111519` | `oklch(0.193 0.010 248.4)` | — | Pill fill (`px-2 py-0.5`) | High-contrast label chip |
| `--iw-bbox-label-fg` | `#FFFEFB` | `oklch(0.997 0.004 91.4)` | **`18.18:1` (AAA)** vs label-bg | `12px–13px` semibold sans | Crisp tag caption over any photo |

---

## 8. Integration Guide for UI Workers

1. **`@ui-shell` (`src/app/globals.css` & `src/app/layout.tsx`):**
   - Import `@import "./brand-tokens.css";` at the top of `src/app/globals.css` (right after `@import "tailwindcss";`) and map Tailwind `@theme inline` tokens directly to `var(--iw-*)`.
   - Load `JetBrains_Mono` (`--font-jetbrains-mono`, weights `500`, `600`) alongside `Plus_Jakarta_Sans` and `Newsreader` in `src/app/layout.tsx`.
   - Keep `:focus-visible { outline: 3px solid var(--iw-focus); outline-offset: var(--iw-focus-offset); }` globally.
2. **`@ui-vet-rank` (Venue Cards, Score Breakdown, Photo Bounding-Box Viewer):**
   - Use `--iw-brand` (`#0B5D66`) for primary CTAs, active tabs, and focus outlines — reserve `--iw-ok` (`#0E6844`) exclusively for *verified positive evidence* so actions and verdicts never collide visually.
   - Use `--iw-*-ink` over `--iw-*-soft` on all status pills and enforce the 4-channel CVD table in Section 6.
   - Use the `--iw-bbox-*` dual-ring overlay tokens in Section 7 for every photo claim box.
