import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {SceneFilter} from './scene-filter.mjs';
import {rowCopy,saveSurface} from './nr-readback.mjs';
const folder=process.env.ZETA_NR_BIN||'external-nr';
const proof=process.argv.includes('--nr-proof')&&process.argv.includes('--verify');
const clock=()=>performance.now();
// This build of the raw video writer only flushes complete 4096-byte
// blocks until EOF. A partial block would stall a live request/response.
export function pipeSize(W,H,limit){
  const y=Math.min(limit||H,H),x=W*y/H;
  let best=Infinity,size;
  for(let h=Math.floor(y/2)*2-32;h<=Math.min(H,y+32);h+=2){
    if(h<2)continue;
    let step=1024;
    while(step>2 && ((step/2)*h)%1024===0)step/=2;
    const w=Math.min(Math.round(x/step),Math.floor(W/step))*step;
    if(!w)continue;
    const score=((w-x)/x)**2+((h-y)/y)**2;
    if(score<best){best=score;size=[w,h]}
  }
  if(!size)throw Error('Unsupported NR dimensions');
  return size;
}
export class SceneNR {
  count=0;sent=0;received=0;discarded=0;stats=[];
  constructor(){
    this.pipelined=process.argv.includes('--nr-async');
    const arg=process.argv.find(v=>v.startsWith('--nr-height='));
    this.height=arg?Number(arg.split('=')[1]):0;
    if(!Number.isInteger(this.height)||this.height<0||this.height>4320||this.height>0&&this.height<360)throw Error('Invalid --nr-height');
  }
  start(device,texture){
    this.stop();this.error=null;
    const {width:W,height:H,format}=texture;
    const [w,h]=pipeSize(W,H,this.height);
    this.w=w;this.h=h;this.scale=h!==H||w!==W;
    const exe=join(folder,'video2dlssnr.exe');
    for(const [path,hash] of [[exe,'a1fad0d96fe90ace9b1a32412079d569e75a2ed1e6fb9efa80e3e403d636f06e'],[join(folder,'nvngx_dlssnr.dll'),'e16bcf15e16e13f527491cdf7845b2fe6521a738d8f7c9c721866a8496e1fc8e']]){
      if(createHash('sha256').update(readFileSync(path)).digest('hex')!==hash)throw Error('NR binary mismatch '+path);
    }
    const args=`--nr-video --nr-arch-spoof 0 --nr-in ${w}x${h} --nr-style 0 --nr-preset 0 --nr-intensity 1 --nr-local-structure 1 --nr-local-tone 1 --nr-skin -1 --nr-detail 1 --nr-color 1 --nr-ui-correction 0 --nr-motion 1 --nr-motion-engine auto --nr-sr-preset default`.split(' ');
    const child=this.child=spawn(exe,args,{cwd:folder,windowsHide:true});
    const fail=e=>{if(this.child===child){this.error=e;this.pending?.reject(e)}};
    child.on('error',fail);child.stdin.on('error',fail);child.stdout.on('error',fail);
    child.on('exit',code=>fail(Error('NR exited '+code)));
    child.stderr.setEncoding('utf8');
    child.stderr.on('data',data=>{if(!data.startsWith('NRPROG'))console.log('[SceneNR]',data.trim())});
    child.stdout.on('data',bytes=>{
      if(this.child!==child)return;
      const p=this.pending;
      if(!p||p.n+bytes.length>p.out.length)return fail(Error('NR frame boundary'));
      p.n+=bytes.copy(p.out,p.n);
      if(p.n===p.out.length){this.received++;p.resolve(clock())}
    });
    this.pitch=Math.ceil(w/64)*256;
    this.buffer=device.createBuffer({size:h*this.pitch,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const make=(width=w,height=h,type='rgba8unorm')=>device.createTexture({size:[width,height],format:type,
      usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.COPY_SRC|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
    this.filter=new SceneFilter(device,format);
    this.target=make(W,H,format);this.upload=make();
    this.slots=Array.from({length:this.pipelined?2:1},()=>({low:make(),input:Buffer.allocUnsafe(w*h*4),output:Buffer.allocUnsafe(w*h*4)}));
    console.log('[SceneNR] processing',w,h,'display',W,H,format);
  }
  async transfer(slot){
    let timer,pending;
    try{return await new Promise((resolve,reject)=>{
      if(this.error)return reject(this.error);
      if(this.pending)return reject(Error('Duplicate NR submission'));
      pending=this.pending={resolve,reject,n:0,out:slot.output};
      timer=setTimeout(()=>reject(Error(`NR timed out after ${pending.n}/${pending.out.length} bytes`)),12000);
      this.child.stdin.write(slot.input);this.sent++;
    })}finally{clearTimeout(timer);if(this.pending===pending)this.pending=null}
  }
  async processFrame(device,texture,capture,velocity,reset){
    const {width:W,height:H,format}=texture;
    if(!/^(bgra|rgba)8unorm$/.test(format))throw Error('Unexpected format '+format);
    if(this.target?.width!==W||this.target.height!==H||this.target.format!==format)this.start(device,texture);
    if(this.error)throw this.error;
    const {buffer,pitch,w,h,filter,last}=this,cmd=device.createCommandEncoder();
    const slot=this.slots[last===this.slots[0]?1:0];
    slot.begin=clock();filter.draw(cmd,slot.low,filter.down,texture);
    cmd.copyTextureToBuffer({texture:slot.low},{buffer,bytesPerRow:pitch},[w,h]);device.queue.submit([cmd.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    try{rowCopy(buffer,pitch,w,h,slot.input)}finally{buffer.unmap()}
    slot.mapped=clock();
    // The protocol is a raw byte stream. Keep exactly one result outstanding
    // while the game builds the next frame, and never reuse a displayed edit.
    if(last)await last.ready;
    slot.sent=clock();
    slot.ready=this.transfer(slot).then(t=>{slot.received=t});
    if(this.pipelined){
      slot.ready.catch(()=>{});
      this.last=slot;
      if(!last||reset||!velocity){
        if(last)this.discarded++;
        this.haveTarget=false;return texture;
      }
    }else await slot.ready;
    const source=last||slot;
    const start=clock(),out=device.createCommandEncoder();
    device.queue.writeTexture({texture:this.upload},source.output,{bytesPerRow:w*4,rowsPerImage:h},[w,h,1]);
    if(last)filter.draw(out,this.target,filter.reproject,this.upload,last.low,texture,slot.low,velocity);
    else if(this.scale)filter.draw(out,this.target,filter.restore,this.upload,slot.low,texture);
    else filter.draw(out,this.target,filter.up,this.upload);
    device.queue.submit([out.finish()]);
    this.count++;this.haveTarget=true;const end=clock(),path=capture();
    if(process.argv.includes('--verify'))this.stats.push([this.count,source.mapped-source.begin,source.received-source.sent,end-start,end-source.begin,source.sent-source.mapped]);
    if(proof&&path&&/-(canopy|reed|fen|cabin|canopy-play|canopy-move)\.png$/.test(path)){
      writeFileSync(path+'.before.rgba',source.input);writeFileSync(path+'.after.rgba',source.output);
      const motion=last?[velocity.width,velocity.height,velocity.format]:null;
      writeFileSync(path+'.nr.json',JSON.stringify({W,H,format,w,h,count:this.count,sent:this.sent,received:this.received,pipelined:this.pipelined,discarded:this.discarded,motion}));
      if(last){writeFileSync(path+'.current.rgba',slot.input);await saveSurface(device,velocity,path+'.motion.raw')}
      await Promise.all([saveSurface(device,texture,path+'.source.raw'),saveSurface(device,this.target,path+'.result.raw')]);
    }
    if(this.count===1||path||this.count%120===0)console.log('[SceneNR] returned',this.count,w,h,format,path||'');
    return this.target;
  }
  stop(){
    const c=this.child;this.child=null;c?.kill();this.pending?.reject(Error('NR stopped'));
    this.buffer?.destroy();this.target?.destroy();this.upload?.destroy();for(const s of this.slots??[])s.low.destroy();
    if(this.last)this.discarded++;
    this.last=null;this.pending=null;this.haveTarget=false;
    this.slots=[];this.target=this.upload=this.buffer=null;
    if(c)console.log('[SceneNR] submitted',this.sent,'received',this.received,'applied',this.count,'discarded',this.discarded);
  }
}
