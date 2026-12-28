#!/usr/bin/env python3
"""Build the picture Facebook, Messenger and co. show when someone shares a link to the site.

The logo over the tilted wall of covers from Home's timer (public/art-wall/), 1200x630.
Rerun each season after scripts/build-art-wall.py and once the new logo is in. Then give the
file a new name (OUT below and both image tags in index.html), because Facebook keeps old pictures.

    pip install pillow
    python3 scripts/build-share-image.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'share' / 'fairest-100-2026.jpg'
WIDTH, HEIGHT = 1200, 630
SCALE = 2           # drawn at double size, then shrunk, so the tilted covers stay smooth
TILE = 104          # cover size in the finished picture
GAP = 6
TILT = 10           # degrees, as on Home
LOGO_WIDTH = 860
START = 30          # covers to skip in each strip: change it to show others. Check every cover up close, as
                    # some have nudity and Facebook can hold back a link for that
DEEP = (8, 14, 52)  # the dark water over the covers
EDGE_DARK, MIDDLE_DARK = 0.22, 0.74


def wall() -> Image.Image:
    """Rows of covers, big enough to still fill the picture once tilted"""
    strips = sorted((ROOT / 'public' / 'art-wall').glob('row-*.webp'), key=lambda p: int(p.stem.split('-')[1]))
    side = 1500 * SCALE
    tile, gap = TILE * SCALE, GAP * SCALE
    canvas = Image.new('RGB', (side, side), DEEP)
    for i, y in enumerate(range(0, side, tile + gap)):
        strip = Image.open(strips[i % len(strips)]).convert('RGB')
        strip = strip.resize((round(strip.width * tile / strip.height), tile), Image.LANCZOS)
        canvas.paste(strip, (-START * tile - i * 397 * SCALE % tile, y))
    canvas = canvas.rotate(TILT, Image.BICUBIC)
    left, top = (side - WIDTH * SCALE) // 2, (side - HEIGHT * SCALE) // 2
    return canvas.crop((left, top, left + WIDTH * SCALE, top + HEIGHT * SCALE)).resize((WIDTH, HEIGHT), Image.LANCZOS)


def main() -> None:
    picture = wall()

    # Darkest behind the logo, with the covers showing most at the edges
    shade = Image.new('L', (WIDTH // 4, HEIGHT // 4), round(255 * EDGE_DARK))
    ImageDraw.Draw(shade).ellipse((42, 26, WIDTH // 4 - 42, HEIGHT // 4 - 26), fill=round(255 * MIDDLE_DARK))
    shade = shade.filter(ImageFilter.GaussianBlur(24)).resize((WIDTH, HEIGHT), Image.BICUBIC)
    picture.paste(DEEP, (0, 0, WIDTH, HEIGHT), shade)

    logo = Image.open(ROOT / 'src' / 'assets' / 'brand' / 'logo.webp').convert('RGBA')
    logo = logo.crop(logo.getbbox())
    logo = logo.resize((LOGO_WIDTH, round(logo.height * LOGO_WIDTH / logo.width)), Image.LANCZOS)
    x, y = (WIDTH - logo.width) // 2, (HEIGHT - logo.height) // 2

    shadow = Image.new('L', (WIDTH, HEIGHT), 0)
    shadow.paste(logo.getchannel('A'), (x, y + 8))
    picture.paste((2, 4, 26), (0, 0, WIDTH, HEIGHT), shadow.filter(ImageFilter.GaussianBlur(16)))
    picture.paste(logo, (x, y), logo)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    picture.save(OUT, quality=88, progressive=True)
    print(f'{OUT.relative_to(ROOT)}: {OUT.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
