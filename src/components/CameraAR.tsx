import {useEffect,useRef,useState} from 'react';
import {can3D,systems,type Facility} from '../model';

type Position=[number,number];
export default function CameraAR({features,center,onSelect,demo,onXR}:{features:Facility[];center:Position;onSelect:(f:Facility)=>void;demo:boolean;onXR:()=>void}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null);
 const [camera,setCamera]=useState<'idle'|'ready'|'error'>('idle'),[message,setMessage]=useState(''),[location,setLocation]=useState<Position|null>(null),[accuracy,setAccuracy]=useState<number|null>(null),[bearing,setBearing]=useState(0),[offset,setOffset]=useState(0),[calibrate,setCalibrate]=useState(false),[xrAvailable,setXrAvailable]=useState(false);
 useEffect(()=>()=>{stream.current?.getTracks().forEach(t=>t.stop())},[]);
 useEffect(()=>{let alive=true;const xr=(navigator as Navigator & {xr?:{isSessionSupported:(mode:string)=>Promise<boolean>}}).xr;xr?.isSessionSupported('immersive-ar').then(v=>{if(alive)setXrAvailable(v)}).catch(()=>{});return()=>{alive=false}},[]);
 async function start(){try{if(!navigator.mediaDevices?.getUserMedia)throw Error('此瀏覽器無法使用相機。請以 HTTPS 開啟並允許相機權限。');const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});stream.current=s;if(video.current){video.current.srcObject=s;await video.current.play()}setCamera('ready');setMessage('');}catch(e){setCamera('error');setMessage(e instanceof Error?e.message:'無法使用相機，請檢查瀏覽器權限。');}}
 function locate(){if(!navigator.geolocation){setMessage('此瀏覽器不支援定位。可使用地圖與 3D 檢視。');return;}navigator.geolocation.getCurrentPosition(p=>{setLocation([p.coords.longitude,p.coords.latitude]);setAccuracy(p.coords.accuracy);setMessage('請對照街景手動調整方向與左右位置。');},()=>setMessage('定位未開啟。請允許定位，或於展示模式查看合成示意。'),{enableHighAccuracy:true,timeout:12000,maximumAge:10000});}
 const anchor=demo?center:location;
 const lines=anchor?features.filter(can3D).filter(f=>f.geometry.type==='LineString').slice(0,150).map(f=>{
  if(f.geometry.type!=='LineString')return null;
  const a=bearing*Math.PI/180;
  const points=f.geometry.coordinates.map(p=>{const x=(p[0]-anchor[0])*100800,y=(p[1]-anchor[1])*110800;const right=x*Math.cos(a)-y*Math.sin(a),forward=x*Math.sin(a)+y*Math.cos(a);return [50+(right+offset)*.55,58-forward*.38]});
  if(!points.some(([x,y])=>x>-30&&x<130&&y>-30&&y<130))return null;
  return <polyline key={`${f.properties.system_type}:${f.properties.id}`} points={points.map(p=>p.join(',')).join(' ')} fill="none" stroke={systems[f.properties.system_type].color} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" onClick={()=>onSelect(f)}/>;
 }):null;
 return <div className="camera-ar">
  <video ref={video} className="camera-feed" autoPlay muted playsInline aria-label="即時相機畫面"/>
  {camera==='ready'&&<><div className="ar-vignette"/><svg className="ar-traces" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="手動校準的地下設施示意疊圖">{lines}</svg><div className="ar-horizon">示意疊圖 · 方向及位置需手動校準</div></>}
  <div className="camera-guide glass"><strong>AR 相機透視</strong><p>{camera==='idle'?'以相機畫面疊加已確認埋深的管線。請允許相機與定位。':camera==='error'?message:demo?'合成展示資料，不代表真實位置。':location?`GPS 誤差約 ±${Math.round(accuracy||0)} m。${lines?.filter(Boolean).length||0} 條可見線形。`:'請啟用定位後查看附近已確認埋深的線形。'}</p>
   {camera!=='ready'?<button className="primary" onClick={start}>開啟相機</button>:<div className="camera-actions"><button className="secondary" onClick={locate}>取得位置</button><button className="secondary" onClick={()=>setCalibrate(!calibrate)}>校準 {calibrate?'收合':'展開'}</button></div>}{xrAvailable&&<button className="secondary" onClick={onXR}>使用 WebXR 空間追蹤</button>}
   {camera==='ready'&&calibrate&&<div className="camera-calibration"><label>方向 {bearing}°<input aria-label="調整疊圖方向" type="range" min="-180" max="180" value={bearing} onChange={e=>setBearing(+e.target.value)}/></label><label>左右位移 {offset} m<input aria-label="調整疊圖左右位移" type="range" min="-50" max="50" value={offset} onChange={e=>setOffset(+e.target.value)}/></label></div>}
   {message&&camera==='ready'&&<small>{message}</small>}<small>相機疊圖無空間追蹤與施工定位精度。缺少埋深資料不會顯示於疊圖。</small>
  </div>
 </div>;
}
