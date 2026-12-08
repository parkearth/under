import {useEffect,useRef,useState,type TouchEvent} from 'react';
import {Camera,Minus,Plus} from 'lucide-react';
import {loadFacilities} from '../api';
import {projectPipe,type CameraPose} from '../arProjection';
import {can3D,systems,type Facility,type System} from '../model';

type Position=[number,number];
type Orientation={heading:number;pitchDown:number;roll:number};
const clamp=(n:number)=>Math.max(1,Math.min(3,Math.round(n*10)/10));
const references=[{name:'臺北市政府',position:[121.5654,25.0376] as Position},{name:'臺北車站',position:[121.517,25.0478] as Position},{name:'大安森林公園',position:[121.535,25.033] as Position},{name:'南港展覽館',position:[121.6158,25.0553] as Position}];
function distance(f:Facility,at:Position){
 if(f.geometry.type!=='LineString')return Infinity;
 let nearest=Infinity,previous:[number,number]|null=null;
 for(const p of f.geometry.coordinates){
  const point:[number,number]=[(p[0]-at[0])*100800,(p[1]-at[1])*110800];
  nearest=Math.min(nearest,Math.hypot(...point));
  if(previous){const dx=point[0]-previous[0],dy=point[1]-previous[1];const t=Math.max(0,Math.min(1,-(previous[0]*dx+previous[1]*dy)/(dx*dx+dy*dy||1)));nearest=Math.min(nearest,Math.hypot(previous[0]+t*dx,previous[1]+t*dy));}
  previous=point;
 }
 return nearest;
}

