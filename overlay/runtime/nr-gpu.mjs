import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {native} from './dx12.mjs';
import {SceneFilter} from './scene-filter.mjs';
const proof=process.argv.includes('--nr-proof')&&process.argv.includes('--verify');
// All world pixels remain on the same D3D12 queue. Only verification builds
// request readback of selected captures, with a separate layer-one image.
export class SceneGPU {
  count=0;passes=0;reset=true;
  constructor(layers,resolution=0){
    this.layers=layers;
    this.limit=Number(process.argv.find(x=>x.startsWith('--nr-height='))?.split('=')[1]??(resolution?720:0));
    if(!Number.isInteger(this.limit)||this.limit&&this.limit<360||this.limit>4320)throw Error('Invalid --nr-height');
    const hash=createHash('sha256').update(readFileSync('nvngx_dlssnr.dll')).digest('hex');
    if(hash!=='e16bcf15e16e13f527491cdf7845b2fe6521a738d8f7c9c721866a8496e1fc8e')throw Error('Unsupported DLSSNR runtime');
  }
  setMode(layers,limit=this.limit){
    if(this.layers===layers&&this.limit===limit)return;
    this.release ||= !!this.target&&(layers<this.layers||limit!==this.limit);
    this.layers=layers;this.limit=limit;this.reset=true;this.haveTarget=false;
  }
  cycle(){this.setMode((this.layers+1)%3);return this.layers}
  prepare(){
    // screen(9) clears nrReady. Release before the next SR resolve.
    if(this.release){native.screen(9);this.stop();this.release=false}
  }
  allocate(device,{width,height,format}){
    this.stop();
    this.filter=new SceneFilter(device,format,true);
    const h=Math.min(this.limit||height,height),w=h===height?width:Math.min(width,Math.round(width*h/height/2)*2);
    this.scaled=h!==height;
    const make=type=>device.createTexture({size:type==='rgba16float'?[w,h]:[width,height],format:type,
      usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.COPY_SRC|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
    this.src=make('rgba16float');this.dst=make('rgba16float');this.target=make(format);
    if(proof||process.argv.includes('--verify')&&process.argv.includes('--nr-audit')){this.mid=make('rgba16float');this.first=make(format)}
    console.log('[SceneGPU] initializing',this.layers,'layer(s)',w,h,'display',width,height);
  }
  processFrame(device,texture,capture,velocity,reset){
    if(!this.layers||this.release)return texture;
    const {width,height,format}=texture;
    if(this.target?.width!==width||this.target.height!==height||this.target.format!==format)this.allocate(device,texture);
    const {src,dst,target,filter,layers}=this;
    const path=proof&&capture(),save=path&&/-(canopy|reed|fen|cabin|canopy-play|canopy-move|hall|bridge|mode[1-4])\.png$/.test(path);
    const cmd=device.createCommandEncoder();filter.draw(cmd,src,filter.down,texture);device.queue.submit([cmd.finish()]);
    const intermediate=layers===2&&(save||this.audit?.active);
    const completed=native.screen(8,src,dst,layers,!!reset||this.reset,intermediate?this.mid:undefined);
    this.reset=false;
    if(!completed)throw Error('GPU NR unavailable, see graphics.log');
    if(completed!==layers){
      this.layers=completed;this.reset=true;
      console.warn('[SceneGPU] reduced to',completed,'pass, see graphics.log');
    }
    this.passes+=completed;
    const out=device.createCommandEncoder();
    const compose=(to,from)=>this.scaled?filter.draw(out,to,filter.restore,from,src,texture):filter.draw(out,to,filter.up,from);
    compose(target,dst);
    if(intermediate&&completed===2)compose(this.first,this.mid);
    this.audit?.sample(out,texture,intermediate&&completed===2?this.first:target,target);
    device.queue.submit([out.finish()]);this.haveTarget=true;
    if(++this.count===1||this.count%300===0)console.log('[SceneGPU] returned',this.count,layers);
    if(save)return this.verify(device,texture,path);
    return target;
  }
  async verify(device,texture,path){
    const {saveSurface}=await import('./nr-readback.mjs');
    const {width,height,format}=texture;
    const pairs=[[texture,'.source.raw'],[this.target,'.result.raw']];if(this.layers===2&&this.first)pairs.push([this.first,'.first.raw']);
    await Promise.all(pairs.map(([surface,suffix])=>saveSurface(device,surface,path+suffix)));
    writeFileSync(path+'.gpu.json',JSON.stringify({width,height,format,working:[this.src.width,this.src.height],layers:this.layers,count:this.count,state:native.screen(4)}));
    return this.target;
  }
  stop(){
    for(const key of ['target','src','dst','mid','first']){this[key]?.destroy();this[key]=null}
    this.haveTarget=false;
  }
}
