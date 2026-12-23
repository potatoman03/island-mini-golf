#!/usr/bin/env bash
# Compresses the raw Blender exports into the web assets the game loads.
set -euo pipefail
cd "$(dirname "$0")/.."
RAW=blender/raw OUT=public/assets
mkdir -p "$OUT"
for f in kit island1 island2 island3; do
  node_modules/.bin/gltf-transform weld "$RAW/$f.glb" "/tmp/$f.glb" >/dev/null
  node_modules/.bin/gltf-transform meshopt "/tmp/$f.glb" "$OUT/$f.glb" --level medium >/dev/null
done
cp "$RAW"/course*.json "$RAW"/height*.bin "$OUT/"
"${BLENDER_PYTHON:-$HOME/tools/blender/4.5/python/bin/python3.11}" - "$RAW" "$OUT" <<'PY'
import glob, os, sys
from PIL import Image
raw, out = sys.argv[1:]
for f in glob.glob(raw + "/*.png"):
    n = os.path.basename(f)[:-4]
    Image.open(f).save(f"{out}/{n}.webp", quality=90 if n[:5] in ("light", "leaf") else 84, method=6)
PY
ls -la "$OUT"
