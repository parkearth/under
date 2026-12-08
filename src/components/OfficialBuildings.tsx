import {useEffect,useRef,useState} from 'react';
import {can3D,systems,type Facility} from '../model';
import PipeLabels,{type PipeMark} from './PipeLabels';
import {chooseScenePipes,sceneBounds} from '../sceneData';

// The City publishes an I3S LOD1 building scene, streamed by the ArcGIS SDK.
// Nothing from this service is rebranded as a surveyed underground elevation.
export const BUILDING_SERVICE='https://historygis.udd.gov.taipei/arcgis/rest/services/Hosted/LOD1_2025/SceneServer/layers/0';
const SDK='https://js.arcgis.com/4.34/';
let sdkPromise:Promise<void>|undefined;
function within<T>(promise:Promise<T>,milliseconds:number):Promise<T>{return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('載入逾時')),milliseconds);promise.then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)})})}
function loadSdk(){
 if(sdkPromise)return sdkPromise;
 sdkPromise=new Promise<void>((resolve,reject)=>{
  if((window as any).$arcgis?.import){resolve();return;}
  if(!document.querySelector('link[data-undercity-arcgis]')){
   const css=document.createElement('link');css.rel='stylesheet';css.href=SDK+'esri/themes/dark/main.css';css.dataset.undercityArcgis='';document.head.appendChild(css);
  }
  const script=document.createElement('script');script.src=SDK;script.async=true;
  script.onload=()=>((window as any).$arcgis?.import?resolve():reject(Error('3D 建物引擎未載入')));
  script.onerror=()=>reject(Error('3D 建物引擎下載失敗'));
  document.head.appendChild(script);
 }).catch(e=>{sdkPromise=undefined;throw e;});
 return sdkPromise;
}

