// The display surface is BGRA. Do the format conversion, alpha fill and
// optional scale on the GPU instead of scanning every pixel in JavaScript.
const shader=`
struct Vertex { @builtin(position) position: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i:u32) -> Vertex {
  let uv=vec2f(f32((i<<1u)&2u),f32(i&2u));
  return Vertex(vec4f(uv*vec2f(2,-2)+vec2f(-1,1),0,1),uv);
}
@group(0) @binding(0) var linearSampler: sampler;
@group(0) @binding(1) var image: texture_2d<f32>;
@group(0) @binding(2) var low: texture_2d<f32>;
@group(0) @binding(3) var scene: texture_2d<f32>;
@group(0) @binding(4) var current: texture_2d<f32>;
@group(0) @binding(5) var velocity: texture_2d<f32>;
@fragment fn convert(v: Vertex) -> @location(0) vec4f {
  return vec4f(textureSampleLevel(image,linearSampler,v.uv,0).rgb,1);
}
// Restore high-frequency detail from the same full-size source frame.
@fragment fn restore(v: Vertex) -> @location(0) vec4f {
  let processed=textureSampleLevel(image,linearSampler,v.uv,0).rgb;
  let base=textureSampleLevel(low,linearSampler,v.uv,0).rgb;
  let original=textureLoad(scene,vec2i(v.position.xy),0).rgb;
  return vec4f(clamp(processed+original-base,vec3f(0),vec3f(1)),1);
}
// Only the previous edit is transported to the current game frame. Motion
// is normalized prevUV - curUV, as in the game's temporal-surface pass.
@fragment fn reproject(v: Vertex) -> @location(0) vec4f {
  let original=textureLoad(scene,vec2i(v.position.xy),0).rgb;
  let uv=v.uv+textureLoad(velocity,vec2i(v.uv*vec2f(textureDimensions(velocity))),0).xy;
  if(!all(uv>=vec2f(0)) || !all(uv<vec2f(1))) { return vec4f(original,1); }
  let prior=textureSampleLevel(low,linearSampler,uv,0).rgb;
  let edit=textureSampleLevel(image,linearSampler,uv,0).rgb-prior;
  let now=textureSampleLevel(current,linearSampler,v.uv,0).rgb;
  let diff=abs(now-prior);
  let keep=1-smoothstep(0.045,0.18,max(diff.r,max(diff.g,diff.b)));
  return vec4f(clamp(original+edit*keep,vec3f(0),vec3f(1)),1);
}`;
export class SceneFilter {
  constructor(device,format,fp16=false){
    this.device=device;
    const module=device.createShaderModule({label:'Scene NR transfer',code:shader});
    this.sampler=device.createSampler({minFilter:'linear',magFilter:'linear'});
    const pipe=(entryPoint,format)=>device.createRenderPipeline({label:'NR '+entryPoint,layout:'auto',
      vertex:{module,entryPoint:'vs'},fragment:{module,entryPoint,targets:[{format}]},primitive:{topology:'triangle-list'}});
    this.down=pipe('convert',fp16?'rgba16float':'rgba8unorm');this.up=pipe('convert',format);
    this.restore=pipe('restore',format);
    if(fp16)return;
    this.reproject=pipe('reproject',format);
  }
  draw(cmd,output,pipeline,...textures){
    const resources=[this.sampler,...textures.map(texture=>texture.createView())];
    const bind=this.device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:resources.map((resource,binding)=>({binding,resource}))});
    const pass=cmd.beginRenderPass({colorAttachments:[{view:output.createView(),loadOp:'clear',clearValue:[0,0,0,1],storeOp:'store'}]});
    pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.draw(3);pass.end();
  }
}
