# InclusiWE logo reveal

Use [inclusiwe-logo-reveal-v2.mp4](inclusiwe-logo-reveal-v2.mp4), the revised nine-second clip at 1920 by 1080, 30 fps. The first second has been removed. The rest of the animation keeps its original timing, with the extra heading removed from above the logo.

The insert now speaks: "That's why we created InclusiWE. To help us plan for the people we want beside us." It uses the same local Kokoro af_heart narrator as the opening, over the existing music and sound effects.

## Files

| File | Purpose |
| --- | --- |
| [inclusiwe-logo-reveal-v2.mp4](inclusiwe-logo-reveal-v2.mp4) | Revised nine-second clip with narration and no heading. |
| [inclusiwe-logo-reveal.mp4](inclusiwe-logo-reveal.mp4) | Copy of the current revised edit. |
| [brag.mp4](brag.mp4) | Same revised cut. No poster frame is inserted, preserving the requested trim. |
| [brag.jpg](brag.jpg) | Full-resolution poster selected from the settled lockup at 7.2 seconds. |
| [contact-sheet.jpg](contact-sheet.jpg) | Six frames from the actual rendered MP4. |
| [inclusiwe-logo-source.zip](inclusiwe-logo-source.zip) | Editable composition, local assets, plan, credits and checks. |
| [composition/index.html](composition/index.html) | HyperFrames composition with a paused, seekable GSAP timeline. |
| [composition/build.mjs](composition/build.mjs) | Rebuilds the composition and extracts unchanged logo paths into their animation layers. |
| [brag-plan.md](brag-plan.md) | Creative direction and exact timing. |
| [composition-brief.md](composition-brief.md) | HyperFrames implementation brief. |
| [RENDER-CHECKS.md](RENDER-CHECKS.md) | Validation and export details. |
| [CREDITS.md](CREDITS.md) | Music, effects, font and source-art credits. |
| [share-copy.txt](share-copy.txt) | Short standalone caption. |

## Editing

Open composition/ as a HyperFrames project. Its scripts pin HyperFrames 0.10.15 and require a compatible Node runtime (22.19 or later). To rebuild the source after changing build.mjs, run `node build.mjs` inside composition/, then check the animation before rendering again.

The editable composition retains its ten-second source clock to preserve every remaining move. Render it to logo-master-v2.mp4 in this folder, then run `node export-cut.mjs` inside composition/ to export seconds 1 through 10 as the final nine-second cut. The prior clean video is preserved as inclusiwe-logo-reveal-v1.mp4.

The full-film script now describes hybrid inference by job: Nano handles private notes and family summaries on device; Hydrogen researches venue media in the cloud; the server checks evidence and calculates rankings. The platform-routing brand has been removed from its narration and diagram labels.

All files created for this video are under brag-output/. The full-film text changes are under docs/video/. No application code was edited and no commit was made.
