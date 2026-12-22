#!/usr/bin/env python3
"""Prayer Fire: Audio Bible — every logo file, made from one picture.

Source of truth: branding/prayer-fire-logo-source.jpg (the square logo:
praying hands on an open Bible, flame and speaker on navy).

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
NAVY = (0, 4, 35)  # adaptive-icon background: the navy at the logo's edges

art = Image.open(SRC).convert("RGB")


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
    W, H = 1024, 500
    g = Image.new("RGB", (W, H), (0, 3, 33))
    pic = art.resize((560, 560), Image.LANCZOS).crop((0, 40, 560, 540))
    fade = Image.new("L", (560, 500), 255)
    fd = ImageDraw.Draw(fade)
    for i in range(140):
        fd.line([(i, 0), (i, 500)], fill=int(255 * i / 140))
    g.paste(pic, (W - 560, 0), fade)
    d = ImageDraw.Draw(g)
    fonts = Path("/usr/share/fonts/truetype/google-fonts")

    def font(name, size, fallback="DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(str(fonts / name), size)
        except OSError:
            return ImageFont.truetype(fallback, size)

    gold = (242, 190, 80)
    d.text((56, 118), "Prayer Fire", font=font("Poppins-Bold.ttf", 72), fill=(255, 255, 255))
    d.text((56, 206), "Audio Bible", font=font("Poppins-Medium.ttf", 40), fill=gold)
    d.line([(56, 268), (146, 268)], fill=gold, width=3)
    d.text((56, 290), "A cure for prayerlessness", font=font("Lora-Italic-Variable.ttf", 30, "DejaVuSerif-Italic.ttf"), fill=(235, 235, 245))
    d.text((56, 350), "Pray  ·  Listen  ·  Believe", font=font("Poppins-Regular.ttf", 22), fill=gold)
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
    # Adaptive icon layers (108dp; the launcher shows only the inner ~66-72dp,
    # so the picture is drawn at 70% on the logo's navy and nothing is cut off).
    for dens, px in {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}.items():
        fg_layer = Image.new("RGBA", (px, px), NAVY + (255,))
        big = int(px * 0.70)
        fg_layer.paste(square(big), ((px - big) // 2, (px - big) // 2))
        save_png(fg_layer, RES / f"mipmap-{dens}" / "ic_launcher_foreground.png")
        save_png(glyph(px, 0.55), RES / f"mipmap-{dens}" / "ic_launcher_monochrome.png")
    # Status-bar notification glyph (white on transparent).
    for dens, px in {"mdpi": 24, "hdpi": 36, "xhdpi": 48, "xxhdpi": 72, "xxxhdpi": 96}.items():
        save_png(glyph(px, 1.0), RES / f"drawable-{dens}" / "ic_stat_icon_config_sample.png")

    (RES / "values" / "ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        '    <color name="ic_launcher_background">#000423</color>\n</resources>\n')
    print("Done: logo files written to public/, store-assets/ and android res/.")


if __name__ == "__main__":
    main()