export default function CameraAR({features,enabled,center,onSelect,demo,onXR}:{features:Facility[];enabled:System[];center:Position;onSelect:(f:Facility)=>void;demo:boolean;onXR:()=>void}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),request=useRef<AbortController|null>(null),watch=useRef<number|null>(null),lastFetch=useRef<Position|null>(null),lastPosition=useRef<Position|null>(null),pinch=useRef<{span:number;zoom:number}|null>(null),seenOrientation=useRef(false),lastOrientation=useRef(0);
 const host=useRef<HTMLDivElement>(null);
 const [size,setSize]=useState({width:390,height:844}),[camera,setCamera]=useState<'idle'|'ready'|'error'>('idle'),[panelOpen,setPanelOpen]=useState(false),[message,setMessage]=useState(''),[calibration,setCalibration]=useState(''),[reference,setReference]=useState(''),[aiming,setAiming]=useState(false),[location,setLocation]=useState<Position|null>(null),[accuracy,setAccuracy]=useState<number|null>(null),[nearby,setNearby]=useState<Facility[]>([]),[fetchState,setFetchState]=useState<'idle'|'locating'|'loading'|'ready'|'error'>('idle'),[sensor,setSensor]=useState<'pending'|'granted'|'denied'|'unavailable'>('pending'),[orientation,setOrientation]=useState<Orientation|null>(null),[headingOffset,setHeadingOffset]=useState(0),[pitchOffset,setPitchOffset]=useState(0),[rightOffset,setRightOffset]=useState(0),[forwardOffset,setForwardOffset]=useState(0),[eyeHeight,setEyeHeight]=useState(1.5),[verticalFov,setVerticalFov]=useState(70),[zoom,setZoom]=useState(1),[xrAvailable,setXrAvailable]=useState(false);
 useEffect(()=>()=>{request.current?.abort();if(watch.current!==null)navigator.geolocation?.clearWatch(watch.current);stream.current?.getTracks().forEach(t=>t.stop())},[]);
 useEffect(()=>{if(!host.current)return;const observer=new ResizeObserver(entries=>{const r=entries[0].contentRect;setSize({width:r.width,height:r.height})});observer.observe(host.current);return()=>observer.disconnect()},[]);
 useEffect(()=>{let alive=true;const xr=(navigator as Navigator & {xr?:{isSessionSupported:(mode:string)=>Promise<boolean>}}).xr;xr?.isSessionSupported('immersive-ar').then(v=>{if(alive)setXrAvailable(v)}).catch(()=>{});return()=>{alive=false}},[]);
 useEffect(()=>{
  if(camera!=='ready'||sensor!=='granted')return;
  const handle=(event:Event)=>{
   const e=event as DeviceOrientationEvent & {webkitCompassHeading?:number};
   const heading=typeof e.webkitCompassHeading==='number'?e.webkitCompassHeading:e.absolute&&e.alpha!==null?(360-e.alpha)%360:null;
   if(heading===null||!Number.isFinite(heading)||e.beta===null||!Number.isFinite(e.beta))return;
   seenOrientation.current=true;
   const now=performance.now();if(now-lastOrientation.current<60)return;lastOrientation.current=now;
   setOrientation({heading,pitchDown:Math.max(-80,Math.min(80,90-e.beta)),roll:e.gamma??0});
  };
  window.addEventListener('deviceorientation',handle);window.addEventListener('deviceorientationabsolute',handle);
  const timer=setTimeout(()=>{if(!seenOrientation.current){setSensor('unavailable');setPanelOpen(true);setMessage('沒有可用的絕對方向感測資料；此裝置無法提供隨手機轉動的相機疊圖。請使用地下 3D。')}},5000);
  return()=>{clearTimeout(timer);window.removeEventListener('deviceorientation',handle);window.removeEventListener('deviceorientationabsolute',handle)};
 },[camera,sensor]);
 async function requestOrientation():Promise<boolean>{
  seenOrientation.current=false;setOrientation(null);setSensor('pending');
  try{
   const constructor=DeviceOrientationEvent as typeof DeviceOrientationEvent & {requestPermission?:(absolute?:boolean)=>Promise<string>};
   if(typeof constructor.requestPermission==='function'){
    let permission:string;
    try{permission=await constructor.requestPermission(true)}catch{permission=await constructor.requestPermission()}
    if(permission!=='granted'){setSensor('denied');setMessage('方向感測器未授權；管線不會固定貼在相機畫面。請授權或使用地下 3D。');setPanelOpen(true);return false}
   }
   setSensor('granted');return true;
  }catch{setSensor('denied');setMessage('方向感測器未授權；請到瀏覽器設定允許動作與方向。');setPanelOpen(true);return false}
 }
 async function fetchNearby(at:Position){
  request.current?.abort();const controller=new AbortController();request.current=controller;
  setFetchState('loading');lastFetch.current=at;
  try{
   const packet=await loadFacilities([at[0]-.002,at[1]-.002,at[0]+.002,at[1]+.002],controller.signal,enabled);
   if(controller.signal.aborted)return;
   const lines=packet.features.filter(can3D).filter(f=>distance(f,at)<=300).sort((a,b)=>distance(a,at)-distance(b,at));
   setNearby(lines);setFetchState('ready');
   setMessage(lines.length?`附近載入 ${lines.length} 條已確認埋深線形。請對照街景校準方向與鏡頭視角。`:'附近範圍沒有可確認埋深的管線；不會補畫示意線。');
   if(!lines.length)setPanelOpen(true);
  }catch(e){if(controller.signal.aborted)return;lastFetch.current=null;setNearby([]);setFetchState('error');setMessage(e instanceof Error?`附近圖資載入失敗：${e.message}`:'無法載入附近圖資。');setPanelOpen(true)}
 }
 function startLocation(){
  if(demo){setFetchState('ready');return}
  if(watch.current!==null)navigator.geolocation.clearWatch(watch.current);
  if(!navigator.geolocation){setFetchState('error');setMessage('此裝置無法定位，請使用地下 3D。');setPanelOpen(true);return}
  setFetchState('locating');setMessage('正在取得手機位置…');lastFetch.current=null;
  watch.current=navigator.geolocation.watchPosition(position=>{
   const at:Position=[position.coords.longitude,position.coords.latitude],previous=lastPosition.current;
   if(!previous||Math.hypot((at[0]-previous[0])*100800,(at[1]-previous[1])*110800)>3){lastPosition.current=at;setLocation(at)}
   setAccuracy(position.coords.accuracy);
   if(!lastFetch.current||Math.hypot((at[0]-lastFetch.current[0])*100800,(at[1]-lastFetch.current[1])*110800)>80)void fetchNearby(at);
  },()=>{setFetchState('error');setMessage('GPS 未授權或無法取得位置；管線疊圖已暫停。');setLocation(null);setPanelOpen(true)},{enableHighAccuracy:true,timeout:15000,maximumAge:5000});
 }
 async function start(){
  // iOS requires the permission request inside the user's click gesture.
  const permission=requestOrientation();
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('此瀏覽器無法使用相機。請以 HTTPS 開啟並允許相機權限。');
   const orientationAllowed=await permission;
   const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});stream.current=s;
   if(video.current){video.current.srcObject=s;await video.current.play()}
   setCamera('ready');setPanelOpen(!orientationAllowed);startLocation();
  }catch(e){stream.current?.getTracks().forEach(t=>t.stop());setCamera('error');setMessage(e instanceof Error?e.message:'無法使用相機，請檢查瀏覽器權限。');setPanelOpen(true)}
 }
 const anchor=demo?center:location;
 const candidates=demo?features.filter(can3D):nearby;
 const canOverlay=camera==='ready'&&anchor&&orientation&&(demo||accuracy!==null&&accuracy<=100);
 const pose:CameraPose|null=canOverlay?{longitude:anchor[0],latitude:anchor[1],heading:orientation.heading+headingOffset,pitchDown:orientation.pitchDown+pitchOffset,roll:orientation.roll,eyeHeight,rightOffset,forwardOffset,width:size.width,height:size.height,verticalFov,zoom}:null;
 const refs=anchor?references.filter(ref=>Math.hypot((ref.position[0]-anchor[0])*100800,(ref.position[1]-anchor[1])*110800)<2000):[];
 function aimAt(x:number,y:number){
  const target=references.find(r=>r.name===reference);if(!target||!anchor||!orientation)return;
  const east=(target.position[0]-anchor[0])*100800,north=(target.position[1]-anchor[1])*110800,range=Math.hypot(east,north);
  if(range<15||range>2000){setCalibration('參考地標距離超出 15–2,000 m；請換一個地標。');setAiming(false);return}
  const focal=size.height/(2*Math.tan(verticalFov*Math.PI/360))*zoom;
  const horizontal=Math.atan((x-size.width/2)/focal)*180/Math.PI,vertical=Math.atan((size.height/2-y)/focal)*180/Math.PI;
  const bearing=(Math.atan2(east,north)*180/Math.PI+360)%360;
  const normalize=(a:number)=>(a+540)%360-180;
  const heading=normalize(bearing-horizontal-orientation.heading),pitch=vertical-Math.atan2(-eyeHeight,range)*180/Math.PI-orientation.pitchDown;
  setHeadingOffset(Math.round(heading));setPitchOffset(Math.round(pitch));setAiming(false);
  setCalibration(`${target.name}：方向修正 ${heading.toFixed(1)}°、傾角修正 ${pitch.toFixed(1)}°。GPS 與概略地標中心皆有誤差，請再次目視比對。`);
  setPanelOpen(true);
 }
 const traces=pose?candidates.slice(0,35).flatMap(f=>projectPipe(f,pose).map((segment,i)=><polyline key={`${f.properties.system_type}:${f.properties.id}:${i}`} points={segment.map(p=>p.join(',')).join(' ')} fill="none" stroke={systems[f.properties.system_type].color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" onClick={()=>onSelect(f)}/>)):[];
 const touchSpan=(e:TouchEvent)=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
 const status=camera!=='ready'?'點相機圓鈕開啟相機':sensor==='denied'||sensor==='unavailable'?'方向感測不可用 · 改用地下 3D':!orientation?'等待手機方向感測…':fetchState==='locating'?'定位中…':fetchState==='loading'?'附近圖資載入中…':accuracy!==null&&accuracy>100?`GPS 誤差 ±${Math.round(accuracy)} m · 暫停疊圖`:demo?`合成展示 · ${traces.length} 段畫面可見`:fetchState==='error'?'GPS／圖資未連線':nearby.length?`${traces.length} 段畫面可見 · 附近 ${nearby.length} 條`:'附近無可用埋深管線';
 return <div ref={host} className="camera-ar" onTouchStart={e=>{if(e.touches.length===2)pinch.current={span:touchSpan(e),zoom}}} onTouchMove={e=>{if(e.touches.length===2&&pinch.current){e.preventDefault();setZoom(clamp(pinch.current.zoom*touchSpan(e)/pinch.current.span))}}} onTouchEnd={e=>{if(e.touches.length<2)pinch.current=null}}>
  <video ref={video} className="camera-feed" style={{transform:`scale(${zoom})`}} autoPlay muted playsInline aria-label="即時相機畫面"/>
  {camera==='ready'&&<><div className="ar-vignette"/><svg className="ar-traces" viewBox={`0 0 ${size.width} ${size.height}`} aria-label="依 GPS 與手機方向更新的管線透視疊圖">{traces}</svg><div className="ar-horizon">{orientation?'感測器透視 · 需現場校準':'等待方向感測 · 不顯示固定俯視線'}</div>{aiming&&<button className="ar-calibration-target" onClick={e=>{const r=e.currentTarget.getBoundingClientRect();aimAt(e.clientX-r.left,e.clientY-r.top)}} aria-label={`點選相機畫面中的${reference}位置`}>請對準並點選畫面中的「{reference}」<small>按畫面上的實際地標位置；點選後修正方向與傾角</small></button>}</>}
  <button className="camera-panel-toggle glass" aria-label={panelOpen?'收合 AR 控制':'展開 AR 控制'} aria-expanded={panelOpen} onClick={()=>setPanelOpen(!panelOpen)}><Camera size={22}/></button>
  <div className="camera-status" role="status">{status}</div>
  {camera==='ready'&&<div className="camera-zoom-quick"><button aria-label="放大相機疊圖" onClick={()=>setZoom(clamp(zoom+.2))}><Plus size={19}/></button><button aria-label="縮小相機疊圖" onClick={()=>setZoom(clamp(zoom-.2))}><Minus size={19}/></button></div>}
  {panelOpen&&<div className="camera-guide glass"><strong>AR 感測器透視</strong><p>{camera==='idle'?'請允許相機、動作與方向、定位權限。手機移動與轉向後，管線才會依視角更新。':camera==='error'?message:message||'正在等待手機方向與 GPS…'}</p>
   {camera!=='ready'?<button className="primary" onClick={start}>開啟相機並授權感測器</button>:<><div className="camera-actions"><button className="secondary" onClick={startLocation}>重新定位</button><button className="secondary" onClick={()=>void requestOrientation()}>啟用方向感測</button></div><div className="ar-landmark"><label>地標概略中心輔助校準<select aria-label="選擇附近地標" value={reference} onChange={e=>setReference(e.target.value)}><option value="">選擇 2 公里內地標</option>{refs.map(r=><option key={r.name} value={r.name}>{r.name}</option>)}</select></label><button className="secondary" disabled={!reference||!orientation||!anchor} onClick={()=>{setAiming(true);setPanelOpen(false)}}>點選鏡頭中的地標</button>{calibration&&<small>{calibration}</small>}{!refs.length&&<small>附近沒有可用的參考地標；可使用下方手動校準。</small>}</div><div className="camera-calibration"><label>方向校準 {headingOffset}°<input aria-label="方向校準" type="range" min="-180" max="180" value={headingOffset} onChange={e=>setHeadingOffset(+e.target.value)}/></label><label>傾角校準 {pitchOffset}°<input aria-label="傾角校準" type="range" min="-60" max="60" value={pitchOffset} onChange={e=>setPitchOffset(+e.target.value)}/></label><label>左右位移 {rightOffset} m<input aria-label="左右位移" type="range" min="-30" max="30" value={rightOffset} onChange={e=>setRightOffset(+e.target.value)}/></label><label>前後位移 {forwardOffset} m<input aria-label="前後位移" type="range" min="-30" max="30" value={forwardOffset} onChange={e=>setForwardOffset(+e.target.value)}/></label><label>手機高度 {eyeHeight.toFixed(1)} m<input aria-label="手機高度" type="range" min=".5" max="2.2" step=".1" value={eyeHeight} onChange={e=>setEyeHeight(+e.target.value)}/></label><label>鏡頭視角 {verticalFov}°<input aria-label="鏡頭視角" type="range" min="45" max="100" value={verticalFov} onChange={e=>setVerticalFov(+e.target.value)}/></label><label>數位縮放 {zoom.toFixed(1)}×<input aria-label="數位縮放" type="range" min="1" max="3" step=".1" value={zoom} onChange={e=>setZoom(+e.target.value)}/></label></div></>}
   {xrAvailable&&<button className="secondary" onClick={onXR}>使用 WebXR 空間追蹤</button>}
   {camera==='ready'&&<small>GPS 誤差 {accuracy===null?'尚未取得':`約 ±${Math.round(accuracy)} m`} · 附近 {nearby.length} 條確認埋深線形 · 畫面 {traces.length} 段。方向感測 {orientation?'已啟用':'未啟用'}。</small>}
   <small>這是 GPS 與指南針輔助的透視，無視覺空間錨定；感測偏差、地表高程與鏡頭參數會造成錯位，不具施工定位精度。沒有可用感測器時請切換地下 3D。</small>
  </div>}
 </div>;
}
