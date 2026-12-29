import assert from 'node:assert/strict';
import {run as excursion} from './excursion.mjs';
export async function run(env){
  const {config,hud,tap,display,shot,wait,until,native}=env;
  const nr=display.nr,state=()=>native.screen(4);
  assert.ok(nr?.setMode&&!display.renodx);
  const focus=label=>{
    hud.sync(hud.screen());
    const i=hud.items.findIndex(row=>row[0]===label);
    assert.ok(i>=0,label);
    for(let n=hud.items.length;hud.focus!==i&&n--; )tap(40);
    assert.equal(hud.focus,i);
  };
  const check=async(layers,limit,label)=>{
    assert.equal(nr.layers,layers);assert.equal(nr.limit,limit);
    await wait(850);
    const a=state();await until(()=>state().resolves>=a.resolves+8,label);
    const b=state(),frames=b.resolves-a.resolves;
    assert.equal(b.nrPasses-a.nrPasses,frames*layers);
    assert.equal(b.nrFrames-a.nrFrames,layers?frames:0);
    assert.ok(!b.nrFailed&&!b.badFrames&&!b.failed);
    assert.equal(nr.src?.height,layers?limit||b.height:undefined);
    console.log('[menu]',label,layers,limit,frames,display.nrInfo());
    await shot(config.tag+'-'+label);
  };
  await excursion({...env,shot:async name=>{
    await shot(name);
    if(!name.endsWith('-pause'))return;
    focus('系统设置');tap(13);await until(()=>hud.screen()==='settings','settings');
    focus('DLSS 5 神经渲染');
    if(config.restore)await check(2,720,'restored');
    else{
      await check(1,0,'single');tap(37);await check(0,0,'off');
      tap(39);await check(1,0,'on');tap(40);tap(39);await check(1,720,'fast');
      tap(38);tap(39);await check(2,720,'double');
      tap(121);await check(0,720,'hotOff');tap(121);tap(121);await check(2,720,'hotDouble');
    }
    tap(27);await until(()=>hud.screen()==='pause','back');
  }});
}
