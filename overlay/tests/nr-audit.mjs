// Sample a 128 x 64 grid across every processed scene. Reduction runs in one
// workgroup. No per-frame map/readback. The test fetches the completed rows once.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const shader=`
@group(0) @binding(0) var a: texture_2d<f32>;
@group(0) @binding(1) var b: texture_2d<f32>;
@group(0) @binding(2) var c: texture_2d<f32>;
@group(0) @binding(3) var<storage,read_write> rows: array<vec4u>;
var<workgroup> sums: array<vec4u,128>;
fn change(x:vec3f,y:vec3f)->u32 {return u32(round(dot(abs(x-y),vec3f(255))));}
@compute @workgroup_size(128) fn measure(@builtin(local_invocation_index) i:u32){
  let dims=textureDimensions(a);
  var result=vec4u(0);
  for(var j=0u;j<64u;j++){
    let coord=vec2i((vec2u(i,j)*2u+1u)*dims/vec2u(256u,128u));
    let x=textureLoad(a,coord,0).rgb;let y=textureLoad(b,coord,0).rgb;let z=textureLoad(c,coord,0).rgb;
    result+=vec4u(change(x,y),change(y,z),change(x,z),change(vec3f(0),x));
  }
  sums[i]=result;workgroupBarrier();
  for(var step=64u;step>0u;step=step>>1u){
    if(i<step){sums[i]+=sums[i+step];}
    workgroupBarrier();
  }
  if(i==0u){let index=rows[0].x+1u;if(index<arrayLength(&rows)){rows[index]=sums[0];}rows[0].x=index;}
}`;
export class LayerAudit {
  frames=0;active=true;
  constructor(device){
    this.device=device;
    const module=device.createShaderModule({label:'NR acceptance sample',code:shader});
    this.pipeline=device.createComputePipeline({layout:'auto',compute:{module,entryPoint:'measure'}});
    this.results=device.createBuffer({size:16*65536,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST});
    const enc=device.createCommandEncoder();enc.clearBuffer(this.results,0,this.results.size);device.queue.submit([enc.finish()]);
  }
  sample(enc,scene,first,final){
    if(!this.active)return;
    this.frames++;
    const pipeline=this.pipeline;
    if(this.last!==scene||this.lastFirst!==first||this.lastFinal!==final){
      this.group=this.device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:
        [scene.createView(),first.createView(),final.createView(),{buffer:this.results}].map((resource,binding)=>({binding,resource}))});
      this.last=scene;this.lastFirst=first;this.lastFinal=final;
    }
    const pass=enc.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,this.group);pass.dispatchWorkgroups(1,1,1);pass.end();
  }
  async save(tag,layers){
    this.active=false;const n=this.frames;
    assert.ok(n>0&&n<65536,'unexpected sample count '+n);
    const size=(n+1)*16,dest=this.device.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
    const enc=this.device.createCommandEncoder();enc.copyBufferToBuffer(this.results,0,dest,0,size);this.device.queue.submit([enc.finish()]);
    await dest.mapAsync(GPUMapMode.READ);const values=new Uint32Array(dest.getMappedRange());
    const count=values[0],rows=[];for(let i=1;i<=n;i++)rows.push(Array.from(values.subarray(4*i,4*i+4),v=>+(v/24576).toFixed(5)));
    dest.unmap();dest.destroy();this.results.destroy();assert.equal(count,n);
    const visible=rows.filter(r=>r[3]>3),total=visible.length;
    const applied=[0,1,2].map(i=>visible.filter(r=>r[i]>.1).length);
    const info={frames:n,visible:total,applied,grid:[128,64],summary:'source to first, first to final, source to final, source mean'};
    writeFileSync('artifacts/'+tag+'-audit.json',JSON.stringify({...info,rows}));console.log('[NR pixels]',JSON.stringify(info));
    assert.ok(total>20&&applied[0]===total&&applied[2]===total,'First pass missing');
    if(layers===2)assert.ok(applied[1]===total,'Second pass missing');
    else assert.equal(applied[1],0);
  }
}
