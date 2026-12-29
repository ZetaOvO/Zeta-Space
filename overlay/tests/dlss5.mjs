import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {run as excursion} from './excursion.mjs';

export async function run(env){
  const {native,until,shot,config,display}=env;
  const baseline=process.argv.includes('--no-dlss5');
  assert.ok(native.screen(4).quality,'DLSS SR must be enabled');
  const started=Date.now()-process.uptime()*1000;
  await excursion({...env,shot:async name=>{
    await shot(name);
    if(!name.endsWith('-loading'))return;
    // The terrain can finish streaming while the renderer is still warming shaders.
    const start=native.screen(4);
    await until(()=>native.screen(4).evaluations>=start.evaluations+15,'live SR frames',240000);
  }});
  const end=native.screen(4);
  assert.ok(!end.failed&&end.badFrames===0&&end.evaluations>=60&&end.presents>=60);
  if(end.fg)assert.ok(end.generated>0,'No generated frames');
  if(!baseline&&display.nr?.setMode){
    assert.ok(!display.renodx&&end.nrFrames>=60&&!end.nrFailed);
    assert.equal(end.nrPasses,end.nrFrames*display.nr.layers);
  }else if(!baseline){
    assert.ok(display.ticker&&!display.tickError&&display.ticks>=end.evaluations,'Missing NR frame events');
    assert.ok(statSync('ReShade.log').mtimeMs>=started,'Stale ReShade log');
    const log=readFileSync('ReShade.log','utf8');
    assert.match(log,/feature 18 created via the NGX core/);
    assert.match(log,/native D3D12 queue submission tracker installed/);
    assert.match(log,/inline feature 18 evaluation succeeded \(count=60,/);
    assert.doesNotMatch(log,/pool exhausted|Device was lost|evaluation failed|CreateFeature was not intercepted/i);
  }else assert.ok(!display.ticker&&!display.nr&&!display.renodx);
  console.log('[DLSS5 test]',config.tag,baseline?'SR control':'NR',JSON.stringify(end));
}
