#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Prayer Fire — Google Play Store listing assets
#
# Play Console will not let you publish without these, so generate them from
# the same brand source (branding/prayer-fire-logo-source.jpg) as the app icons:
#
#   • store-assets/app-icon-512.png            512×512   32-bit PNG, full bleed
#   • store-assets/feature-graphic-1024x500.png 1024×500 required for the listing
#   • store-assets/screenshot-template-1080x1920.png  drop a real screenshot in
#
# Usage: bash scripts/generate-store-assets.sh
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/store-assets"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

command -v convert >/dev/null || { echo "✗ ImageMagick 'convert' not found"; exit 1; }
mkdir -p "$OUT"

BOLD='DejaVu-Sans-Bold'
REG='DejaVu-Sans'
BG_IN='#4A1010'; BG_OUT='#120404'
CORAL='#F0B49B'

echo "Generating Play Store listing assets"

# ── 1-2. App icon (512×512) and feature graphic (1024×500) ───────────────────
# Made from branding/prayer-fire-logo-source.jpg (the praying-hands logo).
python3 "$ROOT/scripts/generate-brand-assets.py"

# ── 3. Screenshot template (1080×1920) ───────────────────────────────────────
convert -size 1080x1920 "radial-gradient:${BG_IN}-${BG_OUT}" \
  -font "$BOLD" -pointsize 54 -fill '#FFFFFF' \
  -annotate +70+150 'Prayer Fire' \
  -font "$REG" -pointsize 32 -fill "$CORAL" \
  -annotate +70+215 'Replace this area with a real screenshot' \
  -font "$REG" -pointsize 30 -fill '#B98A8A' \
  -annotate +70+265 'adb exec-out screencap -p > screen.png' \
  \( -size 940x1500 xc:none -stroke '#7A3B3B' -strokewidth 6 -fill none \
     -draw "rectangle 20,20,919,1479" \) \
  -geometry +70+340 -composite \
  "$OUT/screenshot-template-1080x1920.png"
echo "   ✓ screenshot-template-1080x1920.png"


# ── 4. Normalise to 8-bit/channel PNG (Play Console rejects 16-bit files) ───
for f in "$OUT"/*.png; do
  convert "$f" -depth 8 "$TMP/n.png" && mv "$TMP/n.png" "$f"
done
echo "   ✓ all PNGs re-encoded at 8-bit/channel"

echo ""
echo "✅ Assets written to $OUT"
echo "   Upload app-icon-512.png and feature-graphic-1024x500.png straight to"
echo "   Play Console → Grow → Store presence → Main store listing."
echo "   Screenshots must be REAL app screenshots — see docs/PLAYSTORE-RELEASE.md."
