import type {Facility} from './model';

export interface CameraPose {
 longitude:number;latitude:number;heading:number;pitchDown:number;roll:number;
 eyeHeight:number;rightOffset:number;forwardOffset:number;
 width:number;height:number;verticalFov:number;zoom:number;
}
export type ScreenPoint=[number,number];
const radians=(degrees:number)=>degrees*Math.PI/180;

/** Perspective projection of a verified-depth line relative to the phone's GPS and orientation.
 * The ground is a local flat reference, not an elevation datum or an AR world anchor.
 */
export function projectPipe(f:Facility,pose:CameraPose):ScreenPoint[][] {
 if(f.geometry.type!=='LineString'||f.properties.start_depth===null||f.properties.end_depth===null)return [];
 const coords=f.geometry.coordinates;
 if(coords.length<2||pose.width<=0||pose.height<=0)return [];
 const distances=[0];
 for(let i=1;i<coords.length;i++)distances[i]=distances[i-1]+Math.hypot((coords[i][0]-coords[i-1][0])*100800,(coords[i][1]-coords[i-1][1])*110800);
 const total=distances.at(-1)||1;
 const h=radians(pose.heading),p=radians(pose.pitchDown),r=radians(pose.roll);
 const focal=pose.height/(2*Math.tan(radians(pose.verticalFov)/2))*pose.zoom;
 const camera=coords.map((coord,i)=>{
  const east=(coord[0]-pose.longitude)*100800,north=(coord[1]-pose.latitude)*110800;
  const right=east*Math.cos(h)-north*Math.sin(h)-pose.rightOffset;
  const forward=east*Math.sin(h)+north*Math.cos(h)-pose.forwardOffset;
  const pipeDepth=f.properties.start_depth!+(f.properties.end_depth!-f.properties.start_depth!)*distances[i]/total;
  const up=-pipeDepth-pose.eyeHeight;
  const distance=forward*Math.cos(p)-up*Math.sin(p);
  const elevation=up*Math.cos(p)+forward*Math.sin(p);
  return {x:right*Math.cos(r)+elevation*Math.sin(r),y:elevation*Math.cos(r)-right*Math.sin(r),z:distance};
 });
 const result:ScreenPoint[][]=[];
 const near=.35;
 const screen=(v:{x:number;y:number;z:number}):ScreenPoint=>[pose.width/2+focal*v.x/v.z,pose.height/2-focal*v.y/v.z];
 const lerp=(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number},t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
 for(let i=1;i<camera.length;i++){
  let a=camera[i-1],b=camera[i];
  if(a.z<near&&b.z<near)continue;
  if(a.z<near)a=lerp(a,b,(near-a.z)/(b.z-a.z));
  else if(b.z<near)b=lerp(a,b,(near-a.z)/(b.z-a.z));
  const first=screen(a),last=screen(b);
  // The SVG viewport clips remaining segments. Cull those entirely on one side.
  if(Math.max(first[0],last[0])<0||Math.min(first[0],last[0])>pose.width||Math.max(first[1],last[1])<0||Math.min(first[1],last[1])>pose.height)continue;
  result.push([first,last]);
 }
 return result;
}
