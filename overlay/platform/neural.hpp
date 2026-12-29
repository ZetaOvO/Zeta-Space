#pragma once
#include "interop.hpp"
#include <nvsdk_ngx.h>

namespace direct {
// Experimental local feature 18 path. Streamline owns NGX initialization,
// device, SR and shutdown. Only use the already-loaded driver interface.
// No image mapping, driver modifications or interception of graphics calls.
struct NeuralScene {
    struct Slot {
        NVSDK_NGX_Parameter* params=nullptr;
        NVSDK_NGX_Handle* handle=nullptr;
        uint64_t frames=0;
    } slots[2];
    SharedImage scratch,small;
    uint64_t runs=0,passes=0;
    bool failed=false;
    HMODULE runtime=nullptr;
    decltype(&NVSDK_NGX_D3D12_AllocateParameters) allocate=nullptr;
    decltype(&NVSDK_NGX_D3D12_DestroyParameters) destroy=nullptr;
    decltype(&NVSDK_NGX_D3D12_CreateFeature) create=nullptr;
    decltype(&NVSDK_NGX_D3D12_EvaluateFeature) evaluate=nullptr;
    decltype(&NVSDK_NGX_D3D12_ReleaseFeature) release=nullptr;
    static NVSDK_NGX_Result NVSDK_CONV nativeScale(NVSDK_NGX_Parameter* p){
        if(!p)return NVSDK_NGX_Result_FAIL_InvalidParameter;
        p->Set("DLSSNR.ScalingRatio",1.f);return NVSDK_NGX_Result_Success;
    }
    bool error(const char* where, unsigned result=0){
        trace("[SceneGPU] disabled at %s, result=0x%08X",where,result);
        failed=true;return false;
    }
    bool init(){
        if(allocate)return !failed;
        HMODULE core=GetModuleHandleW(L"_nvngx.dll");
        if(!core)return error("NGX core unavailable");
        std::wstring path=std::filesystem::absolute(L"nvngx_dlssnr.dll").wstring();
        runtime=LoadLibraryExW(path.c_str(),nullptr,LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR|LOAD_LIBRARY_SEARCH_DEFAULT_DIRS);
        if(!runtime)return error("signed runtime",GetLastError());
        allocate=reinterpret_cast<decltype(allocate)>(GetProcAddress(core,"NVSDK_NGX_D3D12_AllocateParameters"));
        destroy=reinterpret_cast<decltype(destroy)>(GetProcAddress(core,"NVSDK_NGX_D3D12_DestroyParameters"));
        create=reinterpret_cast<decltype(create)>(GetProcAddress(core,"NVSDK_NGX_D3D12_CreateFeature"));
        evaluate=reinterpret_cast<decltype(evaluate)>(GetProcAddress(core,"NVSDK_NGX_D3D12_EvaluateFeature"));
        release=reinterpret_cast<decltype(release)>(GetProcAddress(core,"NVSDK_NGX_D3D12_ReleaseFeature"));
        if(!allocate||!destroy||!create||!evaluate||!release)return error("NGX exports");
        trace("[SceneGPU] driver NGX ready for same-queue D3D12 NR");return true;
    }
    bool prepare(Slot& s,wjm::Cmd* cmd,unsigned w,unsigned h,unsigned iw,unsigned ih){
        if(s.handle)return true;
        auto r=allocate(&s.params);
        if(NVSDK_NGX_FAILED(r)||!s.params)return error("allocate",unsigned(r));
        auto p=s.params;
        p->Set(NVSDK_NGX_Parameter_Width,w);p->Set(NVSDK_NGX_Parameter_Height,h);
        p->Set(NVSDK_NGX_Parameter_OutWidth,w);p->Set(NVSDK_NGX_Parameter_OutHeight,h);
        p->Set("DLSSNR.Width",w);p->Set("DLSSNR.Height",h);
        p->Set("DLSSNR.ScalingRatio",1.f);
        p->Set("DLSSNRComputeScalingRatioCallback",reinterpret_cast<void*>(&nativeScale));
        p->Set("DLSSNR.Hint.Render.Preset",0u);
        p->Set(NVSDK_NGX_Parameter_CreationNodeMask,1u);p->Set(NVSDK_NGX_Parameter_VisibilityNodeMask,1u);
        p->Set(NVSDK_NGX_Parameter_PerfQualityValue,0);
        int flags=NVSDK_NGX_DLSS_Feature_Flags_DepthInverted;
        if(iw!=w||ih!=h)flags|=NVSDK_NGX_DLSS_Feature_Flags_MVLowRes;
        p->Set(NVSDK_NGX_Parameter_DLSS_Feature_Create_Flags,flags);
        trace("[SceneGPU] create layer %u, %ux%u guides %ux%u",unsigned(&s-slots+1),w,h,iw,ih);
        r=create(cmd,NVSDK_NGX_Feature_Reserved18,p,&s.handle);
        if(NVSDK_NGX_FAILED(r)||!s.handle)return error("create",unsigned(r));
        trace("[SceneGPU] created layer %u",unsigned(&s-slots+1));return true;
    }
    bool run(Slot& s,wjm::Cmd* cmd,wjm::Image& src,wjm::Image& dst,wjm::Image& depth,wjm::Image& mv,bool cut){
        if(!prepare(s,cmd,src.w,src.h,mv.w,mv.h))return false;
        auto p=s.params;
        p->Set("DLSSNR.Color",src.res.Get());p->Set("DLSSNR.Output",dst.res.Get());
        p->Set("DLSSNR.MVec",mv.res.Get());p->Set("DLSSNR.Depth",depth.res.Get());
        const auto rect=[&](const std::string& prefix,const wjm::Image& img){
            p->Set((prefix+"BaseX").c_str(),0u);p->Set((prefix+"BaseY").c_str(),0u);
            p->Set((prefix+"Width").c_str(),img.w);p->Set((prefix+"Height").c_str(),img.h);
        };
        rect("DLSSNR.ColorSubrect",src);rect("DLSSNR.OutputSubrect",dst);
        rect("DLSSNR.MVecSubrect",mv);rect("DLSSNR.DepthSubrect",depth);
        p->Set("DLSSNR.MVecScaleX",float(mv.w));p->Set("DLSSNR.MVecScaleY",float(mv.h));
        p->Set("DLSSNR.DepthInverted",1);p->Set("DLSSNR.Enabled",1);
        p->Set("DLSSNR.Reset",int(cut||s.frames==0));p->Set("DLSSNR.Intensity",1.f);
        p->Set("DLSSNR.Style",0u);p->Set("DLSSNR.LocalToneStrength",1.f);
        p->Set("DLSSNR.LocalStructureStrength",1.f);p->Set("DLSSNR.SkinStructureStrength",-1.f);
        p->Set("DLSSNR.UseAutoMask",0);p->Set("DLSSNR.UICorrection",0);
        src.set(cmd,wjm::SRVREAD);dst.set(cmd,wjm::UAV);
        depth.set(cmd,wjm::SRVREAD);mv.set(cmd,wjm::SRVREAD);
        auto r=evaluate(cmd,s.handle,p,nullptr);
        if(NVSDK_NGX_FAILED(r))return error("evaluate",unsigned(r));
        ++passes;++s.frames;return true;
    }
    void clear(){
        for(auto& s:slots){
            if(s.handle&&release)release(s.handle);
            if(s.params&&destroy)destroy(s.params);
            s=Slot{};
        }
        scratch.reset();small.reset();
    }
    void close(){
        if(runtime||failed)trace("[SceneGPU] finished %llu frames, %llu evaluations, failed=%d",runs,passes,failed);
        clear();if(runtime){FreeLibrary(runtime);runtime=nullptr;}
    }
};
}
