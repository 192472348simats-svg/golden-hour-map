"""Step 1 only. Compare optimistic distances without making routing claims."""
import csv
import math
from pathlib import Path
from collections import Counter

def read(name):
    with (Path(__file__).parent/'verified'/(name+'.csv')).open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))

def coord(r):
    return tuple(map(math.radians, (float(r['lat']),float(r['lon']))))

def km(a,b):
    x,y=a
    u,v=b
    return 12742*math.asin(math.sqrt(math.sin((x-u)/2)**2+
        math.cos(x)*math.cos(u)*math.sin((y-v)/2)**2))

h,b,p=map(read,['hospitals','ambulance_bases','screen_points'])
locations={r['id']:r for r in read('locations')}
assert len(locations)==len(h+b)==len(set(r['id'] for r in h+b))
assert len(set(map(coord,h+b)))==len(h+b)
for r in h+b:
    loc=locations[r['id']]
    assert coord(loc)==coord(r) and 0<=float(loc['km_outside_district'])<=50
    assert loc['source'].startswith('https://') and r['source_date']
assert all(r['base_status']=='assumed' and r['source'] for r in b)
fields=['emergency_24x7','ct_scan','neurosurgeon']
for r in h:
    for field,link in zip(fields,['emergency_source','ct_source','neuro_source']):
        assert r[field] in ['yes','no','unknown']
        assert r[field]=='unknown' or r[link].startswith('https://')
cap=[r for r in h if all(r[f]=='yes' for f in fields)]
print(len(h),'hospitals',len(b),'assumed bases',len(cap),'capable')
print([r['name'] for r in cap])
print(Counter(locations[r['id']]['state'] for r in h))
print(sum(float(locations[r['id']]['km_outside_district'])==0 for r in h),'in district')
print('Unknown', {f:sum(r[f]=='unknown' for r in h) for f in fields})
assert cap and p and b
bases,any_h,qualified=[list(map(coord,rows)) for rows in (b,h+b,cap)]
pairs=[]
for point in map(coord,p):
    def nearest(group):
        return min(km(point,c) for c in group)
    start=nearest(bases)
    pairs.append((start+nearest(any_h),start+nearest(qualified)))
assert all(a<=c for a,c in pairs)
print(len(pairs),'NH samples')
for speed in (50,40,30):
    budget=speed*(60-5-15)/60
    print(speed,'km/h | any, capable, any only:',sum(a<=budget for a,c in pairs),
          sum(c<=budget for a,c in pairs),sum(a<=budget<c for a,c in pairs))

