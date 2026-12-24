"""Shared helpers for the models made in Blender (pip install bpy). x runs along the wall, y sticks out of it, z is up.
Every model is baked: the shade in its corners goes into the vertex colours, then everything is packed into one small file for the game."""
import bpy, bmesh, math, json, struct, sys
from mathutils import Vector, Matrix, noise
import numpy as np

def fresh(samples=48, reach=.7):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.render.bake.target = 'VERTEX_COLORS'
    w = bpy.data.worlds.new('w'); s.world = w; w.light_settings.distance = reach

class Part:
    plain = False  # the coarse versions have no bevels
    """Collects faces; `tint` 1 takes the colour of the building, `col` multiplies it."""
    def __init__(self): self.v = []; self.f = []; self.c = []; self.t = []; self.col = (1, 1, 1); self.tint = 1.
    def paint(self, col, tint=0.): self.col = col; self.tint = tint; return self
    def face(self, *i): self.f.append(i); self.c.append(self.col); self.t.append(self.tint)
    def add(self, pts): n = len(self.v); self.v += [tuple(p) for p in pts]; return n
    def grid(self, rows, close_u=False, close_v=False, flip=False):
        """rows of points, joined into a skin"""
        R = len(rows); C = len(rows[0]); n = self.add([p for r in rows for p in r])
        for i in range(R if close_v else R - 1):
            for j in range(C if close_u else C - 1):
                a, b, c, d = n + i * C + j, n + i * C + (j + 1) % C, n + (i + 1) % R * C + (j + 1) % C, n + (i + 1) % R * C + j
                self.face(*((d, c, b, a) if flip else (a, b, c, d)))
        return n
    def box(self, x0, x1, y0, y1, z0, z1, bevel=.0, m=None, back=True):
        """A box, with a small bevel so that edges catch the light."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); 
        for v in bm.verts: v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
        if bevel and not Part.plain: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect='EDGES')
        self.bm(bm, m, y0 if not back else None)
    def bm(self, bm, m=None, skip=None):
        bm.verts.ensure_lookup_table(); bm.verts.index_update(); n = self.add([(m @ v.co) if m else v.co for v in bm.verts])
        for f in bm.faces:
            if skip is not None and all(abs(v.co.y - skip) < 1e-5 for v in f.verts): continue
            self.face(*[n + v.index for v in f.verts])
        bm.free()
    def lathe(self, prof, x, y, z, seg=10, sx=1, sy=1):
        """prof: radius, height pairs from the bottom up"""
        self.grid([[(x + r * math.cos(a / seg * math.tau) * sx, y + r * math.sin(a / seg * math.tau) * sy, z + h) for a in range(seg)] for r, h in prof], close_u=True)
    def sweep(self, prof, path, out=(0, 1, 0), closed=False, caps=True):
        """Runs a moulding along a path in the wall's plane. prof: (up, when the path runs to the right; out of the wall)."""
        P = [Vector(p) for p in path]; O = Vector(out); rows = []
        for i, p in enumerate(P):
            a = (p - P[i - 1]).normalized() if i or closed else None; b = (P[(i + 1) % len(P)] - p).normalized() if i < len(P) - 1 or closed else None; a = a or b; b = b or a
            s = (a + b).cross(O).normalized(); k = 1 / max(.35, s.dot(a.cross(O).normalized())); rows.append([p + s * u * k + O * w for u, w in prof])
        n = self.grid(rows, close_v=closed); C = len(prof)
        if caps and not closed: self.face(*[n + j for j in range(C)][::-1]); self.face(*[n + (len(P) - 1) * C + j for j in range(C)])
    def mesh(self, name='p'):
        me = bpy.data.meshes.new(name); me.from_pydata(self.v, [], self.f); me.update()
        bm = bmesh.new(); bm.from_mesh(me); k = bm.faces.layers.int.new('k'); bm.faces.ensure_lookup_table()
        for i, f in enumerate(bm.faces): f[k] = i
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-4); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free(); return me

