import 'fake-indexeddb/auto';import {it,expect,vi} from 'vitest';import {loadFacilities,saveFavorite,favorites,removeFavorite} from '../src/api';import {demoData,type Bounds} from '../src/model';
it('falls back to exact cached view and preserves original timestamp',async()=>{
 const b:Bounds=[121.55,25.03,121.57,25.04],p=demoData();p.fetched_at='2026-02-23T00:00:00Z';
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>p})));await loadFacilities(b,new AbortController().signal);
 vi.stubGlobal('fetch',vi.fn(async()=>{throw Error('offline')}));const saved=await loadFacilities(b,new AbortController().signal);expect(saved.cached).toBe(true);expect(saved.fetched_at).toBe(p.fetched_at);
 await expect(loadFacilities([121.6,25.1,121.61,25.11],new AbortController().signal)).rejects.toThrow('offline');vi.unstubAllGlobals();
});
it('stores and removes a local favorite',async()=>{await saveFavorite({id:'test',name:'市政府',center:[121.5654,25.0376]});expect((await favorites()).some(f=>f.id==='test')).toBe(true);await removeFavorite('test');expect((await favorites()).some(f=>f.id==='test')).toBe(false)});
it('evicts oldest saved view rather than lexically first bbox',async()=>{
 let now=100;vi.spyOn(Date,'now').mockImplementation(()=>now++);const p=demoData();
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>p})));
 const old:Bounds=[121.69,25.1,121.70,25.11];await loadFacilities(old,new AbortController().signal);
 for(let i=0;i<24;i++)await loadFacilities([121.41+i*.001,25.2,121.42+i*.001,25.21],new AbortController().signal);
 vi.stubGlobal('fetch',vi.fn(async()=>{throw Error('offline')}));await expect(loadFacilities(old,new AbortController().signal)).rejects.toThrow();
 const recent=await loadFacilities([121.433,25.2,121.443,25.21],new AbortController().signal);expect(recent.cached).toBe(true);vi.restoreAllMocks();vi.unstubAllGlobals();
});
