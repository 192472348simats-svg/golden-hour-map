from pathlib import Path
import csv,json,os
os.chdir(Path(__file__).parent)
import hashlib
if hashlib.sha256(Path('raw/short.json').read_bytes()).hexdigest() != '55d16e3f2dc0e85b776da7a732c3fc2dbf9ec9b271e116195f1f0faac819f9a0':
    raise ValueError('Recheck facility identities before using a different extract')
data=json.load(open("raw/short.json"))
date="2026-12-26"
nic="https://github.com/yashveeeeeeer/india-geodata/releases/download/healthcare%2Ffacilities/INDIA_HEALTH_FACILITIES_NIC.geojson"
ov="https://github.com/yashveeeeeeer/india-geodata/releases/download/overture-places-india-2026-11-18/categories-hospital.zip"
def save(name,header,rows):
    with open("verified/"+name+".csv","w",encoding="utf8",newline="") as f:
        w=csv.writer(f)
        w.writerow(header.split())
        w.writerows(rows)
sources={
189:("https://www.sbmcsimdega.com/","https://www.sbmcsimdega.com/neurosurgery","https://www.sbmcsimdega.com/doctors"),
60:("https://www.cwshospital.org/medical-facilities","https://www.cwshospital.org/medical-facilities",""),
38:("","https://sail.co.in/hi/node/6352",""),
91:("https://www.apollohospitals.com/hospitals/apollo-super-speciality-hospital-rourkela","https://www.apollohospitals.com/rourkela/departments/radiology","https://www.apollohospitals.com/doctors/neurosurgeon/rourkela/dr-ayusman-satapathy"),
77:("https://jaiprakashhospitals.com/department/accident-emergency/","https://jaiprakashhospitals.com/department/https-jaiprakashhospitals-com-department-imaging-interventional-radiology/","https://jaiprakashhospitals.com/doctor/dr-susanta-kumar-patro/"),
26:("https://www.hi-techmedicalrkl.hi-techgroup.org/emergencyservices.php","","")}
notes={189:"Shanti Bhavan Medical Center Simdega. Published services and roster. Confirm duty coverage.",37:"Historic CT absence conflicts with later NHM programme records. Check current service.",
64:"Confirm identity and CT service with DHH before linking programme records.",
26:"Diagnostic page describes planned CT only.",
91:"Apollo-managed Ispat Post Graduate Super Speciality Hospital. Check entrance separately from IGH.",
38:"Separate IGH listing. Do not inherit Apollo capabilities.",
77:"Published roster and facilities. Confirm duty coverage.",
247:"VIMSAR Burla. Check current duty roster and CT status."}
bases=[]
hosp=[]
loc=[]
for i in [21,22,25,26,28,29,37,38,43,44,51,53,54,55,60,64,77,81,82,91,94,102,108,110,111,122,125,127,132,135,138,141,145,149,152,154,160,163,166,177,181,182,183,186,189,192,193,200,205,225,247,263,268,287,317,318]+list(range(18)):
    src,name,y,x,d,p=data[i]
    uid=p.get('id',p.get('source_id'))
    ref=nic if src=="nic" else ov
    if src=="nic":
        assert i<18 and d==0
        if i==16: continue # Ekma missing from district list
        code="base-"+str(uid)
        bases.append([code,"CHC "+name,y,x,"assumed",ref,date])
    else:
        assert p['operating_status'] not in ['permanently_closed','temporarily_closed']
        code="h-"+uid
        links=sources.get(i,("","",""))
        fields=["yes" if link else "unknown" for link in links]
        hosp.append([code,name.strip(),"hospital",y,x,*fields,*links,date,"Codex (desk review)",("District" if not d else "Buffer")+" | "+notes.get(i,"Check services and entrance before use.")])
    loc.append([code,name,y,x,d,p.get('state_name',p.get('state')),ref,uid])
save("hospitals","id name type lat lon emergency_24x7 ct_scan neurosurgeon emergency_source ct_source neuro_source source_date checked_by notes",hosp)
save("ambulance_bases","id name lat lon base_status source source_date",bases)
save("locations","id original_name lat lon km_outside_district state source source_id",loc)
print(len(hosp),len(bases))

