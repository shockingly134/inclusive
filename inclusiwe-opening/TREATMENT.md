# InclusiWE: the invitations (first 30 seconds)

Style: Crayon Picture Book. Source: `docs/video/01-scene-script.md` and `02-spoken-script.md`, section 0:00 to 0:30. 1920×1080, 24 fps, English, dialogue spoken by Kokoro voices, subtitles from Whisper word timings.

## Three candidate structures

1. **A colouring-book page in four quadrants (chosen).** One page with the invitation at the top and four empty frames below. Each person's moment is drawn into its frame while they speak, then left uncoloured where they drop out. The four frames sit exactly where the InclusiWE mark's quadrants will be, so the next scene can carry them into the logo.
2. **A flip through four pages.** One page per person, joined by page turns. It is clear, but each turn costs about a second and breaks the "one invitation, many replies" idea.
3. **A group chat drawn in crayon.** Replies stack like bubbles, each opening into a small drawing. It is closest to the script's chat, but the people end up smaller than the bubbles.

Structure 1 wins. It keeps everyone on one page, so the closing tableau is all four left out together. It also gives a native move at the peak: the question was written on the page in white wax from the first frame, and a dusk wash reveals it.

## Logline and arc

An invitation goes out for Saturday lunch, and four people quietly drop out because nobody can answer one practical question.

- **Setup:** the invitation is drawn bright and quick.
- **Turn:** each person asks one question and gets no answer, and their frame stays half coloured.
- **Ending:** a blue wash falls over the page and the hidden question appears in the bare paper.

## Benchmark

Hand-drawn picture-book animation with wordless tenderness and backgrounds that breathe.

- **Learn:** still backgrounds with living figures, one quiet tune, and the colour itself carrying feeling.
- **Don't take:** any character, melody or shot.

## Shot list

| # | Time | Framing | Camera | Why |
|---|---|---|---|---|
| 1 | 0.0–3.2 | Close on the crayon drawing the invitation bubble | Pull out from the bubble to the top half of the page | Hook: something is being made, and the invitation is the subject |
| 2 | 3.2–9.0 | Medium on frame 1: Ah Ma in her wheelchair by a door with three steps, the grandchild with a phone | Push in and settle | "This one". The steps are drawn as the line is said |
| 3 | 9.0–13.0 | Medium on frame 2: the boy with his toy and his parent | Slow truck right | Reading the family left to right |
| 4 | 13.0–17.6 | Medium on frame 3: Mei with the menu and her packed bag | Tilt down along her gaze to the menu, then the bag | We see what she checks |
| 5 | 17.6–22.6 | Medium on frame 4: Sara with the party lights | Locked; the lights blink as scribbles | A held frame for the question that has no answer |
| 6 | 22.6–30.0 | Full page: the invitation above four half-coloured frames | Pull out to the locked full page, then the wash | Tableau. The wax-resist question appears in the wash |

## Beat sheet

- **0.0** A crayon tip mid-stroke on the bubble. A music-box figure starts.
- **0.4** Friend: "Saturday lunch? Everyone coming?" The bubble and the calendar date are coloured in.
- **3.4** Grandchild: "There are steps, Ah Ma." Three steps are drawn in front of the door.
- **5.8** Ah Ma: "Go on. Send me pictures." Her bag stays by the door, and her frame stays uncoloured.
- **9.4** Child: "Will it be loud?" He holds his toy tighter (a substitution pose).
- **13.2** Mei: "Has anyone checked what I can eat?" The menu has a big question mark. She sets her bag down.
- **15.8** Friend: "I'm not sure."
- **18.0** Sara: "Do they use flashing lights?" Coloured lights blink as scribbles. She turns away.
- **20.6** Friend: "We don't know."
- **21.8** The music stops. One beat of silence (the first silence).
- **22.6** Pull out to the full page. A crayon is set down.
- **24.0** The wash travels left to right. The white-wax question appears.
- **24.6** Narrator: "Why should making memories mean leaving someone behind?"
- **28.6** A held breath with the boil calmed. A single glockenspiel note. The film ends at 30.0.

## Cue map

76 bpm in 4/4, about 3.16 s a bar. Music box and glockenspiel, with a soft clarinet pad, all synthesised.

| Bars | Time | Music |
|---|---|---|
| 1–2 | 0–6.3 | Light, bright figure |
| 3–6 | 6.3–19 | The same figure thinned out; one note drops away each time someone drops out |
| 7 | 19–21.8 | Down to a single held clarinet note |
| | 21.8–22.6 | Silence |
| 8–10 | 22.6–30 | The music box restarts slower with a pitch droop under the wash, ending on one glockenspiel note at 28.6 |

## Sound design

| Section | Ambience | Foley | Music |
|---|---|---|---|
| Invitation | Room tone, birds | Crayon stick-slip on the bubble, a phone tick | Bright |
| Four frames | Room tone | Crayon strokes for each drawing, a bag set down (thump), lights blinking (soft clicks) | Thinning |
| Silence | Room tone only | Nothing | None |
| Tableau | Room tone | A crayon set down, the wet brush of the wash | Music box with a droop, one glockenspiel note |

## Subtitles and titles

- Dialogue subtitles are the book's printed words: Patrick Hand in the outline colour on a ragged paper knock-out, bottom centre, written in left to right. Speaker names are left off. The voices and the framing say who is speaking.
- The narrator's question is not subtitled. It is the white-wax line the wash reveals, in Gaegu Bold.
- Timings come from Whisper word timestamps (`asr_check.py`).
- The subtitle track is composed in HyperFrames over the crayon render, and also exported as `subtitles_en.srt`.
