"""Measure albedo on ears, neck and cheeks in linear light.
Run from the root after the Blender export and neighbours.py.
"""
from pathlib import Path
import gzip
import json
import numpy as np
from PIL import Image

root=Path('assets/people')
fits=Path('src/faces.js').read_text()
cast=['karim','khadija','nadia','youssef','salma','driss','imane','hassan']
anchors=[(227,175),(664,177),(1117,184),(1560,175),(233,618),(672,614),(1114,625),(1570,608)]
eyes=[1728,1414,1520,1690,1486,1658,1659,1626]
def linear(name):
    pixels=np.asarray(Image.open(root/(name+'.webp')).convert('RGB'))/255.
    return np.where(pixels>.04045,((pixels+.055)/1.055)**2.4,pixels/12.92)

def skin(name,eye):
    raw=gzip.decompress((root/(name+'.bin')).read_bytes())
    offset=16+int.from_bytes(raw[12:16],'little')
    info=json.loads(raw[16:offset])
    def read(key,dtype,size):
        start,_,n=info['arrays'][key]
        return np.frombuffer(raw,dtype,n,offset+start).reshape(-1,size)
    pos=read('pos','i2',4)
    uv=read('uv','u2',2)/65535
    x,y,z,t=(pos/8.192).T
    ids=(t==0)&(uv[:,0]<.666)&(z< -40)&(eye-y>105)&(eye-y<150)&(abs(x)<45)
    image=linear(name)
    u,v=np.int32(uv[ids]*image.shape[1::-1]).T
    return np.median(image[v,u],axis=0)

def sample(sheet,cx,cy,dx,dy):
    # The upper cheek gives a better estimate than hair, eyelids or beards.
    patch=[]
    for side in (-1,1):
        x=int((cx+dx*side*1.14)*sheet.shape[1])
        y=int((cy+dy*.34)*sheet.shape[0])
        radius=int(dx*.23*sheet.shape[1])
        patch.append(sheet[y-radius:y+radius,x-radius:x+radius])
    return np.median(np.concatenate(patch),axis=(0,1))

out='// Linear albedo reference colours from scripts/measure-skin.py.\n'
def export(key,values):
    return 'export const '+key+'='+json.dumps(np.round(values,4).tolist(),separators=(',',':'))+';\n'
out+=export('neck', [skin(n,e) for n,e in zip(cast,eyes)])
sheet=linear('portraits')
out+=export('base',[sample(sheet,x/1774,y/887,53/1774,119/887) for x,y in anchors])
for key in ('men','women'):
    sheet=linear(key)
    rows=[json.loads(line.strip().rstrip(',')) for line in fits.split('const '+key+'=')[1].split('\n]')[0].splitlines()[1:] if line.strip()]
    assert len(rows)==24
    out+=export(key, [sample(sheet,x,y,53*w,119*h) for x,y,w,h,*_ in rows])
Path('src/skin.js').write_text(out)
