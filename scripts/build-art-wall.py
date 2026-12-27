#!/usr/bin/env python3
"""
Builds the album-art wall behind Home's pre-countdown timer (see ArtWall.tsx).

Every song's cover is shrunk to a small square and packed into a few long strips, one per row of the
wall, so the page loads a handful of WebP files instead of ~1,000 full-size covers (triple j's are
1400px, ~700KB each). Run it once a season after the song list is in:

    python3 scripts/build-art-wall.py song-catalogue.json

It also shrinks every cover to its own small file in public/covers/, which the TV's pre-show uses
(TvPreShow.tsx), as ten full-size covers at once are too much for a Chromecast. For just those:

    python3 scripts/build-art-wall.py song-catalogue.json --covers-only

The JSON is a list of songs with a "thumbnail" URL (the Settings → Songs import format, or an export
of the songs table). Writes public/art-wall/row-<n>.webp and src/data/artWall.json (the rows ArtWall.tsx draws).
Needs Pillow (pip install pillow).
"""
import io, json, random, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image

TILE = 96          # px per cover in the strips (shown at roughly 60-120 CSS px, behind a dark wash)
ROWS = 10          # strips; phones show the first few, big screens all of them
QUALITY = 58
# Pairs that go head to head in Home's Song Explorer section (HomeExplorer.tsx): cover file names, left then
# right. Pick bright, different-looking ones each season
FACE_OFFS = [
    'thestrokes-realityawaits.jpg', 'thejunglegiants-experiencingfeelingsofjoy.jpg',
    'memphislk-somekindaheaven.jpg', 'harryhayes-moolah.jpg',
    'aleksiah-goodonpaper.jpg', 'fisher-rain.jpg',
    'mahalia-the5stagesofheartbreak.jpg', 'bugs-toughlove.jpg',
]
COVERS = 'https://www.abc.net.au/triplej/albums/'
FACE_OFF_TILE = 320
COVER_SIZE = 240   # px, the pre-show's small covers
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'art-wall'
MANIFEST = ROOT / 'src' / 'data' / 'artWall.json'

def fetch(url, size=TILE):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'art-wall-builder'})
        with urllib.request.urlopen(req, timeout=30) as r:
            im = Image.open(io.BytesIO(r.read())).convert('RGB')
        w, h = im.size
        s = min(w, h)
        im = im.crop(((w - s) // 2, (h - s) // 2, (w + s) // 2, (h + s) // 2))
        return im.resize((size, size), Image.LANCZOS)
    except Exception as e:  # a missing cover just leaves the song out of the wall
        print('skip', url, e, file=sys.stderr)
        return None

def build_face_offs():
    tiles = [fetch(COVERS + name, FACE_OFF_TILE) for name in FACE_OFFS]
    if None in tiles:
        sys.exit('A Face-off cover is missing: change FACE_OFFS')
    strip = Image.new('RGB', (FACE_OFF_TILE * len(tiles), FACE_OFF_TILE))
    for i, t in enumerate(tiles):
        strip.paste(t, (i * FACE_OFF_TILE, 0))
    strip.save(OUT / 'face-offs.webp', 'WEBP', quality=72, method=6)

def build_covers(urls):
    out = ROOT / 'public' / 'covers'
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob('*.webp'):
        old.unlink()
    def one(url):
        tile = fetch(url, COVER_SIZE)
        if tile is None:
            return 0
        # Same name as smallCoverUrl in src/utils/preShow.ts works out
        name = url.rsplit('/', 1)[-1].rsplit('.', 1)[0]
        tile.save(out / f'{name}.webp', 'WEBP', quality=62, method=6)
        return 1
    with ThreadPoolExecutor(16) as pool:
        print(sum(pool.map(one, urls)), 'small covers ->', out)

def main():
    songs = json.load(open(sys.argv[1]))
    urls = sorted({s['thumbnail'] for s in songs if s.get('thumbnail')})
    build_covers(urls)
    if '--covers-only' in sys.argv:
        return
    # Same order every run (so rebuilding doesn't churn the files), but artists mixed across rows
    random.Random(2026).shuffle(urls)
    with ThreadPoolExecutor(16) as pool:
        tiles = [t for t in pool.map(fetch, urls) if t is not None]
    OUT.mkdir(parents=True, exist_ok=True)
    build_face_offs()
    per_row = -(-len(tiles) // ROWS)
    rows = []
    for r in range(ROWS):
        chunk = tiles[r * per_row:(r + 1) * per_row]
        if not chunk:
            break
        strip = Image.new('RGB', (TILE * len(chunk), TILE))
        for i, t in enumerate(chunk):
            strip.paste(t, (i * TILE, 0))
        name = f'row-{r}.webp'
        strip.save(OUT / name, 'WEBP', quality=QUALITY, method=6)
        rows.append({'src': name, 'tiles': len(chunk)})
    json.dump({'tile': TILE, 'covers': len(tiles), 'faceOffs': len(FACE_OFFS), 'rows': rows}, open(MANIFEST, 'w'), indent=1)
    print(f'{len(tiles)} covers in {len(rows)} rows ->', OUT)

if __name__ == '__main__':
    main()
