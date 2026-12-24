"""The stone and ironwork of the Boulevard Mohammed V fronts: python facades.py <repo>/assets/facades.bin [preview.png]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tools import *
STONE = (1, 1, 1); IRON = (.030, .034, .036)
ogee = [(0, 0), (0, .05), (.03, .055), (.045, .035), (.075, .045), (.10, .075), (.125, .08), (.13, .05), (.13, 0)]  # the frame of a window
def arc(cx, cz, r, a0, a1, n): return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), 0, cz + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
def wall(x, z0, z1, hw=0, s=0, t=0):
    w = Part(); d = -.3
    if not hw: w.box(-x, x, d, 0, z0, z1); return w
    w.box(-x, -hw, d, 0, z0, z1); w.box(hw, x, d, 0, z0, z1); w.box(-hw, hw, d, 0, z0, s); w.box(-hw, hw, d, 0, t, z1); w.box(-hw, hw, d - .05, d, s, t); return w
def console(P, x, z, w, d, h, n=9, flutes=4):
    """A scrolled bracket: a volute at the top, an S down to the wall, fluted in front."""
    rows = []
    for i in range(n * 2 + 1):
        t = i / (n * 2); y = d * (1 - t) ** 1.5 * (1 + .10 * math.sin(t * math.pi * 2)) + .05 * math.sin(t * math.pi) + .035; zz = z - h * (t ** .85); k = flutes * 4; rows.append([(x - w / 2 + w * j / k, max(.004, y - .018 * abs(math.sin(j / k * math.pi * flutes)) ** .6 * min(1, 6 * t * (1 - t) + .1)), zz) for j in range(k + 1)])
    P.grid(rows); 
    for s in (-1, 1):
        e = [r[0] if s < 0 else r[-1] for r in rows]; a = P.add(e); b = P.add([(p[0], 0, p[2]) for p in e])
        for i in range(len(e) - 1): P.face(*((a + i, b + i, b + i + 1, a + i + 1) if s < 0 else (a + i + 1, b + i + 1, b + i, a + i)))
        for r, yy, zz in ((h * .13, d - h * .10, z - h * .13), (h * .085, .075, z - h * .87)): P.lathe_x(x + s * w / 2, yy, zz, r, .018 * s)
    P.box(x - w / 2 - .025, x + w / 2 + .025, 0, d + .05, z, z + .05, .010)
def lathe_x(P, x, y, z, r, t):
    if Part.plain: return
    prof = [(0, t * 1.3), (r * .30, t * 1.2), (r * .42, t * .5), (r * .62, t * .5), (r * .72, t), (r * .95, t), (r, 0)]
    P.grid([[(x + h, y + q * math.cos(a / 14 * math.tau), z + q * math.sin(a / 14 * math.tau)) for a in range(14)] for q, h in prof], close_u=True, flip=t > 0)
Part.lathe_x = lathe_x
def leaf(cx, cz, a, l, w, y=.05, th=.028): return Matrix.Translation((cx + math.cos(a) * l * .5, y, cz + math.sin(a) * l * .5)) @ Matrix.Rotation(-a, 4, 'Y') @ Matrix.Diagonal((l * .55, th, w * .5, 1))
def ball(x, y, z, r, sy=1): return Matrix.Translation((x, y, z)) @ Matrix.Diagonal((r, r * sy, r, 1))
def garland(x0, x1, z, sag, n=17, r=.045):
    o = []
    for i in range(n):
        t = i / (n - 1); x = x0 + (x1 - x0) * t; k = 4 * t * (1 - t); q = r * (.65 + .6 * k); zz = z - sag * k; o += [ball(x, .03 + q * .5, zz, q), ball(x + .02 * math.sin(i * 5), .05 + q * .8, zz + .02 * math.cos(i * 7), q * .6), leaf(x, zz, i * 2.4, q * 2.1, q * .9, .04 + q * .4)]
    return o
def put(P, vf): n = P.add(vf[0]); [P.face(*[n + i for i in f]) for f in vf[1]]

def shield(low):
    """The cartouche: an oval shield, a shell above, scrolls and fruit hanging below."""
    b = [Matrix.Translation((0, .05, 1.55)) @ Matrix.Diagonal((.25, .09, .33, 1))]
    b += [ball(.31 * math.cos(a) * (1 + .1 * math.cos(a * 4)), .05, 1.55 + .41 * math.sin(a), .042) for a in [i / 26 * math.tau for i in range(26)]]
    b += [leaf(0, 1.92, math.pi / 2 + k * .30, .36 - abs(k) * .022, .11, .075, .045) for k in range(-4, 5)] + [ball(0, .10, 1.93, .07)]
    for s in (-1, 1):
        b += [ball(s * (.36 + .13 * (1 - k / 14) * math.cos(k * .55)), .055, 1.82 + .13 * (1 - k / 14) * math.sin(k * .55), .035) for k in range(13)]
        b += [ball(s * (.33 + .10 * (1 - k / 12) * math.cos(-k * .6)), .05, 1.18 + .10 * (1 - k / 12) * math.sin(-k * .6), .03) for k in range(11)]
        b += [leaf(s * .30, 1.12, (-.9 if s > 0 else math.pi + .9), .36, .12, .05), leaf(s * .40, 1.60, (.35 if s > 0 else math.pi - .35), .22, .10, .045), leaf(s * .16, 1.02, -math.pi / 2 - s * -.35, .42, .11, .06)]
    for i in range(26):
        t = i / 25; w = .19 * (1 - t) + .02; b += [ball(w * math.sin(i * 2.4), .06 + .05 * (1 - t), 1.12 - .80 * t, .058 * (1 - t * .5)), leaf(0, 1.10 - .78 * t, -math.pi / 2 + 1.1 * math.sin(i * 1.9), .24 * (1 - t * .5), .085, .04)]
    P = Part(); put(P, sculpt(b, .015 if not low else .03, .30 if not low else .12, 2, .0)); return bake(P, wall(.8, 0, 2.6), 60, .8, .2)

def frame(hw, s, t, P, low, arched=False, ears=True):
    pr = ogee if not low else [(0, 0), (0, .05), (.12, .08), (.13, 0)]
    if arched: a = math.asin(min(1, hw / (hw * 1.35))); r = hw / math.sin(a); cz = t - r * math.cos(a) * 1; path = [(hw, 0, s)] + arc(0, cz, r, math.pi / 2 - a, math.pi / 2 + a, 10 if not low else 5) + [(-hw, 0, s)]
    else: path = [(hw, 0, s), (hw, 0, t), (-hw, 0, t), (-hw, 0, s)]
    P.sweep([(-u, w) for u, w in pr][::-1], path)
def key(P, z, h=.30, w=.20): P.grid([[(-w * .38, .10, z - .04), (w * .38, .10, z - .04)], [(-w * .5, .16, z + h), (w * .5, .16, z + h)]], flip=False); P.box(-w * .42, w * .42, 0, .12, z - .02, z + h * .9, .012)
crown = [(0, 0), (0, .02), (.03, .03), (.05, .07), (.075, .08), (.08, .12), (.12, .14), (.15, .19), (.17, .20), (.19, .20), (.20, 0)]
def straight(P, prof, x, z, ends=True): P.sweep([(u, w) for u, w in prof], [(x, 0, z), (-x, 0, z)][::-1] if False else [(-x, 0, z), (x, 0, z)])

def window(low):
    """A window with a sill: moulded frame, a hood on two little brackets, an apron with a garland."""
    hw, s, t = .62, .95, 2.45; P = Part(); frame(hw, s, t, P, low); P.box(-hw - .20, hw + .20, 0, .17, s - .11, s, .016)
    if not low:
        for q in (-1, 1): console(P, q * (hw + .05), s - .16, .13, .10, .26, 5, 2); console(P, q * (hw + .06), t + .30, .12, .13, .26, 5, 2)
        straight(P, [(u, w * 1.2) for u, w in crown], hw + .20, t + .34); key(P, t + .02, .30); put(P, sculpt(garland(-.42, .42, s - .24, .17), .016, .32, 2))
    else: P.box(-hw - .22, hw + .22, 0, .22, t + .36, t + .54); 
    return bake(P, wall(1.3, 0, 3.2, hw, s, t), 40)
def door(low):
    """A French window on a balcony, under a curved hood."""
    hw, s, t = .8, .08, 2.45; P = Part(); frame(hw, s, t, P, low)
    if not low:
        P.sweep([(u, w) for u, w in crown], [(-hw - .16, 0, t + .20)] + [(p[0], 0, p[2]) for p in arc(0, t - .4245, .8, math.pi - .896, .896, 12)] + [(hw + .16, 0, t + .20)])
        b = [Matrix.Translation((0, .05, t + .30)) @ Matrix.Diagonal((.13, .07, .15, 1))]
        for q in (-1, 1): b += [leaf(q * .12, t + .27, (-.12 if q > 0 else math.pi + .12), .34, .10, .04), leaf(q * .13, t + .33, (.42 if q > 0 else math.pi - .42), .25, .09, .04), ball(q * .42, .04, t + .24, .035)]
        put(P, sculpt(b, .016, .3, 2))
    else: P.box(-hw - .16, hw + .16, 0, .19, t + .20, t + .38)
    return bake(P, wall(1.4, 0, 3.2, hw, s, t), 40)
def shutters(low):
    """Two louvred leaves folded back against the wall."""
    P = Part(); P.paint((1, 1, 1), 1); hw, s, t = .62, .95, 2.45
    for q in (-1, 1):
        x0, x1 = (hw + .135, hw + .70) if q > 0 else (-hw - .70, -hw - .135); y = .035
        if low: P.box(x0, x1, y, y + .045, s - .02, t + .02); continue
        for a, b in ((x0, x0 + .07), (x1 - .07, x1)): P.box(a, b, y, y + .045, s - .02, t + .02, .005)
        for z0, z1 in ((s - .02, s + .09), (t - .07, t + .02), ((s + t) / 2 - .04, (s + t) / 2 + .04)): P.box(x0, x1, y, y + .043, z0, z1, .005)
        for k in range(26):
            z = s + .115 + k * .0505
            if abs(z - (s + t) / 2) < .06 or z > t - .1: continue
            P.grid([[(x0 + .06, y + .008, z + .040), (x1 - .06, y + .008, z + .040)], [(x0 + .06, y + .040, z), (x1 - .06, y + .040, z)]]); P.grid([[(x0 + .06, y + .040, z), (x1 - .06, y + .040, z)], [(x0 + .06, y + .040, z - .007), (x1 - .06, y + .040, z - .007)]])
        P.box(x0, x1, .004, .012, s, t)
    return bake(P, wall(1.6, .4, 3), 40, .7)
BAL = [(.052, 0), (.052, .035), (.036, .05), (.030, .075), (.050, .14), (.062, .21), (.058, .28), (.036, .38), (.026, .46), (.028, .50), (.042, .52), (.040, .56), (.052, .575), (.052, .61)]
def slab(P, x, d, low):
    e = [(0, 0), (-.03, .0), (-.06, .02), (-.10, .025), (-.11, .05), (-.16, .055), (-.17, .03), (-.21, .02), (-.22, -.02)] if not low else [(0, 0), (-.05, .0), (-.10, .04), (-.16, .055), (-.22, -.02)]
    path = [Vector((-x, 0, 0)), Vector((-x, d, 0)), Vector((x, d, 0)), Vector((x, 0, 0))]; rows = []
    for u, w in [(0, -.2)] + e: rows.append([(-x - w, 0, u), (-x - w, d + w, u), (x + w, d + w, u), (x + w, 0, u)])
    P.grid(rows, flip=False); n = P.add([(-x + .02, 0, -.22), (-x + .02, d - .02, -.22), (x - .02, d - .02, -.22), (x - .02, 0, -.22)]); P.face(n, n + 1, n + 2, n + 3)
def balcony(low, kind):
    """One bay wide, x = +-.5 of 2.96 m. kind: 'stone' turned balusters, 'iron' scrolls."""
    X, D = 1.48, .86; P = Part()
    if low == 2:
        P.box(-X, X, 0, D + .05, -.2, 0); [P.box(q * 1.08 - .11, q * 1.08 + .11, 0, .5, -.55, -.2) for q in (-1, 1)]
        if kind == 'stone': P.box(-X, X, D - .15, D, .70, .80); posts(P, [(k - 6) * .197 for k in range(13)] + [-X + .08, X - .08], D - .08, 0, .7, .05); [P.box(q * (X - .07) - .07, q * (X - .07) + .07, 0, D - .15, .70, .80) for q in (-1, 1)]
        else: P.paint(IRON, 0); P.box(-X, X, D - .07, D - .04, .92, .97); posts(P, [(k - 6.5) * .214 for k in range(14)], D - .05, 0, .92, .02); [P.box(q * (X - .055) - .02, q * (X - .055) + .02, 0, D - .05, .92, .97) for q in (-1, 1)]
        return bake(P, wall(2.2, -1.2, 2.8, .8, .08, 2.45), 40, .7)
    slab(P, X, D, low); [console(P, q * 1.08, -.22, .22, .66, .62, 9 if not low else 3, 4 if not low else 1) for q in (-1, 1)]
    if kind == 'stone':
        P.box(-X + .02, X - .02, D - .15, D - .01, 0, .07, .008); P.box(-X, X, D - .17, D + .012, .72, .80, .014); P.box(-X + .02, X - .02, D - .145, D - .02, .68, .72)
        for q in (-1, 1):
            P.box(q * (X - .085) - .085, q * (X - .085) + .085, D - .17, D, .07, .72, .008); P.box(q * (X - .06) - .05, q * (X - .06) + .05, 0, D - .17, 0, .07); P.box(q * (X - .07) - .07, q * (X - .07) + .07, 0, D - .17, .72, .80, .012)
            for k in range(3): P.lathe([(r, h + .07) for r, h in (BAL if not low else BAL[::3])], q * (X - .07), .12 + k * .21, 0, 8 if not low else 4)
        for k in range(13): P.lathe([(r, h + .07) for r, h in (BAL if not low else BAL[::3])], (k - 6) * .197, D - .08, 0, 9 if not low else 4)
    else:
        P.paint(IRON, 0); y = D - .06
        def bar(a, b, r=.011):
            a = Vector(a); b = Vector(b); t = (b - a).normalized(); u = t.orthogonal().normalized(); w = t.cross(u); P.grid([[a + (u * math.cos(k * math.pi / 2) + w * math.sin(k * math.pi / 2)) * r for k in range(4)], [b + (u * math.cos(k * math.pi / 2) + w * math.sin(k * math.pi / 2)) * r for k in range(4)]], close_u=True, flip=True)
        def curl(cx, cz, r, a0, turns, sx=1, yy=y):
            n = 12; q = [(cx + sx * r * (1 - .72 * i / n) * math.cos(a0 + turns * math.tau * i / n), yy, cz + r * (1 - .72 * i / n) * math.sin(a0 + turns * math.tau * i / n)) for i in range(n + 1)]; [bar(q[i], q[i + 1], .008) for i in range(n)]
        P.box(-X + .03, X - .03, y - .028, y + .028, .93, .965, .006 if not low else 0); [P.box(-X + .03, X - .03, y - .010, y + .010, z, z + .022) for z in (.07, .22, .80)]
        for q in (-1, 1): P.box(q * (X - .055) - .02, q * (X - .055) + .02, 0, y, .93, .965); P.box(q * (X - .055) - .01, q * (X - .055) + .01, 0, y, .07, .092); [bar((q * (X - .055), k * .11 + .06, .08), (q * (X - .055), k * .11 + .06, .94)) for k in range(7)]
        def belly(z): return y + (.10 * math.sin(math.pi * min(1, max(0, (z - .08) / .62))) ** 1.0 if .08 < z < .70 else 0)
        for k in range(27 if not low else 14):
            x = (k - 13) * .107 if not low else (k - 6.5) * .214; Z = [.08, .20, .34, .50, .66, .94] if not low else [.08, .34, .94]; [bar((x, belly(Z[i]), Z[i]), (x, belly(Z[i + 1]), Z[i + 1]), .0085 if not low else .012) for i in range(len(Z) - 1)]
        if not low:
            for k in range(13): x = (k - 6) * .214; curl(x + .052, .872, .040, 0, 1.1); curl(x - .052, .872, .040, 0, 1.1, -1)
            for k in range(7): x = (k - 3) * .40; curl(x + .085, .36, .085, math.pi, -1.2, 1, y + .105); curl(x - .085, .36, .085, math.pi, -1.2, -1, y + .105); curl(x + .06, .55, .06, math.pi, 1.2, 1, y + .085); curl(x - .06, .55, .06, math.pi, 1.2, -1, y + .085)
    return bake(P, wall(2.2, -1.2, 2.8, .8, .08, 2.45), 40, .7)
def posts(P, xs, y, z0, z1, w):
    """Far away a row of balusters is a row of flat slats."""
    for x in xs: P.grid([[(x - w, y, z1), (x + w, y, z1)], [(x - w, y, z0), (x + w, y, z0)]], flip=True)
def rail(low):
    """Two metres of balustrade for the long balconies; z = 0 on the slab, y = 0 at its edge."""
    P = Part(); X = 1.; P.box(-X, X, -.15, -.01, 0, .07, .008); P.box(-X, X, -.17, .02, .86, .95, .014); q = [(r, h * 1.26 + .07) for r, h in (BAL if not low else BAL[::3])]
    if low == 2: posts(P, [-X + .122 + k * .222 for k in range(9)], -.08, .07, .86, .045)
    else: [P.lathe(q, -X + .122 + k * .222, -.08, 0, 9 if not low else 4) for k in range(9)]
    return bake(P, None, 40, .7)
def bracket(low):
    P = Part(); console(P, 0, 0, .26, .72, .70, 9 if not low else 3, 4 if not low else 1); return bake(P, wall(.6, -1.2, 0), 40, .7)
def cornice(low):
    """The crown of the building, two metres of it: a bed mould, blocks, and a deep overhang. z = 0 is the underside."""
    P = Part(); X = 1.; pr = [(0, 0), (0, .05), (.05, .06), (.07, .10), (.10, .11), (.10, .13), (.24, .13), (.24, .52), (.31, .53), (.33, .57), (.40, .60), (.45, .66), (.48, .665), (.50, .60), (.53, 0)]
    P.sweep(pr if not low else [pr[i] for i in (0, 1, 5, 6, 7, 10, 12, 14)], [(-X, 0, 0), (X, 0, 0)], caps=False)
    for k in range(5): x = -X + .2 + k * .4; (console(P, x, .19, .15, .40, .20, 5, 2) if not low else P.box(x - .075, x + .075, .1, .46, .08, .24))
    if not low:
        for k in range(20): x = -X + .05 + k * .1; P.box(x - .03, x + .03, .10, .15, .05, .125)
    return bake(P, wall(1.4, -1, 1), 35, .9)
def frieze(low):
    """The band above the shops: a Greek key between two mouldings, two metres long."""
    P = Part(); X = 1.; P.sweep([(0, 0), (0, .10), (.03, .12), (.06, .11), (.07, .05), (.33, .05), (.34, .12), (.38, .14), (.42, .20), (.45, .21), (.46, 0)], [(-X, 0, 0), (X, 0, 0)], caps=False)
    if not low:
        for k in range(10):
            x = -X + .01 + k * .2
            for a, b, c, d in ((0, .19, .11, .135), (0, .025, .11, .29), (0, .15, .265, .29), (.125, .15, .175, .29), (.065, .15, .175, .20)): P.box(x + a, x + b, .05, .072, c, d, 0, None, False)
    return bake(P, wall(1.4, -1, 1), 35, .8)
def pilaster(low):
    """A fluted half column one storey high; z = 0 at the floor."""
    P = Part(); w = .19; k = 20 if not low else 4; row = [(-w + 2 * w * j / k, .085 - (.020 * abs(math.sin(j / k * math.pi * 5)) ** .5 if 0 < j < k and not low else 0)) for j in range(k + 1)]; row = [(-w, 0)] + row + [(w, 0)]
    P.grid([[(x, y, z) for x, y in row] for z in (3.2, 0)]); return bake(P, wall(1, -.5, 3.7), 35, .7)
def capital(low):
    P = Part(); b = []
    for j in range(2):
        for i in range(5 - j): x = (i - 2 + j * .5) * .092; b += [leaf(x, .02 + j * .15, math.pi / 2, .24, .09, .10 + j * .01, .035), ball(x, .16 + j * .01, .22 + j * .15, .030)]
    for q in (-1, 1): b += [ball(q * (.20 + .07 * (1 - k / 14) * math.cos(k * .6)), .12, .43 + .07 * (1 - k / 14) * math.sin(k * .6), .028) for k in range(13)]
    b += [Matrix.Translation((0, .06, .25)) @ Matrix.Diagonal((.20, .06, .26, 1))]; put(P, sculpt(b, .014 if not low else .03, .3 if not low else .1, 1)); P.box(-.27, .27, 0, .17, .50, .57, .014); P.box(-.215, .215, 0, .115, -.05, 0, .012); return bake(P, wall(1, -1, 1.2), 55, .7)
def loggia(low):
    """A bay of the gallery under the roof: three arches on small columns behind a balustrade; the shader draws the dark behind. 3.2 wide, z = 0 at the floor."""
    P = Part(); W, n = 3.2, 2; c = W / n; r = c / 2 - .13; t = 2.35 - r; k = 12 if not low else 6 if low == 1 else 4
    for i in range(n):
        x0 = -W / 2 + c * (i + .5); P.sweep([(-u, w) for u, w in [(-.0, .0), (0, .05), (.05, .06), (.06, .09), (.10, .09), (.11, 0)]][::-1], [(x0 + r, 0, t)] + [(x0 + p[0], 0, p[2]) for p in arc(0, t, r, 0, math.pi, k)] + [(x0 - r, 0, t)]); P.box(x0 - .07, x0 + .07, 0, .13, 2.36, 2.62, .012)
    if low == 2: posts(P, [-W / 2 + c * i for i in range(n + 1)], .06, .9, 2.4, .09); posts(P, [-W / 2 + (i + .5) * .2 for i in range(16)], .02, .1, .85, .045)
    for i in range(n + 1 if low != 2 else 0):
        x = -W / 2 + c * i; q = 1 if 0 < i < n else 0
        P.lathe([(.12, .92), (.12, .97), (.10, .99), (.105, 1.02), (.085, 1.05), (.088, 1.3), (.075, t - .20), (.09, t - .19), (.085, t - .16), (.13, t - .05), (.15, t - .04), (.15, t + .02)], x, .06, 0, 12 if not low else 6)
    P.box(-W / 2, W / 2, -.06, .10, .84, .93, .012); P.box(-W / 2, W / 2, -.04, .08, .03, .11, .010)
    for i in range(0 if low == 2 else 16 if not low else 8): P.lathe([(a, b * 1.18 + .11) for a, b in (BAL if not low else BAL[::3])], -W / 2 + (i + .5) * W / (16 if not low else 8), .02, 0, 8 if not low else 4)
    for i in range(n + 1): P.box(-W / 2 + c * i - .09, -W / 2 + c * i + .09, -.06, .11, .10, .85, .010)
    P.sweep([(0, 0), (0, .03), (.03, .06), (.06, .06), (.08, .10), (.12, .11), (.13, 0)], [(-W / 2, 0, 2.72), (W / 2, 0, 2.72)], caps=False)
    return bake(P, wall(2, 2.36, 3.4), 40, .7)
def pier(low):
    """A pillar of the covered walk: banded blocks, a plinth and a moulded top; 0.72 wide, 3.65 high."""
    P = Part(); w = .36; P.box(-w - .05, w + .05, -.3, .07, 0, .42, .015); H = 3.65; n = 6
    for i in range(n): z = .43 + i * .46; P.box(-w, w, -.3, .05, z, z + .435, .022)
    P.box(-w + .03, w - .03, -.3, .02, .4, 3.3); P.sweep([(0, 0), (0, .05), (.04, .07), (.08, .07), (.10, .11), (.14, .13), (.18, .13), (.20, 0)], [(-w - .02, 0, 3.22), (w + .02, 0, 3.22)]); P.box(-w, w, -.3, .05, 3.42, H, .01)
    return bake(P, wall(.3, 0, 3.6), 35, 1., .3)
def gable(low):
    """The curved crown with a round window that marks a corner, 4.4 wide."""
    P = Part(); R = 1.75; n = 28 if not low else 12; out = [(p[0], p[2]) for p in arc(0, 1.0, R, 0, math.pi, n)]; o2 = [(R + .15, 0)] + [(R, .5)] + out + [(-R, .5), (-R - .15, 0)]; hole = [(.52 * math.cos(math.pi * (i / (len(o2) - 1))), 1.45 + .52 * math.sin(math.pi * (i / (len(o2) - 1)))) for i in range(len(o2))]; low2 = [(.52 * math.cos(-math.pi * i / 14), 1.45 + .52 * math.sin(-math.pi * i / 14)) for i in range(15)]
    for y, fl in ((.12, False), (-.35, True)):
        P.grid([[(x, y, z) for x, z in o2], [(x, y, z) for x, z in hole]], flip=not fl); P.grid([[(R + .15 - (2 * R + .3) * i / 14, y, 0) for i in range(15)], [(x, y, z) for x, z in low2]], flip=fl)
    P.grid([[(x, .12, z) for x, z in o2], [(x, -.35, z) for x, z in o2]], flip=False); ring = [(.52 * math.cos(i / 24 * math.tau), 1.45 + .52 * math.sin(i / 24 * math.tau)) for i in range(25)]; P.grid([[(x, .12, z) for x, z in ring], [(x, -.35, z) for x, z in ring]], flip=True)
    P.sweep([(-.10, 0), (-.10, .12), (0, .20), (.08, .24), (.14, .34), (.20, .36), (.22, .30), (.22, -.45), (.0, -.45)], [(R + .5, .1, 1.0), (R + .02, .1, 1.0)][:0] + [(x, .1, z) for x, z in out][::-1]); [P.box(q * (R + .28) - .36, q * (R + .28) + .36, -.4, .42, .82, 1.02, .02) for q in (-1, 1)]; [P.box(q * (R + .28) - .24, q * (R + .28) + .24, -.35, .30, 0, .84, .02) for q in (-1, 1)]
    P.sweep([(u * 1.1, w * 1.1) for u, w in ogee], [(.52 * math.cos(-i / 24 * math.tau), .12, 1.45 + .52 * math.sin(-i / 24 * math.tau)) for i in range(24)], closed=True)
    if not low:
        b = []
        for q in (-1, 1): b += [m for m in garland(q * .62, q * 1.45, 1.75, .35, 13, .06)] + [leaf(q * .72, 1.0, (.2 if q > 0 else math.pi - .2) - q * .5 * k, .5, .15, .05, .05) for k in range(3)]
        b += [leaf(0, 2.15, math.pi / 2 + k * .32, .42, .14, .08, .06) for k in range(-3, 4)] + [ball(0, .14, 2.12, .1)]; put(P, sculpt([Matrix.Translation((0, .12, 0)) @ m for m in b], .024, .3, 2, .1))
    return bake(P, None, 40, .9)

if __name__ == '__main__':
    fresh(48); only = sys.argv[3].split(',') if len(sys.argv) > 3 else None; M = {}
    for name, f in dict(window=window, door=door, shutters=shutters, stone=lambda l: balcony(l, 'stone'), iron=lambda l: balcony(l, 'iron'), rail=rail, bracket=bracket, cornice=cornice, frieze=frieze, pilaster=pilaster, capital=capital, shield=shield, loggia=loggia, pier=pier, gable=gable).items():
        if only and name not in only: continue
        for lod in range(3 if name in ('rail', 'stone', 'iron', 'loggia') else 2): Part.plain = lod > 0; M[name + ('' if not lod else str(lod - 1))] = f(lod)
    write(sys.argv[1], M)
    if len(sys.argv) > 2:
        import preview; preview.sheet(M, sys.argv[2])
