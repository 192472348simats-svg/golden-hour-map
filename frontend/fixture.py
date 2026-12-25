import sys,json,math,collections
sys.path.insert(0,'../data/raw/.libs')
from shapely.geometry import shape,mapping,box
from shapely import get_parts,line_merge,union_all
from shapely.ops import substring
from pyproj import Geod
dist=shape(json.load(open('district.json')))
raw=json.load(open('tiles/raw.json'))
def lon(x):return x*360/1024-180
def lat(y):return math.degrees(math.atan(math.sinh(math.pi*(1-2*y/1024))))
base=[]; lines=[]; labels=[]
for l,c,ref,geom,x,y in raw['items']:
 tile=box(lon(x),lat(y+1),lon(x+1),lat(y))
 g=shape(geom)
 if not g.is_valid:g=g.buffer(0)
 if g.is_empty or not g.intersects(tile):continue
 g=g.intersection(tile)
 if l=='transportation_name':
  if ref.startswith(('SH','NH')): labels.append((ref,g))
  continue
 kind={'landcover':'forest','waterway':'river','water':'water'}.get(l,'road')
 if l=='transportation' and c in ('trunk','primary','motorway'):
  lines.extend(part for part in get_parts(g.intersection(dist)) if part.geom_type=='LineString')
 base.append(dict(type='Feature',properties={'kind':kind},geometry=mapping(g.simplify(.0006))))
base.append(dict(type='Feature',properties={'kind':'district'},geometry=mapping(dist)))
geod=Geod(ellps='WGS84')
roads=[]
for line in get_parts(line_merge(union_all(lines))):
 length=geod.geometry_length(line)/1000
 if length<.15:continue
 n=max(1,round(length/5))
 for i in range(n):
  g=substring(line,i/n,(i+1)/n,normalized=True)
  mid=g.interpolate(.5,normalized=True)
  ref=min(labels,key=lambda t:t[1].distance(mid))
  roads.append(dict(path=list(g.coords),km=geod.geometry_length(g)/1000,mid=list(mid.coords)[0],name=ref[0] if ref[1].distance(mid)<.002 else 'Highway'))
places={n:p for n,p in raw['places'] if 83.1<p[0]<85.8 and 21.25<p[1]<22.9}
print(len(roads),sum(r['km'] for r in roads),collections.Counter(r['name'] for r in roads),list(places))
print(collections.Counter(f['properties']['kind'] for f in base))
def rnd(v):
 if isinstance(v,float):return round(v,6)
 if isinstance(v,dict):return {k:rnd(val) for k,val in v.items()}
 if isinstance(v,(list,tuple)):return [rnd(x) for x in v]
 return v
json.dump(rnd(dict(roads=roads,places=places,base=dict(type='FeatureCollection',features=base))),open('public/sample.json','w'),separators=(',',':'))
