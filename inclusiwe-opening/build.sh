#!/bin/sh
# Rebuilds the film from source. Needs the Lemo-Opuscar library and npx (HyperFrames).
set -e
LIB=/Users/shananth/lemo-opuscar
P="$(cd "$(dirname "$0")" && pwd)"
cd "$LIB"
.venv/bin/python core/tts/tts.py "$P/lines.json" "$P/voices"
.venv/bin/python core/tts/asr_check.py "$P/lines.json" "$P/voices"
node core/render/events.mjs "$P"
node core/render/video.mjs "$P" --fps 24 --workers 4 --out "$P/out/video.mp4"
.venv/bin/python "$P/mix.py"
cp "$P/out/video.mp4" "$P/captions/film.mp4"
node "$P/captions/build-captions.mjs"
(cd "$P/captions" && npx --yes hyperframes check && npx --yes hyperframes render --quality high --output ../out/captioned.mp4)
sh core/render/mux.sh "$P/out/captioned.mp4" "$P/mix.wav" "$P/inclusiwe-opening.mp4" 24 0
.venv/bin/python core/render/srt.py "$P/cues.json" "$P/subtitles_en.srt"
ffmpeg -v error -y -ss 29 -i "$P/inclusiwe-opening.mp4" -frames:v 1 -q:v 2 "$P/poster.jpg"
