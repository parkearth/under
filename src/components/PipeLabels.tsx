import {systems,type System} from '../model';

export type PipeMark={system:System;x:number;y:number};
export default function PipeLabels({marks,width,height}:{marks:PipeMark[];width:number;height:number}){
 if(width<=0||height<=0||!marks.length)return null;
 const used:number[]=[];
 const placed=marks.slice(0,6).map(mark=>{
  const labelWidth=94,boxHeight=32;
  const left=mark.x+22+labelWidth<width-8?mark.x+22:Math.max(8,mark.x-22-labelWidth);
  let top=Math.max(195,Math.min(height-185,mark.y-48));
  for(let tries=0;tries<8&&used.some(y=>Math.abs(y-top)<35);tries++)top=Math.max(195,Math.min(height-185,top+(tries%2?-(tries+1)*17:(tries+1)*17)));
  used.push(top);
  return {...mark,left,top,labelWidth,boxHeight};
 });
 return <svg className="pipe-leader-labels" viewBox={`0 0 ${width} ${height}`} aria-label="管線類別引線標籤">{placed.map((mark,i)=>{
  const color=systems[mark.system].color;
  return <g key={mark.system+'-'+i}>
   <path d={`M${mark.x.toFixed(1)} ${mark.y.toFixed(1)} L${(mark.left+(mark.left>mark.x?0:mark.labelWidth)).toFixed(1)} ${(mark.top+mark.boxHeight/2).toFixed(1)}`} stroke={color} strokeWidth="2" fill="none"/>
   <circle cx={mark.x} cy={mark.y} r="4" fill={color} stroke="#0b1220" strokeWidth="2"/>
   <rect x={mark.left} y={mark.top} width={mark.labelWidth} height={mark.boxHeight} rx="9" fill="#0b1220e8" stroke={color} strokeWidth="1"/>
   <text x={mark.left+mark.labelWidth/2} y={mark.top+21} textAnchor="middle" fill={color} fontSize="13" fontWeight="700">{systems[mark.system].label}</text>
  </g>})}</svg>;
}
