"""Turn the Overture Maps layers of central Casablanca into data/city.json.

usage: python scripts/build_city.py <folder with the .parquet layers>
Coordinates: metres from ORIGIN, x east, z south, stored as decimetre integers,
each line or ring as [x0, z0, dx1, dz1, ...].
The city is made of the BOXES below; add one to add a district. If data/city.json exists, the buildings it has keep
their numbers (src/city.js knows some by number) and its infill, and only new ones are added behind them.
"""
import sys, re, json, math, hashlib, random
from collections import defaultdict
import pyarrow.parquet as pq
import shapely
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import transform, unary_union, linemerge
from shapely.strtree import STRtree

SRC = sys.argv[1].rstrip('/') + '/'
LON0, LAT0 = -7.620, 33.595
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110920
BOXES = [(-7.645, 33.575, -7.595, 33.615),  # the centre, from the mosque to Mers Sultan
         (-7.6745, 33.5550, -7.6290, 33.5905)]  # CIL, Casablanca Finance City, Beauséjour, Val Fleuri
P = lambda lon, lat: ((lon - LON0) * KX, -(lat - LAT0) * KZ)
AREAS = [box(*P(w, n), *P(e, s)) for w, s, e, n in BOXES]
AREA, FRAME = unary_union(AREAS), box(*unary_union(AREAS).bounds)
W, S, E, N = (f(b[i] for b in BOXES) for i, f in enumerate((min, min, max, max)))
def load(n, m=.003): return [r for r in pq.read_table(SRC + n + '.parquet').to_pylist() if r['bbox']['xmin'] < E + m and r['bbox']['xmax'] > W - m and r['bbox']['ymin'] < N + m and r['bbox']['ymax'] > S - m]
proj = lambda g: transform(lambda x, y, z=None: ((x - LON0) * KX, -(y - LAT0) * KZ), g)
geom = lambda r: proj(shapely.from_wkb(r['geometry']))
rnd = lambda r: random.Random(int(hashlib.md5(r['id'].encode()).hexdigest()[:8], 16))

def enc(coords):
    out, px, pz = [], 0, 0
    for x, z in (c[:2] for c in coords):
        a, b = round(x * 10), round(z * 10)
        if out and a == px and b == pz: continue
        out += [a - px, b - pz]; px, pz = a, b
    return out
ring = lambda r: enc(list(r.coords)[:-1])
def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [q for h in getattr(g, 'geoms', []) for q in polys(h)]
def lines(g):
    if g.is_empty: return []
    if g.geom_type == 'LineString': return [g]
    return [q for h in getattr(g, 'geoms', []) for q in lines(h)]
poly_out = lambda p: [ring(p.exterior)] + [ring(i) for i in p.interiors if Polygon(i).area > 4]

AR = re.compile(r'[\u0600-\u06ff][\u0600-\u06ff\s\d\-.،()]*')
def names(r):
    n = r['names'] or {}
    c = dict(n.get('common') or [])
    raw = n.get('primary') or ''
    ar = c.get('ar') or ' '.join(m.strip() for m in AR.findall(raw))
    fr = c.get('fr') or re.sub(r'\s+', ' ', re.sub(r'[\u0600-\u06ff\u2d30-\u2d7f]+', ' ', raw)).strip(' -/')
    return fr, ar.strip()

# ---- roads -----------------------------------------------------------------
WIDTH = dict(trunk=17, primary=14, secondary=11.5, tertiary=9, residential=7, unclassified=6.5, living_street=5,
             service=4.5, pedestrian=6, footway=2.4, steps=2.4, path=2, track=3, unknown=4, cycleway=2)
KIND = dict(trunk=0, primary=0, secondary=1, tertiary=2, residential=3, unclassified=3, living_street=4, service=4,
            unknown=4, track=4, pedestrian=5, footway=6, steps=6, path=6, cycleway=6)
