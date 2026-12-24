"""Download one Overture Maps layer for central Casablanca.

usage: python scripts/fetch_layer.py <theme> <type> <out.parquet>
"""
import sys,os,time,pyarrow.dataset as ds,pyarrow.compute as pc,pyarrow.parquet as pq
from pyarrow import fs
from urllib.parse import urlparse
import pyarrow as pa
pa.set_io_thread_count(64)
theme,typ,out=sys.argv[1:4]
u=urlparse(os.environ.get('HTTPS_PROXY',''))
kw=dict(anonymous=True,region='us-west-2')
if u.hostname: kw['proxy_options']={'scheme':u.scheme,'host':u.hostname,'port':u.port,**({'username':u.username,'password':u.password} if u.username else {})}
f=fs.S3FileSystem(**kw)
W,S,E,N=-7.645,33.575,-7.595,33.615
t=time.time()
d=ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme={theme}/type={typ}/',filesystem=f,format='parquet')
flt=(pc.field('bbox','xmin')<E)&(pc.field('bbox','xmax')>W)&(pc.field('bbox','ymin')<N)&(pc.field('bbox','ymax')>S)
tb=d.to_table(filter=flt); pq.write_table(tb,out)
print(typ,tb.num_rows,round(time.time()-t),'s',tb.schema.names,flush=True)
