"""Draws the finished models side by side, as a check."""
from tools import *
def sheet(M, path, w=2000, h=1100, cols=9, step=3.6):
    s = bpy.context.scene; s.cycles.samples = 24; names = list(M)
    for i, k in enumerate(names):
        m = M[k]; me = bpy.data.meshes.new(k); me.from_pydata(m['p'].tolist(), [], m['i'].reshape(-1, 3).tolist()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.normals_split_custom_set_from_vertices(m['n'].tolist()); a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([m['c'], np.ones((len(m['c']), 1))], 1).ravel())
        o = bpy.data.objects.new(k, me); s.collection.objects.link(o); o.location = ((i % cols - cols / 2 + .5) * step, 0, -(i // cols) * 4.6); mat = bpy.data.materials.new('p'); mat.use_nodes = True; n = mat.node_tree; c = n.nodes.new('ShaderNodeVertexColor'); c.layer_name = 'c'; n.links.new(c.outputs[0], n.nodes['Principled BSDF'].inputs['Base Color']); me.materials.append(mat)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, -.01, 0), rotation=(math.pi / 2, 0, 0)); L = bpy.data.lights.new('l', 'SUN'); L.energy = 3; q = bpy.data.objects.new('l', L); s.collection.objects.link(q); q.rotation_euler = (math.radians(50), 0, math.radians(180 - 35)); rows = (len(names) - 1) // cols + 1
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = cols * step; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); z = 1.4 - (rows - 1) * 2.3; o.location = (6, 30, z + 6); o.rotation_euler = (Vector((0, 0, z)) - o.location).to_track_quat('-Z', 'Y').to_euler(); s.camera = o
    w_ = s.world; w_.use_nodes = True; w_.node_tree.nodes['Background'].inputs[0].default_value = (.5, .62, .8, 1); w_.node_tree.nodes['Background'].inputs[1].default_value = .7; s.view_settings.view_transform = 'Standard'; s.render.resolution_x = w; s.render.resolution_y = h; s.render.filepath = path; bpy.ops.render.render(write_still=True)