raw_b = [(r, shapely.make_valid(geom(r))) for r in load('building') if not r['is_underground']]
btree = STRtree([g for _, g in raw_b])
segs, rails, trams = [], [], []
for r in load('segment'):
    g = geom(r)
    if r['subtype'] == 'rail':
        (trams if r['class'] == 'tram' else rails).append(g); continue
    if r['subtype'] != 'road': continue
    flags = {v for f in (r['road_flags'] or []) if not f['between'] for v in f['values']}
    if 'is_tunnel' in flags or 'is_under_construction' in flags: continue
    if r['subclass'] in ('sidewalk', 'crosswalk', 'parking_aisle'): continue
    oneway = any(a['access_type'] == 'denied' and (a.get('when') or {}).get('heading') == 'backward' for a in (r['access_restrictions'] or []))
    k, w = KIND.get(r['class'], 4), WIDTH.get(r['class'], 4)
    if oneway and k <= 2: w *= .72
    # a street is never wider than the gap between the houses along it
    n = max(2, int(g.length / 8)); ds = []
    for i in range(n + 1):
        p = g.interpolate(i / n, normalized=True)
        ds.append(p.distance(raw_b[btree.nearest(p)][1]))
    ds.sort(); gap = max(1.2, ds[int(len(ds) * .3)])
    if k <= 4: w = max(2.6, min(w, gap * 2 - (1.6 if gap > 2.6 else 0)))
    side = 0 if k >= 5 else max(0, min(4.5 if k <= 1 else 3 if k == 2 else 2.2, gap - w / 2))
    segs.append(dict(g=g, k=k, w=w, side=side, one=oneway, name=names(r), con=r['connectors'] or []))

nodes, nid, edges = [], {}, []
def node(cid, p):
    if cid not in nid: nid[cid] = len(nodes); nodes.append(p)
    return nid[cid]
nm_list, nm_id = [['', '']], {('', ''): 0}
todo = [(s, 0) for s in segs] + [(s, 1) for s in segs]
for s, late in todo:  # the first box first, so that adding a district leaves the numbers of the old streets alone
    key = s['name']
    L = s['g'].length
    cs = sorted(s['con'], key=lambda c: c['at'])
    for a, b in zip(cs, cs[1:]):
        part = shapely.ops.substring(s['g'], a['at'] * L, b['at'] * L)
        if part.geom_type != 'LineString' or part.length < .5: continue
        if not AREA.contains(part) or AREAS[0].contains(part) == bool(late): continue
        if key not in nm_id: nm_id[key] = len(nm_list); nm_list.append(list(key))
        part = part.simplify(.15)
        na, nb = node(a['connector_id'], part.coords[0]), node(b['connector_id'], part.coords[-1])
        edges.append([na, nb, s['k'], round(s['w'] * 10), round(s['side'] * 10), int(s['one']), nm_id[key], enc(part.coords)])
print('road edges', len(edges), 'nodes', len(nodes))

# ---- buildings -------------------------------------------------------------
MEDINA = Polygon([P(*c) for c in [(-7.6245, 33.6030), (-7.6190, 33.6048), (-7.6145, 33.6020), (-7.6135, 33.5985), (-7.6165, 33.5965), (-7.6205, 33.5975), (-7.6240, 33.6000)]])
DECO = Point(P(-7.6125, 33.5925))
ANFA = Polygon([(-4650, 3060), (-4120, 3160), (-3850, 3090), (-3710, 3115), (-3060, 3250), (-2950, 4437), (-4650, 4437)])  # the old airfield, being built over
HAND = [  # drawn by hand in src/landmarks.js: the mapped footprint is left out
    'Mosquée Hassan II', 'Cathédrale du Sacré-Coeur', 'Marché central', 'La coupole du Parc de la Ligue Arabe']
carve = [s['g'].buffer(max(1.3, min(s['w'] / 2, 3)), cap_style='round') for s in segs if s['k'] <= 5]
ctree = STRtree(carve)
buildings, hand = [], {}
for r, g in raw_b:
    nm = (r['names'] or {}).get('primary') or ''
    hit = next((h for h in HAND if nm.startswith(h)), None)
    if not hit and g.area > 5000 and g.contains(Point(677, -498)): hit = 'Casa-Port'
    if hit: hand[hit] = g; continue
    if r['class'] == 'roof' or not AREA.contains(g.centroid): continue
    R = rnd(r)
    near = [carve[i] for i in ctree.query(g, predicate='intersects')]
    if near: g = g.difference(unary_union(near)).buffer(-.3).buffer(.3, join_style='mitre')
    c, a = g.centroid, g.area
    if a < 9: continue
    med, deco = MEDINA.contains(c), c.distance(DECO)
    h = r['height'] or (r['num_floors'] and r['num_floors'] * 3.2 + 1)
    if not h:
        if med: f = R.choice([2, 2, 3, 3, 3, 4])
        elif r['class'] == 'house': f = R.choice([2, 2, 3])
        elif a < 60: f = R.choice([1, 2, 3])
        elif ANFA.contains(c): f = R.choice([5, 6, 7, 8]) if a > 500 else R.choice([4, 5, 6]) if a > 150 else 2
        elif deco < 950: f = R.choice([4, 5, 5, 6, 6, 7, 8]) if a > 130 else R.choice([3, 4, 5])
        elif a > 4000: f = 3
        else: f = R.choice([3, 4, 4, 5, 5, 6]) if a > 130 else R.choice([2, 3, 4])
        if r['class'] in ('school', 'warehouse', 'retail'): f = min(f, 3)
        h = f * 3.2 + 1
    port = c.x > 500 and c.y < -650 or c.x > 1500 and c.y < -200
    st = 0 if med else 4 if (r['class'] == 'warehouse' or port and a > 500 and h < 30) else 3 if h > 42 or r['class'] == 'office' and h > 24 or ANFA.contains(c) and a > 150 \
        else 1 if deco < 950 else 5 if r['class'] == 'house' and h < 12 else 2
    for p in polys(g):
        if p.area < 9: continue
        p = shapely.geometry.polygon.orient(p.simplify(.25), 1)
        if p.is_valid and not p.is_empty: buildings.append([round(h * 10), st, R.randrange(256), poly_out(p)])
