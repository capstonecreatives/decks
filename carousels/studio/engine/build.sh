#!/usr/bin/env bash
# Build one carousel in portrait (1080x1350) and square (1080x1080), EN + AR, then zip it.
# Usage: bash engine/build.sh projects/<name> [generator.py]
set -euo pipefail
ENG="$(cd "$(dirname "$0")" && pwd)"
P="$(cd "$1" && pwd)"; GEN="${2:-gen.py}"; NAME="$(basename "$P")"
OUTDIR="$P/out"; rm -rf "$OUTDIR"; mkdir -p "$OUTDIR"/{portrait,square}
for spec in 1350:portrait 1080:square; do
  H="${spec%%:*}"; F="${spec##*:}"
  rm -rf "$P/render"
  python3 "$P/$GEN" "$H" > /dev/null
  node "$ENG/shoot.js" "$P/render" "$H"
  mv "$P/render"/*.png "$OUTDIR/$F/"
done
rm -rf "$P/render"
python3 "$ENG/sheet.py" "$OUTDIR/portrait" "$OUTDIR/preview.jpg"
(cd "$OUTDIR" && rm -f "$NAME.zip" && zip -qr "$NAME.zip" portrait square)
echo "Done: $OUTDIR/$NAME.zip  (preview: $OUTDIR/preview.jpg)"
