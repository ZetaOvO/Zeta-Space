// Win64 only. Dawn and the game keep their native D3D12 device, queue and
// swapchain. RenoDX 4.7 also needs ReShade's queue-init and present events.
// Create a small, unshown swapchain on the same adapter before screen(0),
// then present it once per resolved world frame. No game pixels travel here.
function guid(text){
  const bytes=Buffer.from(text.replaceAll('-',''),'hex');
  bytes.subarray(0,4).reverse();bytes.subarray(4,6).reverse();bytes.subarray(6,8).reverse();
  return bytes;
}
function check(hr,label){
  if(hr<0)throw Error(`${label} HRESULT 0x${(hr>>>0).toString(16)}`);
}
export function createFrameEvents({koffi:k,dxgi},adapterName){
  if(process.platform!=='win32'||process.arch!=='x64')throw Error('D3D12 events require Windows x64');
  const createDevice=dxgi.func('int __stdcall D3D12CreateDevice(void*,uint32_t,void*,_Out_ void**)');
  const createFactory=dxgi.func('int __stdcall CreateDXGIFactory1(void*,_Out_ void**)');
  // COM method slots include the inherited IUnknown, IDXGIObject and
  // ID3D12Object methods. These are the standard x64 Windows SDK interfaces.
  const method=(p,slot)=>k.decode(k.decode(p,'void *'),8*slot,'void *');
  const release=k.proto('uint32_t __stdcall Release(void*)');
  const enumerate=k.proto('int __stdcall EnumAdapters1(void*,uint32_t,_Out_ void**)');
  const desc=k.proto('int __stdcall GetDesc1(void*,void*)');
  const queue=k.proto('int __stdcall CreateCommandQueue(void*,void*,void*,_Out_ void**)');
  const swap=k.proto('int __stdcall CreateSwapChainForComposition(void*,void*,void*,void*,_Out_ void**)');
  const present=k.proto('int __stdcall Present(void*,uint32_t,uint32_t)');
  let closed=false;
  const held=[],out=[null];
  function own(hr,label){
    check(hr,label);
    const ptr=out[0];out[0]=null;
    if(!ptr)throw Error('No '+label);
    held.push(ptr);return ptr;
  }
  function close(){
    if(closed)return;
    closed=true;
    while(held.length){const p=held.pop();k.call(method(p,2),release,p)}
  }
  try{
    const factory=own(createFactory(guid('50c83a1c-e072-4c48-87b0-3630fa36a6d0'),out),'IDXGIFactory2');
    let adapter;
    for(let i=0;i<32;i++){
      const hr=k.call(method(factory,12),enumerate,factory,i,out);
      if((hr>>>0)===0x887a0002)break;
      const a=own(hr,'IDXGIAdapter1');
      const info=Buffer.alloc(320);
      check(k.call(method(a,10),desc,a,info),'GetDesc1');
      const name=info.toString('utf16le',0,256).split('\0')[0];
      if(info.readUInt32LE(256)===0x10de&&name===adapterName){adapter=a;break}
    }
    if(!adapter)throw Error('No matching NVIDIA adapter for '+adapterName);
    const dev=own(createDevice(adapter,0xb000,guid('189819f1-1db6-4b57-be54-1821339b85f7'),out),'ID3D12Device');
    const q=own(k.call(method(dev,8),queue,dev,Buffer.alloc(16),guid('0ec870a6-5d7e-4c22-8cfc-5baae07616ed'),out),'ID3D12CommandQueue');
    // DXGI_SWAP_CHAIN_DESC1, flip sequential and no HWND or composition tree.
    const d=Buffer.alloc(48);
    for(const [offset,value] of [[0,16],[4,16],[8,28],[16,1],[24,32],[28,2],[36,3],[40,3]])d.writeUInt32LE(value,offset);
    const sc=own(k.call(method(factory,24),swap,factory,q,d,null,out),'IDXGISwapChain1');
    const fn=method(sc,8);
    return {tick(){if(!closed)check(k.call(fn,present,sc,0,0),'NR Present')},close};
  }catch(error){close();throw error}
}
