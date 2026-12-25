import json, math
from shapely.geometry import shape, mapping, box
dist=shape(json.load(open('district.json')))
raw=json.load(open('tiles/raw.json'))
def lon(x):return x*360/1024-180
def lat(y):return math.degrees(math.atan(math.sinh(math.pi*(1-2*y/1024))))
base=[]
for l,c,ref,geom,x,y in raw['items']:
 tile=box(lon(x),lat(y+1),lon(x+1),lat(y))
 g=shape(geom)
 if not g.is_valid:g=g.buffer(0)
 if g.is_empty or not g.intersects(tile):continue
 g=g.intersection(tile)
 if l=='transportation_name':continue
 kind={'landcover':'forest','waterway':'river','water':'water'}.get(l,'road')
 base.append(dict(type='Feature',properties={'kind':kind},geometry=mapping(g.simplify(.0006))))
base.append(dict(type='Feature',properties={'kind':'district'},geometry=mapping(dist)))
places={n:p for n,p in raw['places'] if 83.1<p[0]<85.8 and 21.25<p[1]<22.9}
def rnd(v):
 if isinstance(v,float):return round(v,6)
 if isinstance(v,dict):return {k:rnd(val) for k,val in v.items()}
 if isinstance(v,(list,tuple)):return [rnd(x) for x in v]
 return v
json.dump(rnd(dict(places=places,base=dict(type='FeatureCollection',features=base))),open('public/basemap.json','w'),separators=(',',':'))

