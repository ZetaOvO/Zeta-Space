import {createRequire} from 'node:module';
import {existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {dirname,join,resolve,sep} from 'node:path';

const root=dirname(process.execPath);
const modules=[];
const files={
  'runtime/dlss5/koffi.node':'196305a93e64abcdbf4eec855df93546903c2dc31c511e076e609c9ceb7856e1',
  'dxgi.dll':'0cee63f9c9f13f3ac909c5b4903f4dbb4b719a7ab3b4f13b0deaf83c814b94f7',
  'renodx-dlss5.addon64':'d5adf82eb44b065f4c590ac91fe824bab07afea0eb9f994bde936710c8593952',
  'nvngx_dlssnr.dll':'e16bcf15e16e13f527491cdf7845b2fe6521a738d8f7c9c721866a8496e1fc8e'
};

export function prepareNR(){
  const binding=join(root,'runtime/dlss5/koffi.node');
  if(modules.length||!existsSync(binding))return;
  let core;
  try{
    const system=join(process.env.SystemRoot,'System32');
    const key=execFileSync(join(system,'reg.exe'),[
      'query','HKLM\\SOFTWARE\\NVIDIA Corporation\\Global\\NGXCore','/v','FullPath'
    ],{windowsHide:true,encoding:'utf8',timeout:5000});
    const folder=key.match(/FullPath\s+REG_SZ\s+([^\r\n]+)/i)?.[1].trim();
    if(!folder)throw Error('NGXCore FullPath missing');
    core=resolve(folder,'_nvngx.dll');
    const store=join(system,'DriverStore','FileRepository')+sep;
    if(!core.toLowerCase().startsWith(store.toLowerCase())||!existsSync(core))
      throw Error('NGX core unavailable in DriverStore');
    for(const [file,expected] of Object.entries(files)){
      const hash=createHash('sha256').update(readFileSync(join(root,file))).digest('hex');
      if(hash!==expected)throw Error('Unexpected build of '+file);
    }
    const ini=readFileSync(join(root,'ReShade.ini'),'utf8');
    if(!/^EnableHooks=2\s*$/m.test(ini)||!/^NeuralUplift=1\s*$/m.test(ini))
      throw Error('Expected NGX-only mode with NeuralUplift enabled');
  }catch(error){
    console.warn('[DLSS5] Skipped optional integration:',error.message);
    return;
  }
  const koffi=createRequire(import.meta.url)(binding);
  for(const file of [join(root,'dxgi.dll'),core,join(root,'renodx-dlss5.addon64')])
    modules.push(koffi.load(file));
  console.log('[DLSS5] NGX add-on loaded after Dawn device creation',core);
  return {koffi,dxgi:modules[0]};
}
