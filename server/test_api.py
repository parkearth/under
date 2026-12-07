from fastapi.testclient import TestClient
import app
from etl import ingest
from test_etl import XML,PROFILE

def test_bbox_validation_and_query(tmp_path,monkeypatch):
 xml=tmp_path/'a.xml';xml.write_text('<UTL xmlns:gml="http://www.opengis.net/gml"><gml:featureMember>'+XML+'</gml:featureMember></UTL>');db=tmp_path/'test.db';ingest([xml],PROFILE,str(db));monkeypatch.setattr(app,'DB',str(db));client=TestClient(app.app)
 assert client.get('/api/facilities?bbox=nan,25,122,26').status_code==422
 assert client.get('/api/facilities?bbox=121.4,25,121.7,25.2').status_code==422
 r=client.get('/api/facilities?bbox=121.54,25.03,121.57,25.05');assert r.status_code==200 and len(r.json()['features'])==1
 r=client.get('/api/facilities?bbox=121.6,25.03,121.62,25.05');assert r.status_code==200 and len(r.json()['features'])==0
 monkeypatch.setattr(app,'DB',str(tmp_path/'missing.db'));assert client.get('/api/facilities?bbox=121.54,25.03,121.57,25.05').status_code==503
