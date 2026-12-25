import csv,json
def read(name):
 return list(csv.DictReader(open('../data/verified/'+name+'.csv',encoding='utf8')))
h=read('hospitals')
b=read('ambulance_bases')
def site(r):
 return dict(name=r['name'],point=[float(r['lon']),float(r['lat'])],date=r['source_date'],links=[r.get(k,'') for k in ['emergency_source','ct_source','neuro_source']],source=r.get('source',''))
names=['Government Hospital, Sundargarh','Rajgangpur Govt Hospital','Bonai Hospital','Jaiprakash Hospital and Research Center','Apollo Hospitals Rourkela','Kiriburu General Hospital','CWS Hospital','Biramitrapur CHC - II','Railway Hospital']
json.dump(dict(hospitals=[site(r) for r in h if r['name'] in names],bases=[site(r) for r in b]),open('src/sites.json','w'))
