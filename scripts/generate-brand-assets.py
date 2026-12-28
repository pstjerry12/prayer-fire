#!/usr/bin/env python3
"""Prayer Fire: Audio Bible — every logo file, made from one picture.

Source of truth: branding/prayer-fire-logo-source.jpg (the square logo, chosen by the
owner in December 2026: a navy Bible saying "PRAYER FIRE", gold headphones and a flame,
on a white background).

Writes:
  public/logo.png, public/logo-sm.png, public/app-icon-512.png  (website + in-app logo)
  store-assets/app-icon-512.png                                 (Play Console icon)
  store-assets/feature-graphic-1024x500.png, feature-graphic.png (Play feature graphic)
  android/app/src/main/res/mipmap-*/ic_launcher*.png             (phone home-screen icon)
  android/app/src/main/res/drawable-*/ic_stat_icon_config_sample.png (notification glyph)

The phone's themed (monochrome) icon and the status-bar notification glyph
must be one plain colour, so they use a simple drawn glyph: a flame over an
open Bible, the two shapes of the logo.

Usage:  python3 scripts/generate-brand-assets.py      (needs Pillow)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "branding" / "prayer-fire-logo-source.jpg"
RES = ROOT / "android" / "app" / "src" / "main" / "res"
PUBLIC = ROOT / "public"
STORE = ROOT / "store-assets"
WHITE = (255, 255, 255)  # the logo's background, also the adaptive-icon background
NAVY = (13, 32, 120)  # the Bible's blue, used for text on the feature graphic
GOLD_TEXT = (176, 112, 20)  # a darker gold that is readable on white

# The picture's background is an off-white (252-254) with faint noise; lift everything from 245 up to pure
# white so it blends into the white icon background without a visible grey box.
raw = Image.open(SRC).convert("RGB").point(lambda v: min(255, round(v * 255 / 245)))
# The picture without its empty white border (anything lighter than 240 counts as background).
_box = raw.convert("L").point(lambda v: 255 if v < 240 else 0).getbbox() or (0, 0, raw.width, raw.height)
content = raw.crop(_box)


def framed(size, fill):
    """The logo centred on white, its height `fill` of the square (the rest is breathing room)."""
    canvas = Image.new("RGB", (size, size), WHITE)
    h = int(size * fill)
    w = max(1, int(h * content.width / content.height))
    if w > int(size * fill):  # keep wide pictures inside too
        w = int(size * fill)
        h = max(1, int(w * content.height / content.width))
    canvas.paste(content.resize((w, h), Image.LANCZOS), ((size - w) // 2, (size - h) // 2))
    return canvas


# Website, Play icon and old-style phone icons: the logo fills 94% of the square. The owner prefers
# the logo big, even though a circle crop then trims the very edge of the ear cups (Dec 2026).
art = framed(1024, 0.94)


def square(size):
    return art.resize((size, size), Image.LANCZOS)


def save_png(img, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "PNG")


def rounded(img, radius_ratio=0.2):
    s = img.size[0]
    mask = Image.new("L", (s * 4, s * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, s * 4 - 1, s * 4 - 1), radius=int(s * 4 * radius_ratio), fill=255)
    out = img.convert("RGBA")
    out.putalpha(mask.resize((s, s), Image.LANCZOS))
    return out


def circle(img):
    s = img.size[0]
    mask = Image.new("L", (s * 4, s * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, s * 4 - 1, s * 4 - 1), fill=255)
    out = img.convert("RGBA")
    out.putalpha(mask.resize((s, s), Image.LANCZOS))
    return out


def bez(p0, p1, p2, p3, n=40):
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append(tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d
                         for a, b, c, d in zip(p0, p1, p2, p3)))
    return pts


def glyph(size, scale=1.0):
    """White flame over an open Bible on transparent, drawn at 1024 then scaled."""
    S = 1024
    m = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(m)
    cx, by, top, fy = 512, 860, 640, 50  # fy moves the flame down towards the book
    left = ([(cx, by)] + bez((cx, by), (cx - 110, by - 70), (cx - 260, by - 60), (cx - 400, by - 20))[1:]
            + [(cx - 400, top + 40)] + bez((cx - 400, top + 40), (cx - 260, top), (cx - 110, top + 10), (cx, top + 70))[1:])
    d.polygon(left, fill=255)
    d.polygon([(2 * cx - x, y) for x, y in left], fill=255)
    d.line([(cx, top + 70), (cx, by)], fill=0, width=22)
    f = lambda pts: [(x, y + fy) for x, y in pts]
    d.polygon(f(bez((cx, 560), (cx - 170, 470), (cx - 150, 300), (cx - 20, 130))
               + bez((cx - 20, 130), (cx - 10, 230), (cx + 60, 250), (cx + 70, 320))[1:]
               + bez((cx + 70, 320), (cx + 150, 380), (cx + 170, 480), (cx, 560))[1:]), fill=255)
    d.polygon(f(bez((cx, 520), (cx - 80, 470), (cx - 70, 390), (cx - 10, 320))
               + bez((cx - 10, 320), (cx, 380), (cx + 60, 400), (cx + 50, 460))[1:]
               + bez((cx + 50, 460), (cx + 40, 500), (cx + 20, 515), (cx, 520))[1:]), fill=0)
    inner = int(size * scale)
    canvas = Image.new("L", (size, size), 0)
    canvas.paste(m.resize((inner, inner), Image.LANCZOS), ((size - inner) // 2, (size - inner) // 2))
    out = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    out.putalpha(canvas)
    return out


def feature_graphic():
    """Play Store banner: white like the logo, words on the left, the logo on the right."""
    W, H = 1024, 500
    g = Image.new("RGB", (W, H), WHITE)
    pic = framed(460, 0.92)
    g.paste(pic, (W - 460 - 30, (H - 460) // 2))
    d = ImageDraw.Draw(g)

    def font(paths, size):
        for path in paths:
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
        return ImageFont.load_default()

    bold = ["/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf", "DejaVuSans-Bold.ttf"]
    medium = ["/usr/share/fonts/opentype/inter/InterDisplay-Medium.otf", "DejaVuSans.ttf"]
    italic = ["/usr/share/fonts/opentype/inter/InterDisplay-MediumItalic.otf", "DejaVuSerif-Italic.ttf"]
    d.text((60, 120), "Prayer Fire", font=font(bold, 76), fill=NAVY)
    d.text((62, 212), "Audio Bible", font=font(medium, 40), fill=GOLD_TEXT)
    d.line([(62, 276), (152, 276)], fill=GOLD_TEXT, width=3)
    d.text((62, 298), "A cure for prayerlessness", font=font(italic, 30), fill=(55, 65, 81))
    d.text((62, 356), "Pray  ·  Listen  ·  Believe", font=font(medium, 22), fill=GOLD_TEXT)
    return g


def main():
    # Website and in-app logo (the app loads the website, so these show inside the app too).
    save_png(square(512), PUBLIC / "logo.png")  # notification picture; 512 keeps it light
    save_png(square(192), PUBLIC / "logo-sm.png")
    save_png(square(512), PUBLIC / "app-icon-512.png")

    # Play Console.
    save_png(square(512), STORE / "app-icon-512.png")
    fg = feature_graphic()
    save_png(fg, STORE / "feature-graphic-1024x500.png")
    save_png(fg, STORE / "feature-graphic.png")

    # Phone launcher icons.
    for dens, px in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
        s = square(px)
        save_png(rounded(s), RES / f"mipmap-{dens}" / "ic_launcher.png")
        save_png(circle(s), RES / f"mipmap-{dens}" / "ic_launcher_round.png")
    # Adaptive icon layers (108dp; the launcher shows only the inner ~72dp circle or rounded square).
    # The logo is drawn 70dp tall on white: big, as the owner prefers; a circle crop trims only the
    # outer edge of the ear cups.
    for dens, px in {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}.items():
        save_png(framed(px, 70 / 108), RES / f"mipmap-{dens}" / "ic_launcher_foreground.png")
        save_png(glyph(px, 0.55), RES / f"mipmap-{dens}" / "ic_launcher_monochrome.png")
    # Status-bar notification glyph (white on transparent).
    for dens, px in {"mdpi": 24, "hdpi": 36, "xhdpi": 48, "xxhdpi": 72, "xxxhdpi": 96}.items():
        save_png(glyph(px, 1.0), RES / f"drawable-{dens}" / "ic_stat_icon_config_sample.png")

    (RES / "values" / "ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        '    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n')
    print("Done: logo files written to public/, store-assets/ and android res/.")


if __name__ == "__main__":
    main()
