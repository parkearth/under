import {can3D,type Bounds,type Facility,type System} from './model';

export function sceneBounds(center:[number,number],spanX=.006,spanY=.006):Bounds {
 const x=Math.max(.002,Math.min(.012,spanX)),y=Math.max(.002,Math.min(.012,spanY));
 return [center[0]-x/2,center[1]-y/2,center[0]+x/2,center[1]+y/2];
}

// Give each available line system a share of the mobile draw budget. Point features
// remain on the city map; a point has no pipe geometry or inferred burial depth.
export function chooseScenePipes(features:Facility[],max=250):Facility[] {
 const groups=new Map<System,Facility[]>();
 for(const f of features)if(can3D(f)){
  const type=f.properties.system_type;
  if(!groups.has(type))groups.set(type,[]);
  groups.get(type)!.push(f);
 }
 const result:Facility[]=[];
 for(let i=0;result.length<max;i++){
  let added=false;
  for(const group of groups.values())if(group[i]){
   result.push(group[i]);added=true;if(result.length>=max)break;
  }
  if(!added)break;
 }
 return result;
}