print('buildings', len(buildings), 'by hand', list(hand))

old = None
try: old = json.load(open('data/city.json'))
except FileNotFoundError: pass
if old:
    def centre(b):
        x = z = X = Z = 0
        for i in range(0, len(b[3][0]), 2): x += b[3][0][i]; z += b[3][0][i + 1]; X += x; Z += z
        n = len(b[3][0]) / 2; return X / n / 10, Z / n / 10
    spots = defaultdict(list)
    for i, b in enumerate(buildings): c = centre(b); spots[round(c[0] / 4), round(c[1] / 4)].append((c, i))
    used, lost = set(), 0
    for b in old['buildings']:
        c, best = centre(b), None
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for q, n in spots[round(c[0] / 4) + i, round(c[1] / 4) + j]:
                    d = math.dist(c, q)
                    if d < 2.5 and n not in used and (best is None or d < best[0]): best = (d, n)
        if best: used.add(best[1])
        else: lost += 1
    print('buildings kept', len(old['buildings']), 'of which gone from the map', lost)
    buildings = old['buildings'] + [b for i, b in enumerate(buildings) if i not in used]

# ---- ground ----------------------------------------------------------------
layers = defaultdict(list)
def add(kind, g):
    for p in polys(shapely.make_valid(g).intersection(FRAME if kind == 'sea' else AREA)):
        p = p.simplify(.3)
        if p.area > 12: layers[kind].append(p)
add('dirt', ANFA.buffer(-20))
for r in load('water'):
    g = geom(r)
    if 'Polygon' in g.geom_type: add('sea' if r['class'] in ('ocean',) else 'pool', g)
for r in load('land_use') + load('land'):
    g, c = geom(r), r['class']
    if 'Polygon' not in g.geom_type: continue
    k = 'green' if c in ('grass', 'garden', 'park', 'meadow', 'grassland', 'forest', 'scrub', 'cemetery', 'playground') else 'plaza' if c in ('pedestrian', 'plaza') \
        else 'pitch' if c in ('pitch', 'track') else 'dirt' if c in ('construction', 'brownfield') else 'sand' if c in ('beach', 'sand') else None
    if k: add(k, g)
trees, signals, crossings, walls, lampsx, fountains, stops = [], [], [], [], [], [], []
bt = STRtree([g for _, g in raw_b]); inside = lambda p: len(bt.query(p, predicate='within')) > 0
for r in load('land'):
    g = geom(r)
    if r['class'] == 'tree': trees.append(g)
    if r['class'] == 'tree_row': trees += [g.interpolate(d) for d in range(0, int(g.length) + 1, 9)]
for r in load('infrastructure'):
    g, c = geom(r), r['class']
    if not AREA.contains(g): continue
    if g.geom_type == 'Point':
        {'crossing': crossings, 'traffic_signals': signals, 'fountain': fountains, 'bus_stop': stops}.get(c, []).append(g)
    elif c in ('wall', 'retaining_wall', 'hedge') and g.geom_type == 'LineString': walls.append((c == 'hedge', g))
    elif c == 'parking' and 'Polygon' in g.geom_type: add('parking', g)
    elif c == 'fountain': fountains.append(g.centroid)
onroad = STRtree([s['g'].buffer(max(1, s['w'] / 2 - .2)) for s in segs if s['k'] <= 5])
trees = [t for t in trees if AREA.contains(t) and not inside(t) and len(onroad.query(t, predicate='within')) == 0]
wcut = unary_union([s['g'].buffer(s['w'] / 2 + .4) for s in segs])
walls = [(h, l) for h, g in walls for l in lines(g.difference(wcut)) if l.length > 1.5]

