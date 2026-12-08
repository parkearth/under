import {useMemo} from 'react';
import {systems,type Facility} from '../model';
import {chooseScenePipes} from '../sceneData';

export function sectionIntersections(features:Facility[],center:[number,number],bearing:number,offset:number){
 const a=bearing*Math.PI/180,along=[Math.sin(a),Math.cos(a)],normal=[Math.cos(a),-Math.sin(a)];
 const hits:{id:string;system:keyof typeof systems;station:number;depth:number}[]=[];
 for(const f of chooseScenePipes(features,2000)){
  if(f.geometry.type!=='LineString')continue;
  const coords=f.geometry.coordinates,parts=coords.map(p=>[(p[0]-center[0])*100800,(p[1]-center[1])*110800]);
  const cumulative=[0];for(let i=1;i<parts.length;i++)cumulative[i]=cumulative[i-1]+Math.hypot(parts[i][0]-parts[i-1][0],parts[i][1]-parts[i-1][1]);
  const total=cumulative.at(-1)||1;
  for(let i=1;i<parts.length;i++){
   const side=(p:number[])=>p[0]*normal[0]+p[1]*normal[1]-offset;
   const u=side(parts[i-1]),v=side(parts[i]);if(u*v>0||Math.abs(v-u)<1e-7)continue;
   const t=-u/(v-u);if(t<0||t>1)continue;
   const x=parts[i-1][0]+(parts[i][0]-parts[i-1][0])*t,y=parts[i-1][1]+(parts[i][1]-parts[i-1][1])*t;
   const station=x*along[0]+y*along[1],depth=f.properties.start_depth!+(f.properties.end_depth!-f.properties.start_depth!)*(cumulative[i-1]+t*(cumulative[i]-cumulative[i-1]))/total;
   if(Math.abs(station)>150||depth<0||depth>10)continue;
   hits.push({id:f.properties.id,system:f.properties.system_type,station,depth});
  }
 }
 return hits.sort((x,y)=>x.station-y.station);
}

export default function CrossSection({features,center,bearing,offset}:{features:Facility[];center:[number,number];bearing:number;offset:number}){
 const hits=useMemo(()=>sectionIntersections(features,center,bearing,offset),[features,center,bearing,offset]);
 return <div className="section-profile glass"><strong>街道垂直剖面</strong><span>{bearing}° · 平移 {offset} m · {hits.length} 個交點</span><svg viewBox="0 0 320 146" role="img" aria-label="沿剖面線的已確認埋深管線交點，地表為 0 公尺"><path d="M10 22H310 M10 64H310 M10 106H310" stroke="#557484" strokeDasharray="4 4"/><text x="10" y="17" fill="#dcebf1" fontSize="10">地表 0 m</text><text x="10" y="59" fill="#a9bac6" fontSize="10">−5 m</text><text x="10" y="101" fill="#a9bac6" fontSize="10">−10 m</text>{hits.slice(0,100).map((hit,i)=><g key={`${hit.id}-${i}`}><path d={`M${160+hit.station} 22 V${22+hit.depth*8.4}`} stroke={systems[hit.system].color} opacity=".4"/><circle cx={160+hit.station} cy={22+hit.depth*8.4} r="4" fill={systems[hit.system].color}><title>{systems[hit.system].label} · {hit.depth.toFixed(1)} m</title></circle></g>)}<text x="10" y="130" fill="#9aafbf" fontSize="10">−150 m</text><text x="276" y="130" fill="#9aafbf" fontSize="10">+150 m</text></svg><small>僅繪出線形與剖面相交且埋深單位已確認的設施；建物白模可在上方場景對照，地表高程尚未配準。</small></div>;
}
