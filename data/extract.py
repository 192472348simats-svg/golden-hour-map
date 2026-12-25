import os
from pathlib import Path
os.chdir(Path(__file__).parent/"raw")
import sys,json,zipfile,math
sys.path.insert(0,'.libs')
from shapely.geometry import shape,Point
from shapely.ops import transform
from pyproj import Transformer
project=Transformer.from_crs(4326,32645,always_xy=True).transform
poly=transform(project,shape(next(f['geometry'] for f in json.load(open('district.json'))['features'] if f['properties']['NAME_2']=='Sundargarh')))
z=zipfile.ZipFile('hospitals.zip')
for n in z.namelist():
 if n.endswith('.txt'): z.extract(n,'../credits')
rows=[]
for src,fs in [('nic',json.load(open('nic.geojson',encoding='utf8'))['features']),('ov',json.load(z.open('hospital.geojson'))['features'])]:
 for f in fs:
  p=f['properties']
  if src=='nic' and p['type']!='CHC':continue
  x,y=f['geometry']['coordinates']
  if not (82.8<x<86.2 and 21<y<23.3):continue
  d=poly.distance(Point(*project(x,y)))/1000
  if d<=50:rows.append([src,p['name'],round(y,7),round(x,7),round(d,3),p])
rows.sort(key=lambda r:r[4])
json.dump(rows,open('short.json','w'))

