# Measurements: InclusiWE lockup type, 5 December 2026

Units are the logo's own. The mark is a 300-unit square, and every other value is in the same units.

"Geometry" is the exact outline box, read from the shipped SVG with `getBBox`. "Pixels" is the same edge found in a 2x raster of the shipped file, using the point where antialiased coverage crosses the edge.

## Lockup (`logo/inclusiwe-lockup.svg`, 986.83 × 300)

| Check | Target | Geometry | Pixels |
|---|---|---|---|
| Cap top of I, W and E | 70, the top of the inner squares | 70, 70, 70 | 70, 70 (I, E) |
| Wordmark baseline (I, E) | 158 (70 + cap 88) | 158, 158 | 158 (I) |
| Left edge: I serif, rule, tagline E | 356 (mark + 56) | 356, 356, 356 | 356 (rule, tagline E) |
| Right edge: wordmark, rule | equal | 985.83, 985.83 | 985.87 (E) |
| Right edge: tagline | wordmark + 1, so the round s overshoots the square E | 986.84 | n/a |
| Tagline baseline (E) | 230, the base of the inner squares | 230 | 230 |
| Rule | 2 units, centred between the name's baseline and the tagline's cap height | 176.98 to 178.98, gaps 18.98 above and 18.99 below | 176.98 to 178.98 |
| Saffron tittle | square of stem width, corner radius 52/300 of its side, on the font's own dot centre | 25.03 square at x 759.24, y 57.09 | n/a |
| Dark version | identical geometry | identical | n/a |

The I's stem starts at 368.13 at mid-height. Its serifs reach 356, so the left alignment is serif to rule to tagline stem.

## Compact wordmark (`logo/inclusiwe-wordmark.svg`, 1110.53 × 300)

- Cap height 104. The cap top is at 98 and the baseline at 202, so the name is centred on the mark's centre line at 150.
- The left edge is at 366.18. The mark-to-name gap scales with the cap height: 56 × 104 / 88.
- The dark version has identical geometry.

## The original logo, for comparison

Measured from the supplied image (`brand/_ref/original.png`) by pixel scan. The mark there is 301 × 302 px, and the figures below are scaled to 300 units.

| | Original | Now |
|---|---|---|
| Name cap top | 68.5 | 70 |
| Name cap height | 104.3 | 88 |
| Name baseline | 172.8 | 158 |
| Rule | 198.7 to 200.7 | 176.98 to 178.98 |
| Tagline cap height | 35.8 | 32.03 |
| Tagline baseline | 259.3 | 230 |
| Text left edge | 352.6 | 356 |
| Name right edge | 1009.3 | 985.83 |
| Text block centre | 163.9 (below the mark's centre) | 150 (on it) |
