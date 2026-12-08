import {expect,it} from 'vitest';
import {projectPipe,type CameraPose} from '../src/arProjection';
import {demoData} from '../src/model';

const pose:CameraPose={longitude:121.5654,latitude:25.0376,heading:0,pitchDown:20,roll:0,eyeHeight:1.5,rightOffset:0,forwardOffset:0,width:390,height:844,verticalFov:70,zoom:1};
const pipe=demoData().features[0];
pipe.geometry={type:'LineString',coordinates:[[pose.longitude-.00002,pose.latitude+.0002],[pose.longitude+.00002,pose.latitude+.0002]]};

it('projects only lines in front of the phone and moves them with orientation and GPS',()=>{
 const ahead=projectPipe(pipe,pose);
 expect(ahead.length).toBeGreaterThan(0);
 expect(projectPipe(pipe,{...pose,heading:180})).toHaveLength(0);
 const tilted=projectPipe(pipe,{...pose,pitchDown:35});
 expect(tilted[0][0][1]).not.toBeCloseTo(ahead[0][0][1]);
 expect(projectPipe(pipe,{...pose,latitude:pose.latitude+.001})).toHaveLength(0);
});