# ---- trams: the pieces joined into lines a train can run along -----------------
def join(gs, tol=.6):
    m = linemerge([l for g in gs for l in lines(g.intersection(AREA))])
    return sorted((l for l in lines(m)), key=lambda l: -l.length)
tl = join(trams)
print('trams', [round(l.length) for l in tl], 'rail', [round(l.length) for l in join(rails)][:6])

P1 = lambda p: [round(p.x * 10), round(p.y * 10)]
city = dict(
    source='Overture Maps 2026-12-16.0, with data © OpenStreetMap contributors (ODbL)', bounds=[round(v) for v in FRAME.bounds], areas=[[round(v) for v in a.bounds] for a in AREAS],
    names=nm_list, nodes=enc(nodes), edges=edges, buildings=buildings,
    ground={k: [poly_out(p) for p in v] for k, v in layers.items()},
    trees=[P1(p) for p in trees], signals=[P1(p) for p in signals], crossings=[P1(p) for p in crossings], fountains=[P1(p) for p in fountains], stops=[P1(p) for p in stops],
    walls=[[int(h), enc(l.simplify(.2).coords)] for h, l in walls],
    trams=[enc(l.simplify(.1).coords) for l in tl], rails=[enc(l.simplify(.2).coords) for l in join(rails)])
if old: city['infill'] = old['infill']; city['filled'] = old.get('filled') or old.get('areas') or [old['bounds']]
def dump(v, d=0):
    if d < 2 and isinstance(v, dict): return '{\n' + ',\n'.join(json.dumps(k) + ':' + dump(x, d + 1) for k, x in v.items()) + '\n}'
    if isinstance(v, list) and v and isinstance(v[0], list): return '[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in v) + '\n]'
    return json.dumps(v, ensure_ascii=False, separators=(',', ':'))
open('data/city.json', 'w').write(dump(city))

if '--report' in sys.argv:
    print({k: len(v) for k, v in layers.items()}, 'sea', round(sum(p.area for p in layers['sea'])), 'trees', len(trees), 'walls', len(walls))
    def rect(g):
        m = g.minimum_rotated_rectangle; c = list(m.exterior.coords); e = [(math.dist(c[i], c[i + 1]), math.degrees(math.atan2(c[i + 1][1] - c[i][1], c[i + 1][0] - c[i][0]))) for i in (0, 1)]
        return 'c', round(g.centroid.x), round(g.centroid.y), 'rect', [(round(a), round(b)) for a, b in e]
    for k, g in hand.items(): print(k, rect(g), [(round(x), round(z)) for x, z in g.exterior.coords][:30] if g.geom_type == 'Polygon' else '')
    for lbl, lo, la, rad in [('twin', -7.6322, 33.5864, 110), ('station', -7.61275, 33.59945, 130), ('clock', -7.61723, 33.5969, 40), ('unsq', -7.6181, 33.5953, 110), ('m5', -7.61849, 33.59127, 130)]:
        c = Point(P(lo, la)); print('==', lbl, round(c.x), round(c.y))
        for r, g in raw_b:
            if g.distance(c) < rad and g.area > 500: print('  ', (r['names'] or {}).get('primary'), r['height'], r['num_floors'], round(g.area), rect(g))
    for r in load('building_part'):
        g = geom(r); 
        if g.centroid.distance(Point(P(-7.6325, 33.6084))) < 250 or g.centroid.distance(Point(P(-7.6322, 33.5864))) < 130: print('part', r['height'], r['min_height'], r['num_floors'], r['roof_shape'], round(g.area), rect(g))
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    from matplotlib.collections import PolyCollection, LineCollection
    f, ax = plt.subplots(figsize=(15, 14)); 
    for k, col in dict(sea='#8bd', green='#9c7', plaza='#edb', pitch='#7b6', dirt='#cb9', parking='#ccc', pool='#6cf').items(): ax.add_collection(PolyCollection([list(p.exterior.coords) for p in layers[k]], facecolor=col))
    ax.add_collection(LineCollection([list(s['g'].coords) for s in segs], linewidths=[s['w'] / 8 for s in segs], colors='#666'))
    ax.add_collection(PolyCollection([list(g.exterior.coords) for _, g in raw_b if g.geom_type == 'Polygon'], facecolor='#b65'))
    for l in tl: ax.plot(*l.xy, 'r', lw=1.5)
    b = AREA.bounds; ax.set_xlim(b[0], b[2]); ax.set_ylim(b[3], b[1]); ax.set_aspect('equal'); f.tight_layout(); f.savefig(SRC + 'map.png', dpi=75)
