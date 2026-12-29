import {run as excursion} from './excursion.mjs';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
export async function run(env){
  const {native,display,config,hud,wait,shot,tap,until}=env;
  const state=()=>native.screen(4),trial=[];
  const test=async(layers,label,delay=2750)=>{
    assert.equal(display.nr.layers,layers);
    const initial=state().resolves;
    await until(()=>state().resolves>=initial+16,'settle '+label,90000);
    await wait(1400);
    const begin=state(),t=performance.now();await wait(delay);
    const end=state(),seconds=(performance.now()-t)/1000;
    const row={layers,label,seconds,frames:end.resolves-begin.resolves,processed:end.nrFrames-begin.nrFrames,passes:end.nrPasses-begin.nrPasses,
      fps:(end.resolves-begin.resolves)/seconds,shown:(end.presents-begin.presents)/seconds,generated:end.generated-begin.generated,quality:end.quality,bad:end.badFrames};
    console.log('[switch]',JSON.stringify(row));trial.push(row);
    assert.ok(row.frames>1&&!end.nrFailed&&!end.failed&&!end.badFrames);
    const required=end.quality?layers:0;
    assert.equal(row.processed,required?row.frames:0);assert.equal(row.passes,required*row.frames);
    if(config.visible&&config.frames==='1')assert.ok(row.generated>0);
    await shot(config.tag+'-'+label);
  };
  assert.equal(display.nr.layers,1);assert.ok(!display.renodx);
  config.places='canopy';
  await excursion({...env,shot:async name=>{
    await shot(name);
    if(name.endsWith('-loading')){
      const start=state().resolves;await until(()=>state().resolves>=start+25,'warm',120000);
    }
    if(!name.endsWith('-canopy-play'))return;
    if(!hud.perf)tap(113);
    await test(1,'single');
    for(let i=0;i<2;i++)for(const [layers,label] of [[2,'double'],[0,'off'],[1,'on']]){
      tap(121);await test(layers,label+i,Number(config.duration)||3250);
    }
    if(config.native){
      hud.change('quality',0);await until(()=>!state().quality,'SR off');await test(1,'noSR');
      hud.change('quality',1);await until(()=>state().quality===1,'SR on');await test(1,'restored');
    }
    if(hud.perf)tap(113);
  }});
  writeFileSync('artifacts/'+config.tag+'-switch.json',JSON.stringify(trial,null,2));
}
