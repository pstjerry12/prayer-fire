#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Prayer Fire — Android asset generator
#
# Regenerates EVERY branded asset in android/app/src/main/res. Images come from
# branding/prayer-fire-logo-source.jpg via scripts/generate-brand-assets.py:
#
#   • mipmap-*/ic_launcher.png            (legacy square icon, rounded corners)
#   • mipmap-*/ic_launcher_round.png      (legacy circular icon)
#   • mipmap-*/ic_launcher_foreground.png (adaptive icon foreground, safe zone)
#   • drawable-*/ic_stat_icon_config_sample.png (white status-bar notification
#                                                glyph — the name capacitor.config.ts asks for)
#   • raw/beep.wav                        (alarm/notification sound)
#
# Usage:  bash scripts/generate-android-assets.sh
# Needs:  Python 3 with Pillow
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RES="$ROOT/android/app/src/main/res"


mkdir -p "$RES"

echo "Generating Prayer Fire Android assets"

# ── 1-4. Launcher icons, adaptive layers and notification glyph ─────────────
# Made by scripts/generate-brand-assets.py from branding/prayer-fire-logo-source.jpg
# (the praying-hands logo). It also writes the website logo and Play assets.
python3 "$ROOT/scripts/generate-brand-assets.py"

# ── 5. Alarm / notification sound ───────────────────────────────────────────
echo "   beep.wav…"
mkdir -p "$RES/raw"
python3 - "$RES/raw/beep.wav" <<'PY'
import math, struct, sys, wave

path, rate = sys.argv[1], 44100
# Rising three-note "call to prayer" chime (A5 → C#6 → E6), bell-like decay.
notes = [(880.0, 0.00, 0.45), (1108.73, 0.28, 0.42), (1318.51, 0.56, 0.80)]
length = 1.5
frames = []
for i in range(int(rate * length)):
    t = i / rate
    sample = 0.0
    for freq, start, dur in notes:
        if start <= t < start + dur:
            dt = t - start
            env = math.exp(-dt * 4.2) * min(1.0, dt * 220)
            sample += 0.34 * env * (
                math.sin(2 * math.pi * freq * dt)
                + 0.36 * math.sin(2 * math.pi * freq * 2 * dt)
                + 0.15 * math.sin(2 * math.pi * freq * 3 * dt)
            )
    # gentle fade-out so the file never ends on a click
    fade = min(1.0, (length - t) / 0.12)
    frames.append(int(max(-1.0, min(1.0, sample * fade)) * 32767))

with wave.open(path, "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(rate)
    w.writeframes(struct.pack("<%dh" % len(frames), *frames))
PY

# ── 6. Drop Capacitor's placeholder art (the background colour is written by
#       generate-brand-assets.py) ─────────────────────────────────────────────
rm -f "$RES/drawable-v24/ic_launcher_foreground.xml" \
      "$RES/drawable/ic_launcher_background.xml"
rmdir "$RES/drawable-v24" 2>/dev/null || true

echo "✅ Android assets generated in $RES"
echo "   Re-run after changing branding/prayer-fire-logo-source.jpg."
