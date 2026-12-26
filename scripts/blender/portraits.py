"""Blender 4.3: fit a second UV set to the crowd and export the original rig + fitted mesh.
From the project root: blender -b -t 3 -P scripts/blender/portraits.py [-- output.blend]
The inputs are the original packed people and the eight fictional portraits.
"""
import base64, gzip, json, math, struct, sys
from pathlib import Path
import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2] / 'assets' / 'people'
# Centres of the eyes in the reference sheet, corresponding rest-pose eye
# heights/depths (millimetres), cheek width adjustment and chin projection.
CAST = [
    ('karim', 227,175,1728,151,-.025, 2),
    ('khadija',664,177,1414,156,.035,-1),
    ('nadia',1117,184,1520,126,-.035,0),
    ('youssef',1560,175,1690,146,.015,2),
    ('salma',233,618,1486,125,.025,1),
    ('driss',672,614,1658,146,.05,1),
    ('imane',1114,625,1659,134,-.02,0),
    ('hassan',1570,608,1626,138,.035,3)]
def blouse(raw):
    """Repair a collapsed right sleeve by tailoring both halves from the
    intact left panel. Keep existing body and cloth vertex IDs stable."""
    start=4+struct.unpack_from('<I',raw)[0]
    h=json.loads(raw[4:start])
    parts={}
    for key,(offset,t,count) in h['arrays'].items():
        dtype={'Int16Array':'<i2','Uint16Array':'<u2','Int8Array':'i1','Uint8Array':'u1','Float32Array':'<f4'}[t]
        a=np.frombuffer(raw,dtype,count,start+offset).copy()
        parts[key]=a if key in ('idx','anim') else a.reshape((-1,2 if key=='uv' else 4))
    P=parts['pos']
    ids=np.flatnonzero((P[:,3]==40)&(P[:,0]<0))
    # Add a little ease around the waistband to keep it tucked while turning.
    hem=ids[P[ids,1]<.93*8192]
    P[hem,1]-=160
    P[hem,2]=np.rint(P[hem,2]*1.09)
    copies={int(v):i+len(P) for i,v in enumerate(ids)}
    mid={}
    def seam(a,b):
        if P[a,0]==0: return a
        if P[b,0]==0: return b
        k=tuple(sorted((a,b)))
        if k not in mid: mid[k]=len(P)+len(ids)+len(mid)
        return mid[k]
    offset=0
    levels=[]
    for n in h['lods']:
        tris=parts['idx'][offset:offset+n].reshape(-1,3)
        offset+=n
        is_blouse=P[tris[:,0],3]==40
        panel=[]
        for tri in tris[is_blouse]:
            poly=[]
            for a,b in zip(tri,np.roll(tri,-1)):
                a,b=int(a),int(b)
                if P[a,0]<=0: poly.append(a)
                if (P[a,0]<0<P[b,0]) or (P[b,0]<0<P[a,0]): poly.append(seam(a,b))
            for i in range(1,len(poly)-1):
                face=[poly[0],poly[i],poly[i+1]]
                panel.extend([face,[copies.get(j,j) for j in reversed(face)]])
        levels.append(np.concatenate([tris[~is_blouse].ravel(),np.array(panel,dtype='<u2').ravel()]))
    parts['idx']=np.concatenate(levels)
    h['lods']=[a.size for a in levels]
    for key,arr in parts.items():
        if key in ('idx','anim'): continue
        mirrored=arr[ids].copy()
        if key in ('pos','nrm'): mirrored[:,0]*=-1
        if key=='bone':
            for i,name in enumerate(h['bones']):
                if name.endswith(('L','R')):
                    opposite=name[:-1]+('R' if name.endswith('L') else 'L')
                    mirrored[arr[ids]==i]=h['bones'].index(opposite)
        centre=[]
        for a,b in mid:
            t=P[a,0]/float(P[a,0]-P[b,0])
            if key in ('pos','nrm','uv'): centre.append(np.rint(arr[a]*(1-t)+arr[b]*t))
            else: centre.append(arr[a if t<.5 else b])
        parts[key]=np.concatenate([arr,mirrored,np.asarray(centre,dtype=arr.dtype)]).ravel()
    out=bytearray()
    for key,arr in parts.items():
        out+=bytes(-len(out)%4)
        h['arrays'][key]=[len(out),h['arrays'][key][1],arr.size]
        out+=arr.tobytes()
    meta=json.dumps(h,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    return bytearray(struct.pack('<I',len(meta))+meta+out)

def unpack(name):
    raw=bytearray(base64.b64decode(json.loads((ROOT/(name+'.json')).read_text())['base64']))
    return blouse(raw) if name=='nadia' else raw
def relax_sleeves(h,anim):
    """Turn the upper arms slightly outward at the shoulder pivot, keeping
    the elbow and wrist on the same chain through the walk and rest poses."""
    if h['name'] not in ('nadia','youssef'): return
    for side in 'LR':
        i=h['bones'].index('uarm'+side)
        pivot=np.array([*h['joints'][i],1.])
        angle=(.152 if h['name']=='nadia' else .074)*np.sign(pivot[0])
        c,s=math.cos(angle),math.sin(angle)
        rot=np.array([[c,-s,0],[s,c,0],[0,0,1]])
        for frame in [*range(h['frames']),h['frames'],h['frames']+3]:
            at=anim[frame,i]@pivot
            arm=anim[frame,i:i+3]
            arm[:]=rot@arm
            arm[:,:,3]+=at-rot@at

def smooth(a,b,x):
    t=min(1,max(0,(x-a)/(b-a)))
    return t*t*(3-2*t)

def frames(name,eye,depth):
    """Sweep thin rims, bridge and temples. Reuse the head bone and draw call."""
    curve=bpy.data.curves.new('Spectacles','CURVE')
    curve.dimensions='3D'
    curve.bevel_depth=.00165 if name=='driss' else .00138
    curve.bevel_resolution=0
    def tube(points,loop=False):
        line=curve.splines.new('POLY')
        line.points.add(len(points)-1)
        for k,(x,y,z) in enumerate(points):
            line.points[k].co=(x*.001,y*.001,z*.001,1)
        line.use_cyclic_u=loop
    for side in (-1,1):
        rim=[]
        for a in range(24):
            t=math.pi*a/12
            x=math.cos(t); y=math.sin(t)
            if name=='driss':
                x=math.copysign(abs(x)**.72,x)
                y=math.copysign(abs(y)**.72,y)
            rim.append((side*(34+x*25),depth+16-4*x,eye-5+19*y))
        tube(rim,True)
        tube([(side*59,depth+12,eye-1),(side*67,depth+4,eye),(side*73,depth-48,eye+2),
              (side*74,depth-90,eye+1),(side*74,depth-106,eye-11)])
    tube([(-11,depth+20,eye+2),(-5,depth+21,eye+6),(5,depth+21,eye+6),(11,depth+20,eye+2)])
    ob=bpy.data.objects.new('Spectacles '+name,curve)
    bpy.context.collection.objects.link(ob)
    ob.location=(index*.67,0,0)
    m=bpy.data.materials.new('Acetate')
    m.diffuse_color=(.054,.024,.014,1)
    curve.materials.append(m)
    bpy.context.view_layer.update()
    g=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    g.calc_loop_triangles()
    xyz=np.array([v.co[:] for v in g.vertices])[:,[0,2,1]]*[1,1,-1]
    normal=np.array([v.normal[:] for v in g.vertices])[:,[0,2,1]]*[1,1,-1]
    tri=np.array([t.vertices[:] for t in g.loop_triangles],'<u2')
    return xyz,normal,tri

def cap(name,height):
    """Sewn six-panel crown with a curved peak. Fit over different hair volumes."""
    big=name=='youssef'
    rx=.107 if big else .092
    rz=.133 if big else .119
    front=.047 if big else .049
    base=height-.094
    points=[]
    faces=[]
    for layer,(r,h) in enumerate([(1,0),(1,.013),(.986,.046),(.916,.076),(.714,.099),(.4,.111),(.02,.117)]):
        for k in range(18):
            a=math.pi*k/9
            points.append((rx*math.sin(a)*r,front+rz*math.cos(a)*r,base+h))
            if layer:
                i=(layer-1)*18+k
                j=(layer-1)*18+(k+1)%18
                faces.append((j,i,i+18,j+18))
    faces.append(tuple(reversed(range(108,126))))
    for layer in range(3):
        for k in range(11):
            a=(k-5)*.177
            points.append((math.sin(a)*rx*(.95+.065*layer),
                           front+rz*math.cos(a)+.038*layer-.012,
                           base+.008-.005*layer-.019*math.sin(a)**2))
            if layer and k:
                i=len(points)-1
                faces.append((i-12,i-11,i,i-1))
    mesh=bpy.data.meshes.new('Cotton cap')
    mesh.from_pydata(points,[],faces)
    mesh.update()
    mesh.calc_loop_triangles()
    xyz=np.array(points)[:,[0,2,1]]*[1,1,-1]
    normal=np.array([v.normal[:] for v in mesh.vertices])[:,[0,2,1]]*[1,1,-1]
    tri=np.array([t.vertices[:] for t in mesh.loop_triangles],'<u2')
    bpy.data.meshes.remove(mesh)
    return xyz,normal,tri

def pack_accessory(raw,h,start,data,geometry,code):
    xyz,norm,tri=geometry
    n=len(xyz)
    parts={}
    for key,(offset,t,count) in h['arrays'].items():
        dtype={'Int16Array':'<i2','Uint16Array':'<u2','Int8Array':'i1','Uint8Array':'u1','Float32Array':'<f4'}[t]
        a=np.frombuffer(raw,dtype,count,start+offset)
        if key=='idx':
            lo,mid=h['lods'][:2]
            extra=tri.ravel()+len(data)
            a=np.concatenate((a[:lo],extra,a[lo:lo+mid],extra,a[lo+mid:])).astype(dtype)
            h['lods'][:2]=[lo+extra.size,mid+extra.size]
        elif key!='anim':
            new=np.zeros((n,2 if key=='uv' else 4),dtype)
            if key=='pos':
                new[:,:3]=np.rint(xyz*8192)
                new[:,3]=code
            if key=='nrm': new[:,:3]=np.rint(norm*127)
            if key=='bone': new[:,0]=h['bones'].index('head')
            if key=='wgt': new[:,0]=255
            a=np.concatenate((a,new.ravel()))
        parts[key]=a
    out=bytearray()
    for key,arr in parts.items():
        out+=bytes(-len(out)%4)
        h['arrays'][key]=[len(out),h['arrays'][key][1],arr.size]
        out+=arr.tobytes()
    meta=json.dumps(h,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    return struct.pack('<I',len(meta))+meta+out,np.pad(data,((0,n),(0,0)))

bpy.ops.wm.read_factory_settings(use_empty=True)
sheet=bpy.data.images.load(str(ROOT/'portraits.webp'))
assert tuple(sheet.size)==(1774,887)
for index,(name,cx,cy,eye,depth,width,chin) in enumerate(CAST):
    raw=unpack(name)
    start=4+struct.unpack_from('<I',raw)[0]
    h=json.loads(raw[4:start])
    def array(key,fmt,n):
        o,_,count=h['arrays'][key]
        return np.frombuffer(raw,fmt,count,start+o).reshape((-1,n))
    relax_sleeves(h,array('anim','<f4',12).reshape(-1,len(h['bones']),3,4))
    P=array('pos','<i2',4)
    T=array('uv','<u2',2)/65535
    faces=array('idx','<u2',3)[:h['lods'][0]//3]
    # Convert the y-up game model to Blender, keeping vertex IDs for skinning.
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata((P[:,[0,2,1]]*[1,-1,1]/8192).tolist(),[],faces.tolist())
    mesh.update()
    ob=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(ob)
    ob.location=(index*.67,0,0)
    uv=mesh.uv_layers.new(name='Base')
    face=mesh.uv_layers.new(name='Portrait')
    mask=mesh.attributes.new('Projection','FLOAT','POINT')
    data=np.zeros((len(P),4),dtype='<u2')
    for v in mesh.vertices:
        i=v.index
        x,y,z=np.array(v.co)*1000
        down=eye-z
        # Limit the projection to the face, preserving hair, ears, scarf and neck.
        if P[i,3]!=0 or y<depth-55 or abs(x)>90 or not -115<down<139: continue
        if T[i,0]>.6667 and T[i,1]<.5: continue
        fall=smooth(depth-52,depth-10,y)*smooth(81,52,abs(x))*smooth(-96,-44,down)*smooth(124,92,down)
        if not fall: continue
        # Widen/narrow cheeks and lower jaw independently of the eye sockets.
        jaw=smooth(39,81,down)*fall
        v.co.x*=1+width*fall*math.exp(-((down-52)/44)**2)
        v.co.y+=chin*.001*jaw
        P[i,:3]=np.rint(np.array(v.co)[[0,2,1]]*[8192,8192,-8192])
        # Wrap across the cheekbones. Keep the existing eyeballs and brow geometry.
        scale=1.74 if index not in (1,2,4) else 1.83
        u=(cx-x*scale*(1+.085*(x/63)**2))/1774
        vtex=(cy+down*scale)/887
        data[i]=np.rint(np.clip([u,vtex,fall,jaw],0,1)*65535)
        mask.data[i].value=fall
    for loop in mesh.loops:
        i=loop.vertex_index
        uv.data[loop.index].uv=(T[i,0],1-T[i,1])
        face.data[loop.index].uv=(data[i,0]/65535,1-data[i,1]/65535)
    mesh.update()
    ob.data.polygons.foreach_set('use_smooth',np.ones(len(mesh.polygons),dtype=bool))
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    wire=mat.node_tree.links.new
    mix=nodes.new('ShaderNodeMixRGB')
    weight=nodes.new('ShaderNodeAttribute')
    weight.attribute_name='Projection'
    wire(weight.outputs['Fac'],mix.inputs[0])
    for n,image in enumerate([bpy.data.images.load(str(ROOT/(name+'.webp'))),sheet]):
        tex=nodes.new('ShaderNodeTexImage')
        tex.image=image
        coord=nodes.new('ShaderNodeUVMap')
        coord.uv_map=['Base','Portrait'][n]
        wire(coord.outputs['UV'],tex.inputs['Vector'])
        wire(tex.outputs['Color'],mix.inputs[n+1])
    wire(mix.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])
    mesh.materials.append(mat)
    # Store a single compressed stream. All attributes and original LOD indices
    # retain their ordering, including the cloth simulation's vertex references.
    if name in ('khadija','driss'):
        raw,data=pack_accessory(raw,h,start,data,frames(name,eye,depth),253)
        start=4+struct.unpack_from('<I',raw)[0]
    if name in ('karim','nadia','driss','hassan','youssef'):
        raw,data=pack_accessory(raw,h,start,data,cap(name,h['height']),252)
    cloth=unpack(name+'-cloth')
    blob=struct.pack('<III',len(raw),data.nbytes,len(cloth))+raw+data.tobytes()+cloth
    (ROOT/(name+'.bin')).write_bytes(gzip.compress(blob,compresslevel=7,mtime=0))
    print(name,len(P),np.count_nonzero(data[:,2]))
if '--' in sys.argv:
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--')+1]).resolve()),compress=True)
