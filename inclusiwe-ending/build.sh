#!/bin/sh
set -eu
LIB="${LEMO_LIB:-/Users/shananth/lemo-opuscar}"
FILM=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
NODE="${HF_NODE:-/Applications/ChatGPT.app/Contents/Resources/node}"
HF="${HF_CLI:-/Users/shananth/.npm/_npx/110f701c48e68d66/node_modules/hyperframes/bin/hyperframes.mjs}"
cd "$LIB"
node core/render/video.mjs "$FILM/proof" --fps 30 --workers 3 --out "$FILM/proof/out/video.mp4"
node core/render/video.mjs "$FILM/family" --fps 30 --workers 3 --out "$FILM/family/out/video.mp4"
cp "$FILM/proof/out/video.mp4" "$FILM/master/assets/proof.mp4"
cp "$FILM/family/out/video.mp4" "$FILM/master/assets/family.mp4"
"$LIB/.venv/bin/python" "$FILM/mix.py"
cd "$FILM/master"
"$NODE" "$HF" check --snapshots --strict
"$NODE" "$HF" render --output "$FILM/master/out.mp4" --fps 30 --quality high --workers 3
cd "$LIB"
sh core/render/mux.sh "$FILM/master/out.mp4" "$FILM/master/assets/mix.wav" "$FILM/inclusiwe-ending.mp4" 30 0
ffmpeg -y -v error -ss 14.5 -i "$FILM/inclusiwe-ending.mp4" -frames:v 1 "$FILM/poster.jpg"
