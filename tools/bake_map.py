"""Bake OpenStreetMap data (© OpenStreetMap contributors, ODbL) into pixel maps
for the chapter-map screen. Writes game/mapdata.js.

The raw downloads are not in the repository (they are ~240 MB). Fetch them into
.osm/ from the Overpass API (https://overpass-api.de/api/interpreter) with `out geom;`:
  .osm/local-geom.json   natural=water (ways+relations) and waterway=river|stream in
                         bbox 64.925,13.54,65.035,13.99
  .osm/local-land.json   natural=wood|wetland|heath|bare_rock|scrub|scree|glacier and
                         landuse=forest (ways+relations), same bbox
  .osm/region-geom.json  natural=water (ways+relations), waterway=river and
                         highway=trunk|primary|secondary in bbox 63.95,11.45,65.3,14.1
Then run:  python tools/bake_map.py

Codes per pixel: 0 open mountain/land, 1 water, 2 forest, 3 bog, 4 road, 5 river.
Rows are run-length encoded as <count><code-letter> pairs.
"""
import json, math, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, '.osm')

CODES = 'abcdef'  # 0..5


def projector(lon0, lon1, lat0, lat1, w):
    k = w / ((lon1 - lon0) * math.cos(math.radians((lat0 + lat1) / 2)))
    c = math.cos(math.radians((lat0 + lat1) / 2))
    h = round((lat1 - lat0) * k)
    return (lambda lon, lat: ((lon - lon0) * c * k, (lat1 - lat) * k)), w, h


def rings_of(el):
    """All coordinate rings/segments of a way or relation (member ways)."""
    if el['type'] == 'way':
        return [el.get('geometry') or []]
    return [m.get('geometry') or [] for m in el.get('members', []) if m.get('type') == 'way']


def fill_polygon(grid, w, h, proj, el, code, only_if=None, min_size=0):
    segs = []
    minx = miny = 1e9
    maxx = maxy = -1e9
    for ring in rings_of(el):
        pts = [proj(p['lon'], p['lat']) for p in ring if p]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            segs.append((x0, y0, x1, y1))
        for x, y in pts:
            minx, maxx, miny, maxy = min(minx, x), max(maxx, x), min(miny, y), max(maxy, y)
    if not segs or maxx < 0 or minx > w or maxy < 0 or miny > h:
        return
    if max(maxx - minx, maxy - miny) < min_size:
        return
    # Even-odd scanline fill at pixel centres.
    filled = False
    for py in range(max(0, int(miny)), min(h, int(maxy) + 1)):
        yc = py + 0.5
        xs = []
        for x0, y0, x1, y1 in segs:
            if (y0 <= yc < y1) or (y1 <= yc < y0):
                xs.append(x0 + (yc - y0) * (x1 - x0) / (y1 - y0))
        xs.sort()
        for a, b in zip(xs[::2], xs[1::2]):
            for px in range(max(0, math.ceil(a - 0.5)), min(w, math.floor(b - 0.5) + 1)):
                if only_if is None or grid[py][px] in only_if:
                    grid[py][px] = code
                    filled = True
    # Keep tiny lakes visible as a single pixel.
    if not filled and code == 1 and (maxx - minx) > 0.35:
        cx, cy = int((minx + maxx) / 2), int((miny + maxy) / 2)
        if 0 <= cx < w and 0 <= cy < h:
            grid[cy][cx] = code


def draw_line(grid, w, h, proj, geom, code, only_if=None):
    pts = [proj(p['lon'], p['lat']) for p in geom if p]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for i in range(n + 1):
            x = int(x0 + (x1 - x0) * i / n)
            y = int(y0 + (y1 - y0) * i / n)
            if 0 <= x < w and 0 <= y < h and (only_if is None or grid[y][x] in only_if):
                grid[y][x] = code


def rle(row):
    out, prev, n = [], row[0], 0
    for c in row:
        if c == prev:
            n += 1
        else:
            out.append(f'{n}{CODES[prev]}')
            prev, n = c, 1
    out.append(f'{n}{CODES[prev]}')
    return ''.join(out)


def bake(name, files, bbox, w):
    lon0, lon1, lat0, lat1 = bbox
    proj, w, h = projector(lon0, lon1, lat0, lat1, w)
    grid = [[0] * w for _ in range(h)]
    els = []
    for f in files:
        print('loading', f, file=sys.stderr)
        els += json.load(open(os.path.join(DATA, f), encoding='utf8'))['elements']
    tag = lambda e, k: (e.get('tags') or {}).get(k)
    # Land cover first, then water, then lines on top.
    for e in els:
        if tag(e, 'natural') == 'wood' or tag(e, 'landuse') == 'forest':
            fill_polygon(grid, w, h, proj, e, 2)
    for e in els:
        if tag(e, 'natural') == 'wetland':
            fill_polygon(grid, w, h, proj, e, 3)
    for e in els:
        if tag(e, 'natural') == 'water':
            fill_polygon(grid, w, h, proj, e, 1, min_size=2.2 if name == 'region' else 0)
    for e in els:
        ww = tag(e, 'waterway')
        named = tag(e, 'name') or ''
        keep = (ww == 'river' and (name != 'region' or named in ('Namsen', 'Sanddøla', 'Luru', 'Tunnsjøelva', 'Lurua'))) or (name == 'detail' and ww == 'stream')
        if keep and e['type'] == 'way':
            draw_line(grid, w, h, proj, e.get('geometry') or [], 5, only_if={0, 2, 3, 4})
    # Roads last, so bridges keep them connected across rivers.
    for e in els:
        hw = tag(e, 'highway')
        if hw and e['type'] == 'way':
            draw_line(grid, w, h, proj, e.get('geometry') or [], 4)
    return {'w': w, 'h': h, 'bbox': bbox, 'rows': [rle(r) for r in grid]}


maps = {
    'region': bake('region', ['region-geom.json'], (11.45, 14.1, 63.95, 65.3), 152),
    'local': bake('local', ['local-geom.json', 'local-land.json'], (13.54, 13.99, 64.927, 65.034), 320),
    # Close-up around Godfisktjønna for chapters with short trips.
    'detail': bake('detail', ['local-geom.json', 'local-land.json'], (13.65, 13.79, 64.9757, 65.0090), 320),
}
with open(os.path.join(ROOT, 'game', 'mapdata.js'), 'w', encoding='utf8') as f:
    f.write('// Generated by tools/bake_map.py from OpenStreetMap data (© OpenStreetMap contributors, ODbL).\n')
    f.write('// Pixel codes: a land/open mountain, b water, c forest, d bog, e road, f river.\n')
    f.write('const MAPDATA = ' + json.dumps(maps, separators=(',', ':')) + ';\n')
print({k: (v['w'], v['h']) for k, v in maps.items()})
