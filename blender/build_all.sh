#!/usr/bin/env bash
# Rebuilds every asset from source. Needs Blender 4.5 with scipy, shapely and pillow in its Python.
set -euo pipefail
cd "$(dirname "$0")"
B="${BLENDER:-$HOME/tools/blender/blender}"
mkdir -p raw build
"$B" -b --python build_kit.py -- "$PWD/raw"
for h in 1 2 3 4 5 6 7 8; do "$B" -b --python build_island.py -- "$h" "$PWD/raw"; done
"$B" -b --python build_sky.py -- "$PWD/raw"
./pack.sh
