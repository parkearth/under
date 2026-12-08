import {can3D,type Facility} from './model';

export function facilityQuality(f:Facility){
 const p=f.properties;
 const fields:[string,unknown][]=[['管理單位',p.management_unit],['設置日期',p.installation_date],['使用狀態',p.status]];
 if(f.geometry.type==='LineString')fields.push(['材質',p.pipe_material],['尺寸',p.diameter??p.width??p.height],['管線長度',p.length],['經確認的埋深',can3D(f)]);
 const missing=fields.filter(([name,value])=>name==='經確認的埋深'?value!==true:value===null||value===undefined||value==='').map(([name])=>name);
 const grade=missing.length<=1?'A':missing.length<=3?'B':'C';
 return {grade,missing,checked:fields.length,available:fields.length-missing.length,depthUsable:can3D(f)};
}
