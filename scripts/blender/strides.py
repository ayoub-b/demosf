"""Fit eight alternative armatures to the existing bodies and retarget their motions.
blender -b -t 3 --python-exit-code 1 -P scripts/blender/strides.py -- /tmp/strides.blend
Positions in metres. Convert y-up, forward -z to Blender's z-up, forward +y.
"""
import gzip, json, math, runpy, struct, sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector

path=Path(__file__).resolve()
output=Path(sys.argv[sys.argv.index('--')+1]).resolve() if '--' in sys.argv else None
sys.argv=sys.argv[:sys.argv.index('--')] if output else sys.argv
base=runpy.run_path(str(path.with_name('portraits.py')))
# New proportions and motion. Shin/thigh ratio, trunk length, shoulder width,
# pelvis width, arm length, spine inclination, opposing arm arc, elbow flex, yaw.
profiles={
 'karim':   (.89,.96,1.08,1.04,.96, 5,-7,14, 3),
 'khadija': (1.11,1.03,.96,.96,1.06, 2, 5, 6,-2),
 'nadia':   (1.09,1.06,1.07,1.02,1.06,-2, 7,11, 3),
 'youssef': (.93,.92,.89,.97,.94, 6,-5,18,-3),
 'salma':   (1.12,.98,.92,1.06,1.04, 4, 9, 9, 1),
 'hassan':  (.91,.98,1.03,1.09,.98, 8,-9,16,-2),
 'imane':   (.88,1.04,1.08,1.08,.96, 3,-4, 8, 2),
 'driss':   (1.07,1.02,.92,.93,1.05, 0, 5,15, 4)}
axis=np.array([[1,0,0],[0,0,-1],[0,1,0]])
def rotation(x,y=0,z=0):
    return np.array(Matrix.Rotation(math.radians(y),3,'Y') @
        Matrix.Rotation(math.radians(z),3,'Z') @ Matrix.Rotation(math.radians(x),3,'X'))

def transform(h,source,profile):
    leg,trunk,width,pelvis,arm,lean,swing,bend,twist=profile
    rest=np.array(h['joints'])
    # Offset a child from its parent's retargeted pivot. Never stretch the
    # skull, hands or shoes. The game still shares the original skin weights.
    scale=[]
    for bone in h['bones']:
        shape=(1,1,1)
        if bone=='hips': shape=(pelvis,trunk,pelvis)
        if bone in ['spine','chest'] or bone.startswith('clav'): shape=(width,trunk,1+(width-1)*.52)
        if bone.startswith(('uleg','lleg')): shape=(1+(pelvis-1)*.56,leg,leg)
        if bone.startswith(('uarm','farm')): shape=(arm,arm,arm)
        scale.append(np.diag(shape))
    scale=np.array(scale)
    bind=rest.copy()
    for i,parent in enumerate(h['parent']):
        if i==0: bind[i,1]+=(leg-1)*(rest[0,1]-rest[11,1])
        else: bind[i]=bind[parent]+scale[parent]@(rest[i]-rest[parent])
    weights=[]
    for frame,pose in enumerate(source):
        walk=frame<h['frames']
        seat=frame-h['frames'] in (6,7)
        phase=frame/h['frames']*2*math.pi
        sway=math.sin(phase) if walk else 0
        arc=math.cos(phase) if walk else 0
        # Redistribute weight through the trunk, then counter-rotate the head.
        torso=rotation(-lean*(.82 if walk else .53),twist*arc,twist*sway*.5)
        pivots=pose[:,:,:3]@rest[...,None]
        pivots=pivots[...,0]+pose[:,:,3]
        pos=pivots.copy()
        local=pose[:,:,:3].copy()
        for i,bone in enumerate(h['bones']):
            parent=h['parent'][i]
            if i==0:
                if not seat: pos[0,1]+=bind[0,1]-rest[0,1]
                continue
            if bone.startswith(('uleg','lleg','foot','toe')):
                # Foot placement and ground clearance do not depend on torso sway.
                if seat: continue
                pos[i]=pos[parent]+(pivots[i]-pivots[parent])*(leg if bone.startswith(('lleg','foot')) else 1)
                pos[i,0]=pivots[i,0]*pelvis
                continue
            pos[i]=pos[parent]+local[parent]@scale[parent]@pose[parent,:,:3].T@(pivots[i]-pivots[parent])
            if bone=='head': local[i]=rotation(-lean*.2,twist*arc*.2)@local[i]
            elif bone!='spine': local[i]=torso@local[i]
            if walk and bone.startswith(('uarm','farm','hand')):
                side=1 if bone.endswith('R') else -1
                elbow=bend*(.72+.28*side*arc) if not bone.startswith('uarm') else 0
                local[i]=rotation(side*swing*arc+elbow,0,side*(width-1)*16)@local[i]
        # Pin the support ankle on both halves of the cycle.
        if not seat:
            foot=min((11,19),key=lambda j:pivots[j,1])
            pos[:,1]+=pivots[foot,1]-pos[foot,1]
            assert abs(pos[foot,1]-pivots[foot,1])<1e-5
        linear=local@scale
        if seat:
            for i,bone in enumerate(h['bones']):
                if bone.startswith(('uleg','lleg','foot','toe')): linear[i]=pose[i,:,:3]
        packed=np.concatenate([linear,(pos-(linear@rest[...,None])[...,0])[...,None]],axis=-1)
        weights.append(packed)
    return bind,scale,np.array(weights)

