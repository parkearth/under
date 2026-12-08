import {useEffect,useRef,useState,type TouchEvent} from 'react';
import {Camera,Minus,Plus} from 'lucide-react';
import {loadFacilities} from '../api';
import {can3D,systems,type Facility,type System} from '../model';

type Position=[number,number];
const METERS_LON=100800,METERS_LAT=110800;
function distance(f:Facility,at:Position){
 if(f.geometry.type!=='LineString')return Infinity;
 const points=f.geometry.coordinates;let nearest=Infinity;
 for(let i=0;i<points.length;i++){
  const x=(points[i][0]-at[0])*METERS_LON,y=(points[i][1]-at[1])*METERS_LAT;
  if(i===0){nearest=Math.min(nearest,Math.hypot(x,y));continue}
  const px=(points[i-1][0]-at[0])*METERS_LON,py=(points[i-1][1]-at[1])*METERS_LAT;
  const dx=x-px,dy=y-py,t=Math.max(0,Math.min(1,-(px*dx+py*dy)/(dx*dx+dy*dy||1)));
  nearest=Math.min(nearest,Math.hypot(px+t*dx,py+t*dy));
 }
 return nearest;
}
const clamp=(n:number)=>Math.max(1,Math.min(3,Math.round(n*10)/10));
export default function CameraAR({features,enabled,center,onSelect,demo,onXR}:{features:Facility[];enabled:System[];center:Position;onSelect:(f:Facility)=>void;demo:boolean;onXR:()=>void}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),request=useRef<AbortController|null>(null),pinch=useRef<{span:number;zoom:number}|null>(null);
 const [camera,setCamera]=useState<'idle'|'ready'|'error'>('idle'),[panelOpen,setPanelOpen]=useState(false),[message,setMessage]=useState(''),[location,setLocation]=useState<Position|null>(null),[accuracy,setAccuracy]=useState<number|null>(null),[nearby,setNearby]=useState<Facility[]>([]),[fetchState,setFetchState]=useState<'idle'|'locating'|'loading'|'ready'|'error'>('idle'),[bearing,setBearing]=useState(0),[offset,setOffset]=useState(0),[zoom,setZoom]=useState(1),[xrAvailable,setXrAvailable]=useState(false);
 useEffect(()=>()=>{request.current?.abort();stream.current?.getTracks().forEach(t=>t.stop())},[]);
 useEffect(()=>{let alive=true;const xr=(navigator as Navigator & {xr?:{isSessionSupported:(mode:string)=>Promise<boolean>}}).xr;xr?.isSessionSupported('immersive-ar').then(v=>{if(alive)setXrAvailable(v)}).catch(()=>{});return()=>{alive=false}},[]);
 async function locate(){
  request.current?.abort();const controller=new AbortController();request.current=controller;setNearby([]);
  if(demo){setFetchState('ready');return;}
  if(!navigator.geolocation){setFetchState('error');setMessage('此裝置無法定位；請回地圖選擇位置。');setPanelOpen(true);return;}
  setFetchState('locating');setMessage('正在取得手機位置…');
  try{
   const position=await new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:15000,maximumAge:5000}));
   if(controller.signal.aborted)return;
   const at:Position=[position.coords.longitude,position.coords.latitude];setLocation(at);setAccuracy(position.coords.accuracy);setFetchState('loading');setMessage('正在載入手機位置附近的已確認埋深管線…');
   const packet=await loadFacilities([at[0]-.002,at[1]-.002,at[0]+.002,at[1]+.002],controller.signal,enabled);
   if(controller.signal.aborted)return;
   const lines=packet.features.filter(can3D).filter(f=>distance(f,at)<=300).sort((a,b)=>distance(a,at)-distance(b,at));
   setNearby(lines);setFetchState('ready');
   setMessage(lines.length?`附近載入 ${lines.length} 條已確認埋深線形；請對照街景調整方向。`:'附近範圍沒有可確認埋深的管線；不會補畫示意線。請移動位置或回地圖確認資料。');
   if(!lines.length)setPanelOpen(true);
  }catch(e){if(controller.signal.aborted)return;setFetchState('error');setNearby([]);setMessage(e&&typeof e==='object'&&'code' in e?'定位未開啟。請允許定位後重試。':e instanceof Error?`附近圖資載入失敗：${e.message}`:'無法載入附近圖資。');setPanelOpen(true);}
 }
 async function start(){
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('此瀏覽器無法使用相機。請以 HTTPS 開啟並允許相機權限。');
   const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});stream.current=s;
   if(video.current){video.current.srcObject=s;await video.current.play()}
   setCamera('ready');setPanelOpen(false);void locate();
  }catch(e){stream.current?.getTracks().forEach(t=>t.stop());setCamera('error');setMessage(e instanceof Error?e.message:'無法使用相機，請檢查瀏覽器權限。');setPanelOpen(true)}
 }
 const anchor=demo?center:location;
 const candidates=demo?features.filter(can3D):nearby;
 const lines=anchor?candidates.slice(0,150).map(f=>{
  if(f.geometry.type!=='LineString')return null;
  const a=bearing*Math.PI/180;
  const points=f.geometry.coordinates.map(p=>{const x=(p[0]-anchor[0])*METERS_LON,y=(p[1]-anchor[1])*METERS_LAT;const right=x*Math.cos(a)-y*Math.sin(a),forward=x*Math.sin(a)+y*Math.cos(a);return [50+(right+offset)*.55,58-forward*.38]});
  if(!points.some(([x,y])=>x>-30&&x<130&&y>-30&&y<130)&&!points.some((p,i)=>i>0&&Math.min(p[0],points[i-1][0])<100&&Math.max(p[0],points[i-1][0])>0&&Math.min(p[1],points[i-1][1])<100&&Math.max(p[1],points[i-1][1])>0))return null;
  return <polyline key={`${f.properties.system_type}:${f.properties.id}`} points={points.map(p=>p.join(',')).join(' ')} fill="none" stroke={systems[f.properties.system_type].color} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" onClick={()=>onSelect(f)}/>;
 }):[];
 const visible=lines.filter(Boolean).length;
 const touchSpan=(e:TouchEvent)=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
 return <div className="camera-ar" onTouchStart={e=>{if(e.touches.length===2)pinch.current={span:touchSpan(e),zoom}}} onTouchMove={e=>{if(e.touches.length===2&&pinch.current){e.preventDefault();setZoom(clamp(pinch.current.zoom*touchSpan(e)/pinch.current.span))}}} onTouchEnd={e=>{if(e.touches.length<2)pinch.current=null}}>
  <video ref={video} className="camera-feed" style={{transform:`scale(${zoom})`}} autoPlay muted playsInline aria-label="即時相機畫面"/>
  {camera==='ready'&&<><div className="ar-vignette"/><svg className="ar-traces" style={{transform:`scale(${zoom})`}} viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="手動校準的地下設施示意疊圖">{lines}</svg><div className="ar-horizon">手動校準疊圖 · 非實測空間定位</div></>}
  <button className="camera-panel-toggle glass" aria-label={panelOpen?'收合 AR 控制':'展開 AR 控制'} aria-expanded={panelOpen} onClick={()=>setPanelOpen(!panelOpen)}><Camera size={22}/></button>
  {camera==='idle'&&<div className="camera-status">點相機圓鈕開啟相機與定位</div>}
  {camera==='ready'&&<><div className="camera-status" role="status">{fetchState==='locating'?'定位中…':fetchState==='loading'?'附近圖資載入中…':demo?`合成展示 · ${visible} 條可見`:fetchState==='error'?'定位／圖資未連線':nearby.length?`${visible} 條畫面可見 · 附近 ${nearby.length} 條`:'附近無可用埋深管線'}</div><div className="camera-zoom-quick"><button aria-label="放大相機疊圖" onClick={()=>setZoom(clamp(zoom+.2))}><Plus size={19}/></button><button aria-label="縮小相機疊圖" onClick={()=>setZoom(clamp(zoom-.2))}><Minus size={19}/></button></div></>}
  {panelOpen&&<div className="camera-guide glass"><strong>AR 相機透視</strong><p>{camera==='idle'?'以相機畫面疊加已確認埋深的管線。請允許相機與定位。':camera==='error'?message:demo?'合成展示資料，不代表真實位置。':message||'正在定位並載入附近資料…'}</p>
   {camera!=='ready'?<button className="primary" onClick={start}>開啟相機並定位</button>:<><div className="camera-actions"><button className="secondary" onClick={()=>void locate()}>重新定位／載入</button><button className="secondary" onClick={()=>setBearing(0)}>方向歸零</button></div><div className="camera-calibration"><label>方向 {bearing}°（0° 朝北）<input aria-label="調整疊圖方向" type="range" min="-180" max="180" value={bearing} onChange={e=>setBearing(+e.target.value)}/></label><label>左右位移 {offset} m<input aria-label="調整疊圖左右位移" type="range" min="-50" max="50" value={offset} onChange={e=>setOffset(+e.target.value)}/></label><label>畫面數位縮放 {zoom.toFixed(1)}×<input aria-label="相機畫面數位縮放" type="range" min="1" max="3" step=".1" value={zoom} onChange={e=>setZoom(+e.target.value)}/></label></div></>}
   {xrAvailable&&<button className="secondary" onClick={onXR}>使用 WebXR 空間追蹤</button>}
   {camera==='ready'&&!demo&&<small>GPS 誤差：{accuracy===null?'尚未取得':`約 ±${Math.round(accuracy)} m`}。附近 {nearby.length} 條已確認埋深線形，當前畫面 {visible} 條；若為 0，請校準方向或確認位置。</small>}
   <small>縮放為數位放大，非鏡頭光學變焦。疊圖無施工定位精度；缺少埋深資料不會補畫。</small>
  </div>}
 </div>;
}
