import {openDB} from 'idb';
import {type Bounds,type Packet,type System} from './model';
const db = openDB('undercity-v1',1,{upgrade(d){d.createObjectStore('views');d.createObjectStore('favorites',{keyPath:'id'});}});
const base = import.meta.env.VITE_API_BASE || '';
const staticOnly = import.meta.env.VITE_STATIC_ONLY === 'true';
async function readCell(file:string,version:string,signal:AbortSignal){const r=await fetch(`${import.meta.env.BASE_URL}data/${file}?v=${encodeURIComponent(version)}`,{signal});if(!r.ok)throw Error('分區圖資讀取失敗');if(!file.endsWith('.gz')||r.headers.get('Content-Encoding')?.includes('gzip'))return r.json();if(typeof DecompressionStream==='undefined')throw Error('此瀏覽器無法解壓分區圖資，請更新瀏覽器');return new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).json();}
async function readCells(cells:{file:string}[],version:string,signal:AbortSignal){const chunks:unknown[]=new Array(cells.length);let next=0;await Promise.all(Array.from({length:Math.min(6,cells.length)},async()=>{while(next<cells.length){const i=next++;chunks[i]=await readCell(cells[i].file,version,signal)}}));return chunks as {features:Packet['features']}[];}
async function timedFetch(url:string,signal?:AbortSignal){const c=new AbortController();const abort=()=>c.abort();if(signal?.aborted)c.abort();signal?.addEventListener('abort',abort,{once:true});const t=setTimeout(abort,15000);try{return await fetch(url,{signal:c.signal})}finally{clearTimeout(t);signal?.removeEventListener('abort',abort)}}
const keyOf=(b:Bounds)=>b.map(v=>v.toFixed(4)).join(',');
function inBounds(f:Packet['features'][number],b:Bounds){const coords=f.geometry.type==='Point'?[f.geometry.coordinates]:f.geometry.coordinates;let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity;for(const p of coords){west=Math.min(west,p[0]);east=Math.max(east,p[0]);south=Math.min(south,p[1]);north=Math.max(north,p[1]);}return west<=b[2]&&east>=b[0]&&south<=b[3]&&north>=b[1];}
export async function loadFacilities(bounds:Bounds,signal:AbortSignal,systems?:System[]):Promise<Packet>{
 const key=keyOf(bounds)+(systems?'|'+[...systems].sort().join(','):''); let result:Packet;
 try {if(staticOnly)throw Error('靜態分區模式');let r=await timedFetch(`${base}/api/facilities?bbox=${bounds.join(',')}${systems?'&systems='+systems.join(','):''}`,signal);if(!r.ok)throw Error('API 未連線');result=await r.json(); if(result.type!=='FeatureCollection'||!Array.isArray(result.features))throw Error('回應格式不符');}
 catch(e){if(signal.aborted)throw e;
  try {const r=await fetch(`${import.meta.env.BASE_URL}data/index.json`,{signal,cache:'no-store'});if(!r.ok)throw e;const index=await r.json();const cells=index.cells.filter((c:{bbox:Bounds})=>c.bbox[0]<=bounds[2]&&c.bbox[2]>=bounds[0]&&c.bbox[1]<=bounds[3]&&c.bbox[3]>=bounds[1]);if(cells.length>100)throw Error('請放大地圖以載入設施');const chunks=await readCells(cells,index.published_at||index.imported_at||'',signal);const seen=new Set();result={type:'FeatureCollection',features:chunks.flatMap(c=>c.features).filter(f=>{if(!inBounds(f,bounds))return false;const id=f.properties.data_source+'#'+f.properties.id;if(seen.has(id))return false;seen.add(id);return true}),fetched_at:index.published_at||index.imported_at||new Date().toISOString(),source_updated_at:index.source_updated_at,source:index.source,coverage:index.coverage,imports:index.imports,sampled:index.sampled};}
  catch(fallback){if(signal.aborted)throw fallback;const saved=await(await db).get('views',key);if(saved)return {...(saved.packet||saved),cached:true};throw fallback;}
 }
 if(systems)result={...result,features:result.features.filter(f=>systems.includes(f.properties.system_type))};
 if(result.features.length>2000){const buckets:Record<string,typeof result.features>={};for(const f of result.features)(buckets[f.properties.system_type]??=[]).push(f);const groups=Object.values(buckets);const balanced:typeof result.features=[];for(let i=0;balanced.length<2000;i++){let added=false;for(const group of groups){if(group?.[i]){balanced.push(group[i]);added=true;if(balanced.length===2000)break}}if(!added)break;}result={...result,features:balanced,truncated:true};}
 try {const d=await db;await d.put('views',{packet:result,storedAt:Date.now()},key);const keys=await d.getAllKeys('views');const entries=await Promise.all(keys.map(async k=>({k,t:(await d.get('views',k))?.storedAt||0})));entries.sort((a,b)=>a.t-b.t);for(const e of entries.slice(0,Math.max(0,entries.length-24)))await d.delete('views',e.k);}catch{/* private mode/quota: network remains usable */} return result;
}
export interface Favorite{id:string;name:string;center:[number,number]}
export async function favorites(){return (await db).getAll('favorites') as Promise<Favorite[]>;}
export async function saveFavorite(f:Favorite){await(await db).put('favorites',f);}
export async function removeFavorite(id:string){await(await db).delete('favorites',id);}
export async function searchAddress(q:string){const r=await timedFetch(`${base}/api/search?q=${encodeURIComponent(q)}`);if(!r.ok)throw Error('地址服務未連線；請使用下方地標或經緯度');return r.json() as Promise<{name:string;center:[number,number]}[]>;}