def armature(name,h,bind,scale,frames,bones,weights):
    """Build the alternate rest mesh and key the walk for editing in Blender."""
    obj=bpy.data.objects[name]
    mesh=obj.data
    for b in h['bones']: obj.vertex_groups.new(name=b)
    rest=np.array(h['joints'])
    for v in mesh.vertices:
        p=axis.T@np.array(v.co)
        new=np.zeros(3)
        for j,k in zip(bones[v.index],weights[v.index]):
            if not k: continue
            new+=k*(bind[j]+scale[j]@(p-rest[j]))
            obj.vertex_groups[int(j)].add([v.index],float(k),'REPLACE')
        v.co=axis@new
    mesh.update()
    arm=bpy.data.armatures.new(name+' alternate')
    rig=bpy.data.objects.new(arm.name,arm)
    bpy.context.collection.objects.link(rig)
    rig.location=obj.location
    bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode='EDIT')
    for i,bone in enumerate(h['bones']):
        b=arm.edit_bones.new(bone)
        b.head=axis@bind[i]
        if i in h['parent']: b.tail=axis@bind[h['parent'].index(i)]
        else: b.tail=b.head+Vector((0,.09,0) if 'toe' in bone else (0,0,.1))
        if i: b.parent=arm.edit_bones[h['bones'][h['parent'][i]]]
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.modifiers.new('Skin','ARMATURE').object=rig
    rims=bpy.data.objects.get('Spectacles '+name)
    if rims:
        rims.location+=Vector(axis@(bind[4]-rest[4]))
        world=rims.matrix_world.copy()
        world.translation=rims.location
        rims.parent=rig
        rims.parent_type='BONE'
        rims.parent_bone='head'
        bpy.context.view_layer.update()
        rims.matrix_world=world
    for f in range(h['frames']+1):
        mats=[]
        for i,bone in enumerate(h['bones']):
            m=frames[f%h['frames'],i]
            R=m[:,:3]@np.linalg.inv(scale[i])
            at=m[:,:3]@rest[i]+m[:,3]
            M=Matrix(axis@R@axis.T).to_4x4()
            M.translation=axis@(at-R@bind[i])
            pose=rig.pose.bones[bone]
            local=pose.bone.matrix_local
            world=M@local
            mats.append(world)
            basis=local.inverted()@world
            if i:
                basis=local.inverted()@pose.parent.bone.matrix_local@mats[h['parent'][i]].inverted()@world
            pose.matrix_basis=basis
            pose.keyframe_insert('location',frame=f+1)
            pose.keyframe_insert('rotation_quaternion',frame=f+1)

blob=bytearray()
meta={}
for name,profile in profiles.items():
    raw=base['unpack'](name)
    start=4+struct.unpack_from('<I',raw)[0]
    h=json.loads(raw[4:start])
    def data(key,fmt,n):
        o,_,count=h['arrays'][key]
        return np.frombuffer(raw,fmt,count,start+o).reshape(-1,n)
    source=data('anim','<f4',12).reshape(-1,len(h['bones']),3,4)
    base['relax_sleeves'](h,source)
    bind,scale,frames=transform(h,source,profile)
    assert np.abs(frames).max()<3.99
    packed=np.rint(frames*8192).astype('<i2')
    meta[name]=[len(blob),packed.size,profile[0]]
    blob+=packed.tobytes()
    if output: armature(name,h,bind,scale,frames,data('bone','u1',4),data('wgt','u1',4)/255)
    print(name,bind[4]-np.array(h['joints'][4]))
table=json.dumps(meta,separators=(',',':')).encode()
table+=b' '*(-len(table)%4)
(base['ROOT']/'strides.bin').write_bytes(gzip.compress(struct.pack('<I',len(table))+table+blob,mtime=0))
if output:
    scene=bpy.context.scene
    scene.render.fps=30
    scene.frame_start=1
    scene.frame_end=32
    scene.frame_set(1)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(output),compress=True)
