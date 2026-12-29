import {writeFileSync} from 'node:fs';
export function rowCopy(buffer,pitch,w,h,out){
  const view=Buffer.from(buffer.getMappedRange());
  if(w*4===pitch)view.copy(out);
  else for(let y=0;y<h;y++)view.copy(out,y*w*4,y*pitch,y*pitch+w*4);
}
export async function saveSurface(device,texture,path){
  const {width:w,height:h}=texture,pitch=Math.ceil(w/64)*256;
  const buffer=device.createBuffer({size:pitch*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  try{
    const cmd=device.createCommandEncoder();cmd.copyTextureToBuffer({texture},{buffer,bytesPerRow:pitch},[w,h]);
    device.queue.submit([cmd.finish()]);await buffer.mapAsync(GPUMapMode.READ);
    const raw=Buffer.allocUnsafe(w*h*4);rowCopy(buffer,pitch,w,h,raw);buffer.unmap();
    writeFileSync(path,raw);
  }finally{buffer.destroy()}
}
