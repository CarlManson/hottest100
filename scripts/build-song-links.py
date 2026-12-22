#!/usr/bin/env python3
"""
Builds src/data/spotifyTracks.json, which lets Explorer's "Paste a list" understand Spotify links.

triple j's voting site lists every eligible song with its Spotify track and the file name of its preview
clip. Our songs hold the same clip (songs.preview_url), so the clip's file name joins the two exactly,
with no guessing from titles. Run it once a season after the song list is in:

    curl -s https://hottest100.abc.net.au/browse/artist/a -o voting-page.html
    python3 scripts/build-song-links.py voting-page.html

Keys are the first 8 characters of the clip's file name, in capitals (the whole name where two songs share those).
"""
import collections, json, sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'src' / 'data' / 'spotifyTracks.json'

page = Path(sys.argv[1]).read_text(encoding='utf-8')
marker = 'var officialList = '
songs, _ = json.JSONDecoder().raw_decode(page[page.index(marker) + len(marker):])
rows = [(s['preview'].rsplit('.', 1)[0].upper(), s['spotify_track_id'], s['full_title'])
        for s in songs.values() if s.get('preview')]
short = collections.Counter(stem[:8] for stem, _, _ in rows)
links = {}
for stem, track, title in rows:
    if track:
        links[stem[:8] if short[stem[:8]] == 1 else stem] = track
    else:
        print('no Spotify track:', title, file=sys.stderr)
OUT.write_text(json.dumps(dict(sorted(links.items())), indent=0, separators=(',', ':')) + '\n')
print(f'{len(links)} of {len(songs)} songs have a Spotify track')
