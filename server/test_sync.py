import json
from lxml import html
from sync import extract_resources

def test_paginated_resource_metadata_is_complete():
 flat=[]
 def add(x):flat.append(x);return len(flat)-1
 for i in range(6):
  obj={'rid':add(f'r{i}'),'url':add(f'/api/dataset/test/resource/r{i}/download'),'last_modified':add('2026-02-23 16:00:00'),'name':add(f'part{i+1}'),'size':add(123)};add(obj)
 doc=html.fromstring('<html><script id="__NUXT_DATA__" type="application/json">'+json.dumps(flat)+'</script></html>')
 resources=extract_resources(doc,'test');assert len(resources)==6;assert resources[-1]['name']=='part6';assert resources[-1]['size_bytes']==123

def test_incomplete_html_fallback_is_rejected():
 import pytest
 doc=html.fromstring('<div>切割為6個檔案<a href="https://data.taipei/api/frontstage/tpeod/dataset/resource.download?rid=one">one</a></div>')
 with pytest.raises(ValueError):extract_resources(doc,'test')
