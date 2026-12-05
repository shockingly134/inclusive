#!/bin/sh
set -eu
LIB="${LEMO_LIB:-/Users/shananth/lemo-opuscar}"
FILM=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$LIB"
node core/render/video.mjs "$FILM" --fps 10 --workers 6 --out "$FILM/picture-fast.mp4"
cd "$FILM"
sh finish.sh
