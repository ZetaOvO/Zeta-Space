import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {saveSurface} from '../runtime/nr-readback.mjs';
import {run as switching} from './nr-switch.mjs';
import {run as acceptance} from './nr-accept.mjs';

// Test-only taps. Keep the actual game draw calls, swapchain and HUD untouched.
// Compare the premultiplied UI bytes, the scene passed to the display, and
// the game's own PNG. Include real F10 off/on transitions in the same session.
export async function run(env){
  const {display,hud,config}=env;
  assert.ok(config.verify&&display.nr?.cycle);
  assert.match(config.tag,/^[a-zA-Z0-9_-]{1,40}$/);
  const nr=display.nr,filter=nr.processFrame,paint=hud.paint;
  const frames=new Map();
  let next=null;
  nr.processFrame=async function(device,scene,capture,...rest){
    const path=capture();
    const result=await filter.call(this,device,scene,capture,...rest);
    if(path&&/-(cabin|hall|bridge|canopy|canopy-play|canopy-move|single|off|on|fast|double|hotOff|hotDouble|double[01]|off[01]|on[01]|restored|mode[1-4])\.png$/.test(path)){
      assert.equal(scene.format,'bgra8unorm');
      assert.equal(result.format,scene.format);
      const {width,height}=scene;
      if(!this.layers)assert.equal(result,scene);
      else assert.notEqual(result,scene);
      const saved=config['nr-proof']&&/-(cabin|hall|bridge|canopy|canopy-play|canopy-move|mode[1-4])\.png$/.test(path);
      if(!saved)await Promise.all([saveSurface(device,scene,path+'.source.raw'),saveSurface(device,result,path+'.result.raw')]);
      next={path,width,height,layers:this.layers,count:this.count};
    }
    return result;
  };
  hud.paint=function(...args){
    const pixels=paint.apply(this,args);
    if(next){
      assert.equal(next.path,display.nextCapture?.path);
      const bytes=pixels??this.canvas.data();
      assert.equal(bytes.byteLength,next.width*next.height*4);
      writeFileSync(next.path+'.hud.rgba',bytes);
      frames.set(next.path,next);
      next=null;
    }
    return pixels;
  };
  try{
    if(config.menu)await (await import('./nr-menu.mjs')).run(env);
    else await (config.switch?switching:acceptance)(env);
    assert.ok(frames.size>=3);
    if(config.switch||config.menu)for(const layer of [0,1,2])assert.ok([...frames.values()].some(r=>r.layers===layer));
    assert.equal(next,null);
    writeFileSync(`artifacts/${config.tag}-delivery.json`,JSON.stringify([...frames.values()],null,2));
  }finally{
    hud.paint=paint;nr.processFrame=filter;
  }
}
