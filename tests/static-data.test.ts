import 'fake-indexeddb/auto';
import {it,expect,vi} from 'vitest';
import {loadFacilities} from '../src/api';
import {demoData,type Bounds} from '../src/model';

it('loads compressed cells, removes boundary duplicates and keeps the publication time',async()=>{
 const feature=demoData().features[0];feature.properties.demo=false;
 const outside=structuredClone(feature);outside.properties.id='OUTSIDE';outside.geometry={type:'LineString',coordinates:[[121.6,25.06],[121.601,25.061]]};
 const packet={type:'FeatureCollection',features:[feature,outside]};
 const bytes=await new Response(new Blob([JSON.stringify(packet)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
 const stamp='2026-10-01T02:00:00Z';
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>{
  if(url.includes('/api/facilities'))return {ok:false};
  if(url.includes('index.json'))return {ok:true,json:async()=>({cells:[{file:'a.json.gz',bbox:[121.56,25.03,121.57,25.04]},{file:'b.json.gz',bbox:[121.56,25.03,121.57,25.04]}],published_at:stamp,source_updated_at:'2026-09-30',source:'官方分區資料',sampled:false})};
  return new Response(bytes,{status:200,headers:{'Content-Type':'application/gzip'}});
 }));
 const bounds:Bounds=[121.561,25.031,121.569,25.039];
 const result=await loadFacilities(bounds,new AbortController().signal);
 expect(result.features).toHaveLength(1);
 expect(result.fetched_at).toBe(stamp);
 expect(result.sampled).toBe(false);
 vi.unstubAllGlobals();
});
