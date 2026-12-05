# InclusiWE documentary edit

`inclusiwe-howitworks-documentary.mp4` is the finished 2:20 section. Place it at0:40 in the master film; it ends at3:00 and includes the completed20-second engineering/family/logo ending.

Open `interactive.html` for chapter navigation, diagrams and an embedded view of the existing localhost app. The MP4 shows recorded clicks and app states. Its interface material comes from actuallocalhost:3000 sessions, not recreated screens.

Included: five diagrams explaining hybrid inference, source validation, the illustrative needs matrix, actual scoring weights and re-scoring; retimed narration; captions; original character family ending; standard InclusiWE logo.

Capture limitation: the live vet request did not complete an evidence dashboard during capture. The evidence chapter therefore shows the actual pipeline, labelled “result not captured”, beside a conceptual source-check diagram. The re-scoring chapter uses real planning context beside a labelled schematic. No successful result, applied fix or review submission was fabricated.

The original supplied video remains at `../out/video.mp4`. Source: `index.html`, `scene.js`, `film.json`; actual capture log: `../documentary-demo/capture-manifest.json`; diagrams: `assets/diagrams/`; audio and cue construction: `../documentary-audio/`; captions: `subtitles_en.srt`. Rebuild with `build.sh` using the installed Lemo-Opuscar library.

Output is1920×1080at30fps. Interface animation uses a10fps capture pass (source browser recordings were sampled at15fps) to meet the requested deadline; the family ending retains its30fps motion. Asset licences and credits are in `CREDITS.md`.
