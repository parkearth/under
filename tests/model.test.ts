import {describe,it,expect} from 'vitest';import {demoData,can3D} from '../src/model';
describe('depth safety',()=>{
 it('never renders unverified depth',()=>{const f=demoData().features[0];f.properties.depth_verified=false;expect(can3D(f)).toBe(false)});
 it('rejects unknown units and missing endpoint',()=>{const f=demoData().features[0];f.properties.depth_unit=null;expect(can3D(f)).toBe(false);f.properties.depth_unit='m';f.properties.end_depth=null;expect(can3D(f)).toBe(false)});
 it('rejects invalid numeric depth',()=>{const f=demoData().features[0];f.properties.start_depth=NaN;expect(can3D(f)).toBe(false);f.properties.start_depth=-1;expect(can3D(f)).toBe(false)});
 it('labels every synthetic feature',()=>{expect(demoData().features.every(f=>f.properties.demo&&f.properties.id.startsWith('DEMO-'))).toBe(true)});
});
