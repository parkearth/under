from lxml import etree
from etl import parse_feature,number,ingest
import pytest,sqlite3,json
XML='''<UTL_管道 xmlns:gml="http://www.opengis.net/gml"><geometry><gml:LineString srsName="EPSG:3826" srsDimension="3"><gml:posList>306000 2770000 99 306010 2770010 98</gml:posList></gml:LineString></geometry><識別碼>A1</識別碼><起點埋設深度>1.2</起點埋設深度></UTL_管道>'''
PROFILE={'system_type':'common','source_url':'https://data.taipei/test'}
def test_z_not_depth():
 f=parse_feature(etree.fromstring(XML.encode()),PROFILE)[0];p=f['properties'];assert p['start_depth']==1.2;assert p['end_depth'] is None;assert p['depth_verified'] is False;assert p['raw_z']==[99,98];assert len(f['geometry']['coordinates'][0])==2
 # Reference projection control point: central meridian is x=250000 at 121E.
def test_projection():
 from pyproj import Transformer
 t=Transformer.from_crs(3826,4326,always_xy=True);lng,lat=t.transform(250000,0);assert abs(lng-121)<1e-8;assert abs(lat)<1e-8
 f=parse_feature(etree.fromstring(XML.encode()),PROFILE)[0];lng,lat=f['geometry']['coordinates'][0];assert 121.5<lng<121.6 and 25.0<lat<25.1

def test_no_unit_guess():
 p=parse_feature(etree.fromstring(XML.encode()),PROFILE)[0]['properties'];assert p['depth_unit'] is None and p['dimension_unit'] is None and p['diameter'] is None

def test_invalid_numeric():
 for v in ('NaN','Infinity','-9999','',None):assert number(v) is None

def test_invalid_crs():
 with pytest.raises(ValueError):parse_feature(etree.fromstring(XML.replace('3826','9999').encode()),PROFILE)

def test_import_rollback(tmp_path):
 valid=tmp_path/'a.xml';valid.write_text('<UTL xmlns:gml="http://www.opengis.net/gml"><gml:featureMember>'+XML+'</gml:featureMember></UTL>');db=tmp_path/'test.db';ingest([valid],PROFILE,str(db));valid.write_text('<UTL/>')
 with pytest.raises(ValueError):ingest([valid],PROFILE,str(db))
 with sqlite3.connect(db) as c:assert c.execute('select count(*) from facilities').fetchone()[0]==1

def test_wgs_axis_requires_confirmation():
 x=XML.replace('EPSG:3826','EPSG:4326').replace('306000 2770000 99 306010 2770010 98','121.5 25.05 99 121.51 25.06 98')
 with pytest.raises(ValueError):parse_feature(etree.fromstring(x.encode()),PROFILE)
 assert parse_feature(etree.fromstring(x.encode()),dict(PROFILE,wgs84_axis_order='lonlat'))[0]['geometry']['coordinates'][0]==[121.5,25.05]

def test_official_point_coordinates():
 x=XML.replace('LineString','Point').replace('posList','coordinates').replace('306000 2770000 99 306010 2770010 98','306000 2770000 99')
 f=parse_feature(etree.fromstring(x.encode()),dict(PROFILE,system_type='manhole'))[0]
 assert f['geometry']['type']=='Point' and len(f['geometry']['coordinates'])==2
 assert f['properties']['depth_verified'] is False

def test_airborne_and_zero_not_underground():
 profile=dict(PROFILE,depth_unit='m',depth_evidence='reviewed official standard')
 x=XML.replace('</UTL_管道>','<終點埋設深度>2</終點埋設深度><管線型態>1</管線型態></UTL_管道>')
 assert parse_feature(etree.fromstring(x.encode()),profile)[0]['properties']['depth_verified'] is False
 x=x.replace('<管線型態>1','<管線型態>0')
 assert parse_feature(etree.fromstring(x.encode()),profile)[0]['properties']['depth_verified'] is True
 assert parse_feature(etree.fromstring(x.replace('1.2</','0</').encode()),profile)[0]['properties']['depth_verified'] is False

def test_inches_to_m_without_diameter_inference():
 x=XML.replace('</UTL_管道>','<尺寸單位>1</尺寸單位><管徑寬度>3</管徑寬度></UTL_管道>')
 p=parse_feature(etree.fromstring(x.encode()),dict(PROFILE,dimension_evidence='reviewed',dimension_units={'1':'inch'}))[0]['properties']
 assert p['width']==pytest.approx(.0762) and p['diameter'] is None
