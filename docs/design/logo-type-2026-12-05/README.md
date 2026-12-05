# Logo type: InclusiWE, 5 December 2026

## Brief

The team drew this logo themselves: a four-quadrant mark, the name, a hairline rule and the tagline "Everyone deserves memories". They like the mark and the layout and asked for one thing, fixing the font.

The original set "Inclusi" in a heavy serif, "WE" in a bold sans and the tagline in a third sans. The name read as two words in two voices, and every edge was raster and soft.

## Directions

Five type directions were set against the rebuilt vector mark and compared side by side (`type-directions.png`):

| | Typeface | Case for it | Why not |
|---|---|---|---|
| A | Atkinson Hyperlegible Next 800 / 500 | Drawn with the Braille Institute for low-vision readers. Its capital I keeps a serif, so the original's serif I survives inside one sans family. | Chosen |
| B | Lexend 600 / 400 | Drawn to reduce visual stress | Rounder and lighter than the mark's heavy blocks. Its I has no serif. |
| C | Fraunces, soft | Keeps the serif the team picked | Still a serif name with a sans "WE", which is the original problem |
| D | Bricolage Grotesque | Ink traps echo the cuts in the mark | Its condensed, quirky shapes say "startup" more than "family" |
| E | Young Serif with Instrument Sans | The original idea, drawn properly | Two families again |

A wins because one family makes InclusiWE read as one word. The serifed capital I carries over the one detail worth keeping from the original. And a typeface built for low-vision readers is the right voice for a product about access needs: the brand does what it says.

## System

- **Typeface:** Atkinson Hyperlegible Next (OFL), weight 800 for the name and 500 for the tagline, no tracking. Every glyph is outlined, so the files need no font.
- **Grid** (mark = 300 units): the name's cap top sits on the top of the inner squares (70) and the tagline's baseline on their base (230). The name, rule and tagline share one left edge (356, a 56-unit gap from the mark) and one width. The tagline is sized so its ink width matches the name, plus 1 unit so the round s optically meets the square E.
- **Rule:** 3 units of ink (light teal on dark), centred between the name's baseline and the tagline's cap height.
- **Signature:** the dot on the i is a saffron square, exactly the stem's width (21.87), flush with the stem, its top level with the l's ascender (64.73), with the mark's corner ratio (52/300). The W and E sit 3 units further right so the square has air. It repeats the one saffron square in the mark.
- **Compact version:** name only, cap height 104, centred on the mark's centre line.
- **Colour:** sampled from the original and kept to five: ink #0B4233, forest #074C37, teal #126F76, saffron #DA8C26, paper #F6F1E5. On dark, "WE" turns light teal #8CCBCD and the mark reverses to paper blocks.
- Tokens are in `brand/tokens.css`. The generator that outlines the type and writes every SVG is in `brand/source/`.

## Verification

- Every alignment above was checked twice: once from the SVG outlines and once from a 2x raster of the shipped file. Both agree to within 0.04 units (`measurements.md`).
- The kit page was captured at 390, 820 and 1440 px. There is no horizontal overflow at 390.
- The favicon was rendered at true 16, 32 and 48 px on light and dark tab strips.

## Critique

### Round 1 (fresh critic, captures in `captures/`)

Design 6.5, Usability 6, Creativity 5, Content 6. Weighted 6.0. No wow moment.

Most wrong note: the saffron dot was 25.03 wide on a 21.87 stem, off-centre and closer to the W than to its own i.

Fixed, biggest first:
1. Dot rebuilt: stem width, flush with the stem, top on the l's ascender, and the i–W gap opened by 3 units. The lockup is now 989.83 wide.
2. Favicon switches to the reverse colours in dark mode (`prefers-color-scheme`), because the forest blocks were 1.61:1 on a dark tab strip.
3. Rule changed from #A3B3A6 (1.95:1) at 2 units to ink at 3 units, and light teal on dark. The original's rule was dark too.
4. Kit page: a fourth guide explains the dot, light teal is listed, guides are drawn in ink instead of a borrowed saffron, weights are named instead of numbered, both type samples are in ink, and every file has a download link plus PNG copies in `logo/png/`.

## Open issues

- No small-size wordmark with looser tracking yet. Gaps near the end of the name are about 1 px at 120 to 160 px wide.
- The one-colour mark drops the inner squares, losing the "one square is different" idea.
- The kit page still has a stock guidelines layout and no motion. The critic's route to a higher score: animate the saffron square from the mark to the i, and show each rule with its evidence, such as contrast ratios and sizes at true scale.
- The app (`BRAND_KIT.md` at the repo root, `src/app/brand-tokens.css`) still uses the old teal brand and Plus Jakarta Sans.
- `measurements.md` records the round-0 lockup. Round 1 changed the dot, the rule and the width (989.83).
