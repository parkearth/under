import {describe,expect,it} from 'vitest';
import {demoData,type Facility} from '../src/model';
import {chooseScenePipes,sceneBounds} from '../src/sceneData';
import {sectionIntersections} from '../src/components/CrossSection';
import {facilityQuality} from '../src/quality';

describe('mobile 3D scene tools',()=>{
 it('keeps each available pipe system when draw budget is scarce',()=>{
  const fs=demoData().features;
  expect(chooseScenePipes([...fs.filter(f=>f.properties.system_type==='water'),...fs],5).map(f=>f.properties.system_type)).toEqual(['water','sewer','telecom','gas','common']);
 });
 it('clamps viewport cells and records missing source fields',()=>{
  expect(sceneBounds([121.5,25],.2,.001)).toEqual([121.494,24.999,121.506,25.001]);
  const f=demoData().features[0];
  expect(facilityQuality({...f,properties:{...f.properties,management_unit:null}}).missing).toContain('管理單位');
 });
 it('draws only a verified pipe intersection at its measured depth',()=>{
  const f=demoData().features[0];
  const point=f.geometry.type==='LineString'?f.geometry.coordinates[1]:[121.5654,25.0376];
  const hit=sectionIntersections([f],[point[0],point[1]],0,0);
  expect(hit.length).toBeGreaterThan(0);
  expect(hit[0].depth).toBeGreaterThan(0);
  const unverified:Facility={...f,properties:{...f.properties,depth_verified:false}};
  expect(sectionIntersections([unverified],[point[0],point[1]],0,0)).toHaveLength(0);
 });
});
