import assert from 'node:assert/strict';
import {writeFileSync,readFileSync,statSync} from 'node:fs';
import {run as cabin} from './stillcabin.mjs';
import {run as nature} from './stillnature.mjs';
import {run as flight} from './excursion.mjs';

// Verification-only texture copies. The pre-grade pass and the final game PNG
// refer to one rendered frame. No replacement of the renderer's input or output.
async function dump(device,texture,bytes,file){
  const {width,height,usage,format}=texture;
  assert.ok(usage&GPUTextureUsage.COPY_SRC,file+' not copyable');
  const pitch=Math.ceil(bytes*width/256)*256;
  const dst=device.createBuffer({size:pitch*height,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  try{
    const cmd=device.createCommandEncoder();
    cmd.copyTextureToBuffer({texture},{buffer:dst,bytesPerRow:pitch},[width,height]);
    device.queue.submit([cmd.finish()]);
    await dst.mapAsync(GPUMapMode.READ);
    const buf=Buffer.from(dst.getMappedRange());
    const pixels=Buffer.allocUnsafe(width*height*bytes);
    for(let row=0;row<height;row++)buf.copy(pixels,row*width*bytes,row*pitch,row*pitch+width*bytes);
    dst.unmap();writeFileSync(file,pixels);
    return {file,format,width,height};
  }finally{dst.destroy()}
}
export async function run(env){
  const {config,display,shot,native,until,wait}=env;
  const {tag}=config;
  const disabled=!!config['no-dlss5'],direct=!disabled&&(!!config['nr-gpu']||!(config['nr-renodx']||config['scene-nr']||config['nr-double'])),external=!direct&&!disabled&&!!(config['scene-nr']||config['nr-double']);
  const reno=!direct&&!disabled&&(!config['scene-nr']||config['nr-double']);
  assert.match(tag,/^[a-zA-Z0-9_-]{1,40}$/);
  if(direct&&config['nr-audit']){
    const {LayerAudit}=await import('./nr-audit.mjs');display.nr.audit=new LayerAudit(display.device);
  }
  const started=Date.now()-process.uptime()*1000;
  const original=display.resolve,paint=display.paint;
  const samples=[],summaries=[];let armed='',jobs=null;
  const sequence=[],length=Number(config.sequence||0);
  assert.ok(Number.isInteger(length)&&length>=0&&length<=64);
  let recording=false;
  const down=key=>{
    if(key===87&&length&&config.site!=='cabin'&&!sequence.length)recording=true;
    env.down(key);
  };
  display.resolve=function(c,m,z,r,...rest){
    const ok=original.call(this,c,m,z,r,...rest);
    if(recording&&ok&&sequence.length<length){
      const file='artifacts/'+tag+'-flight-'+sequence.length;
      writeFileSync(file+'.cam',new Uint8Array(this.frameData.buffer));
      const frame=Promise.all([[c,8,'.f16'],[m,4,'.mv'],[z,4,'.z']].map(([src,n,suffix])=>dump(this.device,src,n,file+suffix)));
      frame.catch(()=>{});sequence.push(frame);
    }
    if(armed&&ok){
      const file='artifacts/'+armed;
      writeFileSync(file+'.cam',new Uint8Array(this.frameData.buffer));
      jobs=Promise.all([[c,8,'.f16'],[m,4,'.mv'],[z,4,'.z'],[r,8,'.recon']].map(([src,n,suffix])=>dump(this.device,src,n,file+suffix)));
      jobs.catch(()=>{});armed='';
    }
    return ok;
  };
  display.paint=function(...args){
    const wasWorld=this.resolved,now=performance.now();
    const rv=paint.apply(this,args);
    if(wasWorld)samples.push([performance.now(),performance.now()-now,this.ticks??0,this.nr?.count??0]);
    return rv;
  };
  const sample=async name=>{
    const begin=native.screen(4),start=performance.now(),i=samples.length;
    const applied=display.nr?.count??0,ticked=display.ticks??0;
    await wait(Number(config.measure)||5200);
    const finish=performance.now(),end=native.screen(4),dt=(finish-start)/1000;
    const part=samples.slice(i),intervals=part.slice(1).map((a,j)=>a[0]-part[j][0]).sort((a,b)=>a-b);
    const q=f=>+intervals[Math.floor(f*(intervals.length-1))]?.toFixed(2);
    const row={name,sec:dt,n:part.length,fps:part.length/dt,shown:(end.presents-begin.presents)/dt,generated:end.generated-begin.generated,medianMs:q(.5),p95Ms:q(.95),maxMs:q(1),status:end.status,bad:end.badFrames,
      applied:(display.nr?.count??0)-applied,notified:(display.ticks??0)-ticked};
    assert.ok(row.n>=3&&!end.failed&&end.badFrames===0);
    if(direct){
      row.gpuFrames=end.nrFrames-begin.nrFrames;row.gpuPasses=end.nrPasses-begin.nrPasses;
      assert.equal(row.gpuFrames,row.n);assert.equal(row.gpuPasses,row.n*(config['nr-double']?2:1));
      assert.equal(end.nrFailed,false);
    }
    console.log('[result]',JSON.stringify(row));summaries.push(row);
    if(direct||external)assert.equal(row.applied,row.n,'Missing scene edits');
    if(reno)assert.equal(row.notified,row.n,'Missing D3D12 notifications');
    if(config.visible&&config.frames==='1')assert.ok(row.generated>0,'FG off');
  };
  const capture=async name=>{
    const measure=/-(canopy|fen|reed|cabin)$/.test(name);
    if(measure){await sample(name);if(config.dump){armed=name;jobs=null}}
    await shot(name);
    if(measure&&config.dump){assert.ok(!armed&&jobs,'Missing resolution data');console.log('[NR capture]',JSON.stringify(await jobs))}
    if(config.site==='one'&&name.endsWith('-loading')){
      const n=native.screen(4).evaluations;
      await until(()=>native.screen(4).evaluations>=n+25,'warm SR',220000);
    }
  };
  try{
    const scenario=config.site==='cabin'?cabin:config.site==='one'?flight:nature;
    await scenario({...env,shot:capture,down});
    if(length){
      await Promise.all(sequence);
      assert.equal(sequence.length,length);
      console.log('[NR sequence]',tag,sequence.length);
    }
    const end=native.screen(4);assert.ok(!end.failed&&end.badFrames===0);
    assert.equal(!!display.renodx,!!reno,'Unexpected RenoDX activation');
    assert.equal(!!display.nr,external||direct,'Unexpected post filter activation');
    if(reno){
      assert.ok(display.ticker);assert.ok(display.ticks>=end.evaluations);
      assert.ok(statSync('ReShade.log').mtimeMs>=started);
      const log=readFileSync('ReShade.log','utf8');
      assert.match(log,/native D3D12 queue submission tracker installed/);
      assert.match(log,/inline feature 18 evaluation succeeded \(count=60,/);
      assert.doesNotMatch(log,/pool exhausted|Device was lost|evaluation failed|CreateFeature was not intercepted/i);
    }
    if(direct){
      assert.ok(end.nrFrames>20&&!end.nrFailed);assert.equal(end.nrFrames,display.nr.count);
      assert.equal(end.nrPasses,end.nrFrames*(config['nr-double']?2:1));
      assert.ok(!display.nr.child&&!display.renodx&&!display.ticker);
      if(display.nr.audit)await display.nr.audit.save(tag,display.nr.layers);
    }
    if(external){
      const nr=display.nr;
      assert.ok(nr.count>20,'no external result');
      assert.equal(nr.sent,nr.count+nr.discarded+(nr.last?1:0));
      assert.ok(nr.sent>=nr.received&&nr.sent-nr.received<=1);
    }
  }finally{
    display.resolve=original;display.paint=paint;
    writeFileSync('artifacts/'+tag+'-frames.json',JSON.stringify({summaries,samples,transfer:display.nr?.stats}));
  }
}
