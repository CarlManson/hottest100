"""Builds src/assets/fonts/protest-strike.woff2, the heading font.

Protest Strike has no equal-width digits, so a ticking timer would wobble. This adds a second set of
digits on a fixed width behind the standard `tnum` feature (CSS: font-variant-numeric: tabular-nums).

  pip install fonttools brotli
  python3 scripts/build-heading-font.py ProtestStrike-Regular.ttf

Get the .ttf from https://github.com/google/fonts/tree/main/ofl/proteststrike
"""
import copy
import sys
from pathlib import Path

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.ttLib import TTFont

DIGIT_WIDTH = 0.57  # of the font size
OUT = Path(__file__).parent.parent / 'src/assets/fonts/protest-strike.woff2'

font = TTFont(sys.argv[1])
cmap, glyf, hmtx = font.getBestCmap(), font['glyf'], font['hmtx']
width = round(DIGIT_WIDTH * font['head'].unitsPerEm)
rules = []
for digit in '0123456789':
    name = cmap[ord(digit)]
    fixed = f'{name}.tnum'
    glyph = copy.deepcopy(glyf[name])
    ink = glyph.xMax - glyph.xMin
    shift = round((width - ink) / 2) - glyph.xMin
    if glyph.isComposite():
        for part in glyph.components:
            part.x += shift
    else:
        glyph.coordinates.translate((shift, 0))
    glyf[fixed] = glyph
    glyph.recalcBounds(glyf)
    hmtx[fixed] = (width, glyph.xMin)
    rules.append(f'sub {name} by {fixed};')

# Keep the font's own features: feaLib replaces GSUB, so merge the new one into it
original = copy.deepcopy(font['GSUB']) if 'GSUB' in font else None
addOpenTypeFeaturesFromString(font, 'feature tnum { ' + ' '.join(rules) + ' } tnum;', tables=['GSUB'])
if original is not None:
    added = font['GSUB'].table
    table = original.table
    lookup = len(table.LookupList.Lookup)
    table.LookupList.Lookup.extend(added.LookupList.Lookup)
    table.LookupList.LookupCount = len(table.LookupList.Lookup)
    record = added.FeatureList.FeatureRecord[0]
    record.Feature.LookupListIndex = [i + lookup for i in record.Feature.LookupListIndex]
    records = table.FeatureList.FeatureRecord
    # Features are stored in tag order, so the ones after it move up a place
    at = sum(r.FeatureTag <= 'tnum' for r in records)
    records.insert(at, record)
    table.FeatureList.FeatureCount = len(records)
    for script in table.ScriptList.ScriptRecord:
        for lang in [script.Script.DefaultLangSys, *(r.LangSys for r in script.Script.LangSysRecord)]:
            if lang is None:
                continue
            lang.FeatureIndex = sorted([i + (i >= at) for i in lang.FeatureIndex] + [at])
            lang.FeatureCount = len(lang.FeatureIndex)
    font['GSUB'] = original

font.flavor = 'woff2'
font.save(OUT)
print(f'{OUT} {OUT.stat().st_size // 1024} KB')
