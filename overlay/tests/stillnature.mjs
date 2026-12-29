import {landmarks} from '../engine/wjm/landmarks.js';
import {run as excursion} from './excursion.mjs';
export async function run(env){
 const {native,until,shot,config}=env;
 Object.assign(landmarks.canopy,{agl:120,pitch:-23});
 Object.assign(landmarks.reed,{up:[...landmarks.canopy.up],hours:landmarks.canopy.hours,heading:150,pitch:-4});
 config.places='canopy,fen,reed';
 return excursion({...env,shot:async name=>{
   await shot(name);
   if(name.endsWith('-loading')){
     const start=native.screen(4);
     await until(()=>native.screen(4).evaluations>=start.evaluations+30,'live frames',240000);
   }
 }});
}
