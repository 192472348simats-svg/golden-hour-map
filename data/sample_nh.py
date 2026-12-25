import os,csv
from pathlib import Path
os.chdir(Path(__file__).parent/"raw")
import sys,json,zipfile,math
sys.path.insert(0,'.libs')
from shapely.geometry import shape,Point
from shapely.ops import transform
from pyproj import Transformer
project=Transformer.from_crs(4326,32645,always_xy=True).transform
poly=transform(project,shape(next(f['geometry'] for f in json.load(open('district.json'))['features'] if f['properties']['NAME_2']=='Sundargarh')))
import shapely
points=[]
for f in json.load(open("nh.json",encoding="utf8"))["features"]:
    if not f["geometry"]:continue
    line=shape(f["geometry"])
    a,b,c,d=line.bounds
    if c<83 or a>86 or d<21 or b>23:continue
    cut=transform(project,line).intersection(poly)
    for part in shapely.get_parts(cut):
        if part.geom_type=="LineString":
            points.extend(part.interpolate(m) for m in range(250,int(part.length),500))
reverse=Transformer.from_crs(32645,4326,always_xy=True).transform
with open('../verified/screen_points.csv','w',newline='') as f:
    w=csv.writer(f)
    w.writerow(['lon','lat'])
    w.writerows([round(v,7) for v in reverse(pt.x,pt.y)] for pt in points)
print(len(points))

