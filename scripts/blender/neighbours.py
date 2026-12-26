"""Fit 48 individual faces and export the same transforms for instanced rendering.
blender -b -t 3 -P scripts/blender/neighbours.py -- /tmp/neighbours.blend
"""
import runpy, sys, json, math
from pathlib import Path
import bpy
import numpy as np

# Measurements on the 930 x 620 contact sheets. Eye midpoint, half the
# interocular distance, lip seam, cheek expansion, chin (mm), build, grey hair.
MEN = [
 (78,67,22,111,-6,3,95,0),(233,65,21,107,4,0,108,0),(389,69,21,111,-3,-3,92,0),
 (544,68,22,115,-7,4,98,0),(699,66,21,103,2,2,105,0),(854,66,23,111,6,-1,111,0),
 (78,220,22,266,3,1,104,4),(232,218,22,262,8,-2,113,0),(389,222,22,268,-4,4,97,8),
 (544,219,21,263,-6,1,94,5),(698,219,22,267,3,-2,105,7),(854,223,22,266,4,4,109,18),
 (78,371,22,417,4,-1,108,37),(232,373,22,421,5,3,104,44),(389,370,22,415,6,0,111,20),
 (544,373,23,423,-6,-2,96,55),(699,373,22,418,-3,4,99,15),(854,375,23,422,0,-1,103,52),
 (78,528,22,575,0,3,96,67),(232,528,23,578,-7,-3,92,89),(389,528,22,575,6,4,107,84),
 (544,527,22,579,-4,0,95,71),(699,527,22,578,-3,1,92,62),(854,526,22,573,5,2,104,85)]
WOMEN = [
 (78,71,24,122,-6,1,94,0),(233,73,24,121,-4,0,97,0),(388,71,24,121,-3,4,102,0),
 (543,71,24,119,3,-2,105,0),(700,74,24,122,-4,2,93,0),(853,73,23,120,0,-3,100,0),
 (80,223,23,270,5,1,109,0),(236,220,23,270,4,-2,106,0),(390,223,23,271,-5,2,98,0),
 (544,220,24,270,-3,0,96,0),(700,223,24,272,4,2,105,0),(854,223,24,271,1,-1,102,0),
 (81,378,23,427,-1,-1,100,7),(234,375,24,427,5,2,110,5),(389,375,23,424,-3,0,96,9),
 (542,378,24,429,8,-2,113,19),(699,379,23,427,1,1,101,12),(854,379,24,426,-5,3,95,20),
 (82,528,24,585,7,0,108,30),(236,531,24,583,-5,3,93,26),(392,531,24,582,6,1,109,30),
 (547,528,24,578,3,0,102,48),(703,531,24,580,7,-2,112,38),(857,534,24,586,-4,2,96,70)]
path=Path(__file__).resolve()
dest=Path(sys.argv[sys.argv.index('--')+1]).resolve()
sys.argv=sys.argv[:sys.argv.index('--')]
base=runpy.run_path(str(path.with_name('portraits.py')))
root=base['ROOT']
spec={}
for sex,group,names in [('men',MEN,['karim','youssef','driss','hassan']),
                        ('women',WOMEN,['nadia','imane','salma','khadija'])]:
    sheet=bpy.data.images.load(str(root/(sex+'.webp')))
    assert tuple(sheet.size)==(1536,1024)
    spec[sex]=[]
    for i,(cx,cy,dx,lip,width,chin,build,grey) in enumerate(group):
        name=names[i//6]
        _,x0,y0,*_=next(row for row in base['CAST'] if row[0]==name)
        source=bpy.data.objects[name]
        obj=source.copy()
        mesh=obj.data=source.data.copy()
        obj.name=sex+'-'+str(i+1)
        obj.location.y=1.2*(1+i%6)
        bpy.context.collection.objects.link(obj)
        rims=bpy.data.objects.get('Spectacles '+name)
        if rims:
            copy=rims.copy()
            copy.location=obj.location
            bpy.context.collection.objects.link(copy)
        uv=mesh.uv_layers['Portrait'].data
        mask=mesh.attributes['Projection'].data
        fit=np.array([cx/930,cy/620,dx/53/930,(lip-cy)/119/620])
        shape=[width*.01,chin*.001,build*.01,grey*.01]
        spec[sex].append([round(x,8) for x in [*fit,*shape]])
        seen=set()
        for loop in mesh.loops:
            j=loop.vertex_index
            weight=mask[j].value
            if weight<=0: continue
            u,v=uv[loop.index].uv
            a,b=u*1774-x0,(1-v)*887-y0
            uv[loop.index].uv=(fit[0]+a*fit[2],1-fit[1]-b*fit[3])
            if j in seen: continue
            seen.add(j)
            co=mesh.vertices[j].co
            co.x*=1+weight*shape[0]*base['smooth'](8,94,b)
            co.y+=weight*shape[1]*base['smooth'](68,141,b)
        assert len(seen)>40
        obj.scale.x=shape[2]
        obj.scale.y=.5+.5*shape[2]
        if rims: copy.scale=obj.scale
        mesh.update()
        mat=mesh.materials[0]=mesh.materials[0].copy()
        for node in mat.node_tree.nodes:
            if node.type=='TEX_IMAGE' and node.image==base['sheet']: node.image=sheet
out=path.parents[2]/'src'/'faces.js'
out.write_text('// Blender export from scripts/blender/neighbours.py. Eye anchor, UV scale, cheek, chin, build, grey.\n'+
    ''.join('export const '+k+'=[\n'+''.join('  '+json.dumps(row)+',\n' for row in v)+']\n' for k,v in spec.items()))
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
