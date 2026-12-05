# InclusiWE logo

Open `index.html` for the visual guide. This file lists what is here and how to use it.

## Files

Everything in `logo/` is an outlined vector, so no font needs to be installed.

| File | Use it for |
|---|---|
| `inclusiwe-lockup.svg` | The main logo with the tagline, on paper or white. 280 px wide or more. |
| `inclusiwe-lockup-dark.svg` | The same on dark green or another dark ground. |
| `inclusiwe-wordmark.svg`, `inclusiwe-wordmark-dark.svg` | The logo without the tagline: app headers, and anything under 280 px wide. |
| `inclusiwe-mark.svg` | The mark alone, where the name is already on screen: app icon, avatar. |
| `inclusiwe-mark-mono.svg` | One colour, for single-colour print, stamps and embossing. |
| `inclusiwe-mark-reverse.svg` | The mark on dark grounds. |
| `favicon.svg` | Browser tabs, 16 to 48 px. The gaps are wider so the four blocks stay apart at 16 px. |
| `png/` | PNG copies for places that can't take SVG: Google Slides, social avatars (`avatar-800.png`), the iOS home screen (`apple-touch-icon.png`) and web app icons (`icon-192.png`, `icon-512.png`). |

## Colour

| Name | Hex | Job |
|---|---|---|
| Ink | `#0B4233` | The name, the tagline, the deep inner squares |
| Forest | `#074C37` | Mark blocks |
| Teal | `#126F76` | Mark blocks and "WE" |
| Saffron | `#DA8C26` | One inner square and the dot on the i. Never more. |
| Paper | `#F6F1E5` | The ground |
| Light teal | `#8CCBCD` | "WE" on dark grounds |

The same values are in `tokens.css`.

## Type

Atkinson Hyperlegible Next, free under the SIL Open Font License from Google Fonts. The name is set at weight 800 and the tagline at 500. The Braille Institute drew it for readers with low vision. Its capital I keeps the serif from the first logo.

## Rules

- **Clear space:** leave one inner square of empty space on every side. That is a quarter of the mark's height.
- **Small sizes:** drop the tagline below 280 px wide and use the wordmark. Below 48 px, use `favicon.svg` for the mark.
- **Keep it as drawn:** don't retype the name, change its colours, stretch it, add shadows or outlines, or put the light version on a busy photo.

## Changing the logo

The generator sets the type with the real font, outlines it and writes every file in `logo/`.

```bash
node brand/source/serve.mjs
```

Then open http://localhost:4174/source/build.html and press **Export all**. The layout values are in `SPEC` at the top of its script. The design record is in `docs/design/logo-type-2026-12-05/`.