def sculpt(blobs, voxel=.012, keep=.25, smooth=4, cut=0.):
    """Melts blobs (matrix, squash) into one carved piece. Returns vertices and faces, cut flat at the wall (y = cut)."""
    bm = bmesh.new()
    for m in blobs: bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1, matrix=m)
    me = bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(o)
    for kind, kw in (('REMESH', dict(mode='VOXEL', voxel_size=voxel)), ('SMOOTH', dict(factor=.5, iterations=smooth)), ('DECIMATE', dict(ratio=keep))):
        m = o.modifiers.new(kind, kind); [setattr(m, k, v) for k, v in kw.items()]
    d = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(d).to_mesh(); V = [v.co.copy() for v in e.vertices]; F = [tuple(p.vertices) for p in e.polygons if not all(e.vertices[i].co.y < cut - .001 for i in p.vertices)]; bpy.data.objects.remove(o); return V, F

def bake(part, behind=None, angle=38, dirt=.5, dark=.30, lift=1.):
    """Shade in the corners, dust on the ledges. behind: a Part that only throws shade. Gives arrays ready to pack."""
    me = part.mesh(); K = [0] * len(me.polygons); me.attributes['k'].data.foreach_get('value', K); o = bpy.data.objects.new('p', me); sc = bpy.context.scene; sc.collection.objects.link(o)
    others = []
    if behind: b = bpy.data.objects.new('b', behind.mesh()); sc.collection.objects.link(b); others.append(b)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(angle))
    a = me.color_attributes.new('ao', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = a; mat = bpy.data.materials.new('m'); me.materials.append(mat)
    for q in bpy.context.selected_objects: q.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='AO')
    n = len(me.loops); ao = np.zeros(n * 4); me.color_attributes['ao'].data.foreach_get('color', ao); ao = ao.reshape(-1, 4)[:, 0]; vi = np.zeros(n, int); me.loops.foreach_get('vertex_index', vi); co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); P = co.reshape(-1, 3)[vi]
    N = np.array([c.vector[:] for c in me.corner_normals]); poly = np.repeat(np.arange(len(me.polygons)), 3); C = np.array([part.c[K[i]] for i in range(len(me.polygons))], float)[poly]; T = np.array([part.t[K[i]] for i in range(len(me.polygons))], float)[poly]
    ao = np.clip(ao * lift, 0, 1); shade = dark + (1 - dark) * ao ** 1.15
    grime = np.array([noise.noise(Vector(p) * 2.3) * .5 + noise.noise(Vector(p) * 9) * .3 + .5 for p in P]); d = np.clip((1 - ao) * 1.1 + np.clip(N[:, 2], 0, 1) * .35 - .25, 0, 1) * grime * dirt * (T * .8 + .2)
    C = C * shade[:, None] * (1 - d[:, None] * np.array([.42, .50, .60]))
    # join equal corners again
    pack = np.concatenate([np.round(P * 2000), np.round(N * 40), np.round(C * 60), T[:, None]], 1); _, first, inv = np.unique(pack, axis=0, return_index=True, return_inverse=True)
    for q in others + [o]: bpy.data.objects.remove(q)
    return dict(p=P[first], n=N[first], c=C[first], t=T[first], i=inv.reshape(-1))

def write(path, models):
    """header length, header, then for each model: positions (int16, scaled), normals and tint (int8 x4), colours (uint16 x4), indices. Turned to the game's axes: x, up, minus out."""
    head = {}; blob = b''
    for name, m in models.items():
        p = m['p'][:, [0, 2, 1]] * [1, 1, -1]; n = m['n'][:, [0, 2, 1]] * [1, 1, -1]; s = float(np.abs(p).max()) / 32767; at = len(blob); N = len(p); I = m['i'].astype('<u2' if N < 65536 else '<u4')
        blob += np.concatenate([np.round(p / s), np.zeros((N, 1))], 1).astype('<i2').tobytes() + np.concatenate([np.round(n * 127), m['t'][:, None] * 127], 1).astype('i1').tobytes() + np.concatenate([np.round(np.clip(m['c'], 0, 1) * 65535), np.zeros((N, 1))], 1).astype('<u2').tobytes() + I.tobytes(); blob += b'\0' * (-len(blob) % 4)
        head[name] = [at, N, len(I), s]; print(f'{name}: {len(I) // 3} triangles, {N} points')
    h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); open(path, 'wb').write(struct.pack('<I', len(h)) + h + blob); print(path, 4 + len(h) + len(blob), 'bytes')