type Props={features:Facility[];viewCenter:[number,number];depth:number;opacity:number;mapOpacity:number;onSelect:(f:Facility)=>void;onFallback:(message:string)=>void;registerViewport:(getBounds:()=>[number,number,number,number])=>void;onSceneMove:(bounds:[number,number,number,number])=>void};
export default function OfficialBuildings({features,viewCenter,depth,opacity,mapOpacity,onSelect,onFallback,registerViewport,onSceneMove}:Props){
 const host=useRef<HTMLDivElement>(null),context=useRef<any>(null),selection=useRef(onSelect),fallback=useRef(onFallback),moved=useRef(onSceneMove),register=useRef(registerViewport),currentFeatures=useRef(features),currentDepth=useRef(depth);
 const [state,setState]=useState<'loading'|'ready'>('loading'),[marks,setMarks]=useState<PipeMark[]>([]),[viewport,setViewport]=useState({width:0,height:0});selection.current=onSelect;fallback.current=onFallback;moved.current=onSceneMove;register.current=registerViewport;currentFeatures.current=features;currentDepth.current=depth;
 useEffect(()=>{
  let cancelled=false;let view:any;
  (async()=>{
   try{
    await within(loadSdk(),25000);
    if(cancelled||!host.current)return;
    const [Map,SceneView,SceneLayer,GraphicsLayer,Graphic,WebTileLayer,Basemap,Ground,Point]=await (window as any).$arcgis.import([
     '@arcgis/core/Map.js','@arcgis/core/views/SceneView.js','@arcgis/core/layers/SceneLayer.js',
     '@arcgis/core/layers/GraphicsLayer.js','@arcgis/core/Graphic.js','@arcgis/core/layers/WebTileLayer.js','@arcgis/core/Basemap.js','@arcgis/core/Ground.js','@arcgis/core/geometry/Point.js'
    ]);
    if(cancelled||!host.current)return;
    const buildings=new SceneLayer({url:BUILDING_SERVICE,title:'臺北市都發局 2025 LOD1 建物白模',opacity:.7,popupEnabled:false});
    const pipes=new GraphicsLayer({title:'已確認埋深管線',elevationInfo:{mode:'relative-to-ground'},opacity});
    const projections=new GraphicsLayer({title:'管線地表投影',elevationInfo:{mode:'relative-to-ground'},opacity:.6});
    const basemap=new Basemap({baseLayers:[new WebTileLayer({urlTemplate:'https://tile.openstreetmap.org/{level}/{col}/{row}.png',copyright:'© OpenStreetMap contributors'})]});
    const map=new Map({basemap,ground:new Ground({layers:[]}),layers:[buildings,projections,pipes]});
    map.ground.opacity=mapOpacity;
    view=new SceneView({container:host.current,map,viewingMode:'local',camera:{position:{longitude:viewCenter[0],latitude:viewCenter[1]-.003,z:420},heading:0,tilt:72},environment:{background:{type:'color',color:[9,20,35,1]},starsEnabled:false,atmosphereEnabled:false},popupEnabled:false,ui:{components:['attribution']}});
    await within(view.when(),25000);
    await within(view.whenLayerView(buildings),25000);
    if(cancelled)return;
    const viewportBounds=()=>{
     const points=[{x:view.width*.12,y:view.height*.45},{x:view.width*.88,y:view.height*.45},{x:view.width*.12,y:view.height*.8},{x:view.width*.88,y:view.height*.8}].map(p=>view.toMap(p)).filter((p:any)=>p&&Number.isFinite(p.longitude)&&Number.isFinite(p.latitude));
     const c=view.center;const longitude=c.longitude??viewCenter[0],latitude=c.latitude??viewCenter[1];
     if(points.length<2)return sceneBounds([longitude,latitude]);
     const xs=points.map((p:any)=>p.longitude),ys=points.map((p:any)=>p.latitude);
     return sceneBounds([longitude,latitude],Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
    };
    register.current(viewportBounds);
    const stationary=view.watch('stationary',(value:boolean)=>{if(value)moved.current(viewportBounds())});
    const click=view.on('click',async(e:any)=>{const hit=await view.hitTest(e,{include:[pipes],exclude:[map.ground]});const graphic=hit.results.find((r:any)=>r.graphic?.layer===pipes)?.graphic;const f=context.current?.byId.get(graphic?.attributes?.uid);if(f)selection.current(f);});
    const updateLabels=()=>{
     if(cancelled||!view.width||!view.height)return;
     setViewport({width:view.width,height:view.height});
     const best=new globalThis.Map<string,{mark:PipeMark;score:number}>();
     for(const f of chooseScenePipes(currentFeatures.current)){
      if(f.geometry.type!=='LineString'||Math.min(f.properties.start_depth!,f.properties.end_depth!)>currentDepth.current)continue;
      const p=f.geometry.coordinates[Math.floor(f.geometry.coordinates.length/2)];
      const screen=view.toScreen(new Point({longitude:p[0],latitude:p[1],z:.5,spatialReference:{wkid:4326}}));
      if(!screen||screen.x<12||screen.x>view.width-12||screen.y<230||screen.y>view.height-170)continue;
      const score=(screen.x-view.width/2)**2+(screen.y-view.height*.6)**2;
      const type=f.properties.system_type;
      if(!best.has(type)||best.get(type)!.score>score)best.set(type,{mark:{system:type,x:screen.x,y:screen.y},score});
     }
     setMarks([...best.values()].sort((a,b)=>a.score-b.score).slice(0,5).map(v=>v.mark));
    };
    const labelTimer=window.setInterval(updateLabels,280);updateLabels();
    context.current={view,map,buildings,pipes,projections,Graphic,byId:new globalThis.Map(),click,labelTimer,stationary};
    setState('ready');
   }catch(e){if(!cancelled)fallback.current(`官方建物服務無法載入：${e instanceof Error?e.message:'請稍後再試'}；已切回原有 3D`);view?.destroy();view=undefined;}
  })();
  return()=>{cancelled=true;context.current?.click.remove();context.current?.stationary.remove();if(context.current?.labelTimer)clearInterval(context.current.labelTimer);context.current=null;view?.destroy();};
 },[viewCenter[0],viewCenter[1]]);
 useEffect(()=>{
  const c=context.current;if(!c)return;
  c.pipes.removeAll();c.projections.removeAll();c.byId.clear();
  for(const f of chooseScenePipes(features)){
   if(f.geometry.type!=='LineString')continue;
   const coords=f.geometry.coordinates,dist=[0];
   for(let i=1;i<coords.length;i++)dist[i]=dist[i-1]+Math.hypot((coords[i][0]-coords[i-1][0])*100800,(coords[i][1]-coords[i-1][1])*110800);
   const total=dist.at(-1)||1,paths=coords.map((p,i)=>[p[0],p[1],-(f.properties.start_depth!+(f.properties.end_depth!-f.properties.start_depth!)*dist[i]/total)*8]);
   const uid=f.properties.data_source+'#'+f.properties.id;c.byId.set(uid,f);
   c.pipes.add(new c.Graphic({geometry:{type:'polyline',paths:[paths],hasZ:true,spatialReference:{wkid:4326}},attributes:{uid},symbol:{type:'line-3d',symbolLayers:[{type:'path',profile:'circle',width:1.8,height:1.8,material:{color:systems[f.properties.system_type].color}}]}}));
   c.projections.add(new c.Graphic({geometry:{type:'polyline',paths:[coords.map(p=>[p[0],p[1],.5])],hasZ:true,spatialReference:{wkid:4326}},symbol:{type:'line-3d',symbolLayers:[{type:'line',size:2,material:{color:systems[f.properties.system_type].color}}]}}));
  }
 },[features,state]);
 useEffect(()=>{const c=context.current;if(!c)return;c.pipes.opacity=opacity;c.projections.opacity=opacity*.65;c.map.ground.opacity=mapOpacity;
  // ArcGIS does not provide the Three.js section plane; hide pipes beyond the chosen depth.
  c.pipes.graphics.forEach((g:any)=>{const f=c.byId.get(g.attributes.uid);g.visible=!!f&&Math.min(f.properties.start_depth,f.properties.end_depth)<=depth;});
 },[depth,opacity,mapOpacity,features,state]);
 return <><div className="scene official-building-scene" ref={host}/><PipeLabels marks={marks} width={viewport.width} height={viewport.height}/>{state==='loading'&&<div className="building-loading glass">正在串流臺北市官方 3D 建物…</div>}
  <div className="scene-caption"><span>UNDERGROUND / OFFICIAL BUILDINGS</span><h2>地上與地下，同一座城市</h2><p>臺北市都發局 2025 LOD1 建物白模 · © OpenStreetMap contributors · 管線埋深 ×8 示意</p></div>
  <div className="scene-attribution"><a href={BUILDING_SERVICE} target="_blank" rel="noreferrer">建物來源：臺北市都發局 2025 LOD1</a> · 平面地表示意／垂直高程未配準，非施工定位</div>
  <div className="view-controls"><button onClick={()=>context.current?.view.goTo({center:viewCenter,zoom:17,tilt:0})}>俯視</button><button onClick={()=>context.current?.view.goTo({center:viewCenter,zoom:17,tilt:70})}>透視</button></div>
 </>;
}
