"""Turn the Overture Maps places and divisions into data/places.json, the list behind the search box.

usage: python scripts/build_places.py <folder with place, division and building .parquet>
{kinds: [...], areas: [[fr, ar, x, z], ...], list: [[name, kind, x, z], ...]}, metres as in data/city.json.
Only places that anyone may walk into, or that serve as a landmark; no private practices, no phone numbers or addresses.
"""
import sys, re, json, math, unicodedata
import pyarrow.parquet as pq

SRC = sys.argv[1].rstrip('/') + '/'
LON0, LAT0 = -7.620, 33.595
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110920
W, S, E, N = -7.690, 33.545, -7.585, 33.620
load = lambda n: pq.read_table(SRC + n + '.parquet').to_pylist()
at = lambda b: (round(((b['xmin'] + b['xmax']) / 2 - LON0) * KX), round(-((b['ymin'] + b['ymax']) / 2 - LAT0) * KZ))
inside = lambda b: W < b['xmin'] < E and S < b['ymin'] < N
KINDS = dict(cafe='cafe coffee_shop tea_house non_alcoholic_beverage_venue smoothie_juice_bar', eat='restaurant casual_eatery fast_food_restaurant', hotel='hotel resort',
             mosque='muslim_place_of_worship', worship='christian_place_of_worship jewish_place_of_worship', health='hospital pharmacy_and_drug_store emergency_department',
             school='college_university high_school', shop='shopping_mall farmers_market', park='park public_plaza beach amusement_park',
             sport='stadium_arena sport_or_fitness_facility swimming_pool gym', culture='museum art_gallery theatre_venue movie_theater library cultural_center historic_site monument',
             office='government_office courthouse embassy police_station public_utility', station='train_station', tower='')
kind_of = {c: k for k, l in KINDS.items() for c in l.split()}
names = list(KINDS)
NOT = re.compile(r'@|https?:|www\.|\d{6,}|\bdr\b|\bdocteur|\bcabinet|\bm[eé]decin|\bavocat|unofficial|r[eé]seau linkium|à vendre|à louer|recrut|sage.femme|dental|laser|esth[eé]ti|parapharm', re.I)
plain = lambda s: re.sub(r'[^\w]+', ' ', ''.join(c for c in unicodedata.normalize('NFKD', s.lower()) if not unicodedata.combining(c))).strip()

out, seen = [], {}
def add(name, kind, x, z):
    name = re.sub(r'\s+', ' ', re.sub(r'[\u2d30-\u2d7f]+', ' ', name)).strip(' -–|,')
    if not 3 <= len(name) <= 46 or NOT.search(name) or not re.search(r'[A-Za-z\u0600-\u06ff]{3}', name) or re.search(r'[\u0400-\u04ff\u4e00-\u9fff]', name): return
    k = plain(name)
    if any(math.hypot(x - a, z - b) < 260 for a, b in seen.get(k, [])): return
    seen.setdefault(k, []).append((x, z)); out.append([name, names.index(kind), x, z])

for r in load('building'):
    n, b = (r['names'] or {}).get('primary'), r['bbox']
    if not n or not inside(b): continue
    h = r['height'] or (r['num_floors'] or 0) * 3.2
    k = 'mosque' if r['class'] == 'mosque' else 'tower' if h > 40 or re.search(r'\btower\b|^tour ', n, re.I) else None
    if k: add(n, k, *at(b))
LEAST = dict(cafe=.8, eat=.85, hotel=.7, health=.8, sport=.8, school=.75, office=.75)
for p in sorted(load('place'), key=lambda p: -p['confidence']):
    k, b = kind_of.get(p['basic_category']), p['bbox']
    if not k or not inside(b) or not p['names'] or p['confidence'] < LEAST.get(k, .6): continue
    if (p['operating_status'] or 'open') not in ('open', 'operating'): continue
    n = p['names']['primary']
    if k == 'health' and not re.search(r'clini|h[oô]pital|hospital|pharmac|maternit|chu\b|مستشفى|مصحة|صيدلية', n, re.I): continue
    add(n, k, *at(b))
areas, done = [], set()
for d in load('division'):
    b = d['bbox']; n = d['names'] or {}; c = dict(n.get('common') or [])
    if d['subtype'] not in ('neighborhood', 'microhood', 'macrohood') or not (-7.72 < b['xmin'] < -7.5 and 33.5 < b['ymin'] < 33.635): continue
    raw = n.get('primary') or ''; ar = c.get('ar') or ' '.join(re.findall(r'[\u0600-\u06ff]+', raw)); fr = c.get('fr') or re.sub(r'\s+', ' ', re.sub(r'[\u0600-\u06ff\u2d30-\u2d7f]+', ' ', raw)).strip()
    if not fr or re.match(r"(arrondissement|pr[eé]fecture|pachalik)", fr, re.I) or plain(fr) in done: continue
    done.add(plain(fr)); areas.append([fr, ar, *at(b)])
json.dump(dict(source='Overture Maps 2026-12-16.0', kinds=names, areas=areas, list=out), open('data/places.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import collections; print(len(areas), 'areas', len(out), 'places', dict(collections.Counter(names[o[1]] for o in out)))
