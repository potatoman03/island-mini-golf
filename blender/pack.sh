#!/usr/bin/env bash
# Compresses the raw Blender exports into the web assets the game loads.
set -euo pipefail
cd "$(dirname "$0")/.."
RAW=blender/raw OUT=src/assets
mkdir -p "$OUT"
mkdir -p "$RAW/web"
cp "$RAW"/island*.glb "$RAW/web/"
node blender/split_kit.mjs "$RAW/kit.glb" "$RAW/web/kit.glb" "$RAW/web/extras.glb"
for f in "$RAW"/web/*.glb; do
  f="$(basename "$f" .glb)"
  # Drop detail too small to see, then quantise: this is most of what players download.
  node blender/simplify.mjs "$RAW/web/$f.glb" "/tmp/$f.glb"
  node_modules/.bin/gltf-transform meshopt "/tmp/$f.glb" "$OUT/$f.glb" --level high --quantize-position 14 --quantize-normal 8 >/dev/null
done
cp "$RAW"/course*.json "$RAW"/height*.bin "$OUT/"
"${BLENDER_PYTHON:-$HOME/tools/blender/4.5/python/bin/python3.11}" - "$RAW" "$OUT" <<'PY'
import glob, os, sys
from PIL import Image
raw, out = sys.argv[1:]
for f in glob.glob(raw + "/*.png"):
    n = os.path.basename(f)[:-4]
    im = Image.open(f)
    if n.startswith("albedo"):
        # The small one is for the first look; the game swaps in a sharp one once the hole is playable.
        im.save(f"{out}/{n}_hd.webp", quality=80, method=6)
        im.resize((3072, 3072), Image.LANCZOS).save(f"{out}/{n}_md.webp", quality=80, method=6)
        im = im.resize((2048, 2048), Image.LANCZOS)
    im.save(f"{out}/{n}.webp", quality=90 if n[:5] in ("light", "leaf") else 84, method=6)
PY
ls -la "$OUT"
