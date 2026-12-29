"""Build a local Windows copy. No upload, registry edits or global installs."""
import concurrent.futures as futures
import hashlib, json, os, shutil, subprocess, sys, time, urllib.parse, urllib.request, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from assemble import BASE, materialize, require

SCENE = 'c82f8b1737ed01c160a1f4d3a891af646fc91ed6'
ROOT = HERE.parent / 'Zeta-Setup-Data'
CACHE = ROOT / 'cache'
DEST = HERE.parent / 'Zeta-Space-Game'
LOCK = json.loads((HERE/'downloads.json').read_text('utf8'))
ASSETS = json.loads((HERE/'assets.json').read_text('utf8'))


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def download(path, spec):
    url, digest, *other = spec
    if path.is_file() and sha(path) == digest:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + '.part')
    failures = 0
    while failures < 6:
        address = ([url] + other)[failures % (len(other)+1)]
        offset = tmp.stat().st_size if tmp.exists() else 0
        headers_offset = offset
        try:
            headers = {'Accept':'application/octet-stream','User-Agent':'Zeta-Space-Setup/1.0',
                       'Range':f'bytes={offset}-{offset+8388607}'}
            request = urllib.request.Request(address, headers=headers)
            with urllib.request.urlopen(request, timeout=120) as src:
                if src.status == 206:
                    span, total = src.headers['Content-Range'].split('/')
                    if not span.startswith(f'bytes {offset}-'):
                        raise ValueError('Bad resume offset')
                    total = int(total)
                elif src.status == 200:
                    offset = 0
                    total = int(src.headers.get('Content-Length',0))
                else:
                    raise ValueError('HTTP '+str(src.status))
                with tmp.open('ab' if offset else 'wb') as dst:
                    shutil.copyfileobj(src,dst,256*1024)
            size = tmp.stat().st_size
            if size <= offset:
                raise ValueError('No download progress')
            if size < total:
                if src.status == 200 and size <= headers_offset:
                    raise ValueError('Server does not resume')
                continue
            if sha(tmp) != digest:
                tmp.unlink()
                raise ValueError('SHA256 mismatch')
            tmp.replace(path)
            return
        except Exception as exc:
            if getattr(exc,'code',None)==416 and tmp.exists():
                if sha(tmp)==digest:
                    tmp.replace(path)
                    return
                tmp.unlink()
            failures += 1
            print('Retry',path.name,exc,flush=True)
            if failures == 6:
                raise
            time.sleep(2**failures)


def scene_file(name):
    target = ROOT / 'content' / name
    require(target.resolve().is_relative_to((ROOT/'content').resolve()), 'Invalid resource path')
    address = 'https://raw.githubusercontent.com/Eray114514/Deep-Space/' + SCENE + '/' + urllib.parse.quote(name)
    download(target, [address, ASSETS[name]])


def extract_tools(tools):
    for name in LOCK:
        if not name.endswith(('.vsix','.nupkg')):
            continue
        with zipfile.ZipFile(CACHE/name) as z:
            for item in z.infolist():
                path = urllib.parse.unquote(item.filename).replace('\\','/')
                if item.is_dir():
                    continue
                if path.startswith('Contents/VC/'):
                    rel = path[9:]
                elif path.startswith(('c/Include/', 'c/Lib/', 'c/bin/')):
                    if '/bin/' in path and not path.lower().endswith('/x64/fxc.exe'):
                        continue
                    rel = 'Win/' + path[2:]
                elif path.startswith(('c/ucrt/x64/', 'c/um/x64/')):
                    rel = 'Win/Lib/' + path[2:]
                else:
                    continue
                dest = (tools/rel).resolve()
                require(dest.is_relative_to(tools), 'Invalid tool path')
                dest.parent.mkdir(exist_ok=True, parents=True)
                with z.open(item) as src, dest.open('wb') as dst:
                    shutil.copyfileobj(src,dst)


def run(*cmd):
    subprocess.run([str(x) for x in cmd], check=True)


def compile_game(tools, build):
    vc = tools/'VC/Tools/MSVC/14.44.35207'
    win = tools/'Win'
    inc = win/'Include/10.0.26100.0'
    dawn = next((build/'DawnSDK').glob('Dawn-*'))
    sdk = build/'sdk'
    os.environ['PATH'] = str(vc/'bin/Hostx64/x64') + os.pathsep + os.environ['PATH']
    os.environ['INCLUDE'] = os.pathsep.join(map(str,[vc/'include', inc/'ucrt',inc/'shared',inc/'um',inc/'winrt',inc/'cppwinrt',dawn/'include',sdk/'include',sdk/'external/ngx-sdk/include',Path.cwd()/'native',Path.cwd()/'platform',Path.cwd()/'runtime/node_modules/node-api-headers/include',Path.cwd()/'runtime/node_modules/node-addon-api']))
    os.environ['LIB'] = os.pathsep.join(map(str,[vc/'lib/x64',win/'Lib/ucrt/x64',win/'Lib/um/x64',dawn/'lib',sdk/'lib/x64']))
    Path('data/dx12').mkdir(exist_ok=True,parents=True)
    for entry in ['screenVS','scenePS','combinePS']:
        run(win/'bin/10.0.26100.0/x64/fxc.exe','/nologo','/O3','/T',entry[-2:].lower()+'_5_1','/E',entry,'/Fo','data/dx12/'+entry+'.cso','platform/display.hlsl')
    run(vc/'bin/Hostx64/x64/lib.exe','/nologo','/def:runtime/node_modules/node-api-headers/def/node_api.def','/machine:x64','/out:.build/node.lib')
    flags = '/nologo /LD /W3 /utf-8 /EHsc /std:c++20 /Zc:__cplusplus /fp:precise /O2 /MD /DNOMINMAX /DUNICODE /D_UNICODE /DWIN32_LEAN_AND_MEAN /D_WIN32_WINNT=0x0A00 /bigobj'.split()
    libs = 'webgpu_dawn.lib ole32.lib shell32.lib user32.lib gdi32.lib d2d1.lib dwrite.lib windowscodecs.lib dxguid.lib d3dcompiler.lib winmm.lib d3d11.lib onecore_apiset.lib advapi32.lib delayimp.lib'.split()
    for module in ['wjm','wjm-nr']:
        run(vc/'bin/Hostx64/x64/cl.exe', *flags, '/Fo.build\\', *(['/DWJM_NR'] if module=='wjm-nr' else []), 'platform/stl-compat.cpp','platform/host-imports.cpp','platform/direct.cpp','/Fe:runtime/'+module+'.node','/link','/OPT:REF','/OPT:ICF','/DYNAMICBASE','/NXCOMPAT','/DELAYLOAD:NODE.EXE','/IMPLIB:.build/'+module+'.lib','.build/node.lib','sl.interposer.lib',*libs)


def build_local(work):
    tools = work/'tools'
    for name in ['git','node']:
        with zipfile.ZipFile(CACHE/(name+'.zip')) as z:
            z.extractall(tools/name)
    node = tools/'node/node-v24.16.0-win-x64'
    os.environ['PATH'] = os.pathsep.join([str(tools/'git/cmd'), str(node), os.environ['PATH']])
    os.environ.pop('PSModulePath',None)
    os.environ['GIT_TERMINAL_PROMPT'] = '0'
    source = work/'base'
    run('git','init','-q',source)
    run('git','-C',source,'fetch','--no-tags','--depth=1','https://github.com/wjmdd/wjm-space.git',BASE)
    game = work/'game'
    materialize(source,game)
    os.chdir(game)
    build = game/'.build'
    (build/'DawnSDK').mkdir(parents=True)
    run('tar.exe','-xzf',CACHE/'dawn.tar.gz','-C',build/'DawnSDK')
    with zipfile.ZipFile(CACHE/'streamline.zip') as z:
        z.extractall(build/'sdk')
    print('[3/5] Preparing local build tools and runtime',flush=True)
    extract_tools(tools)
    sdk = build/'sdk'
    for name in ['sl.interposer','sl.common','sl.dlss','sl.dlss_g','sl.reflex','sl.pcl','nvngx_dlss','nvngx_dlssg']:
        dll = sdk/'bin/x64'/(name+'.dll')
        run('powershell.exe','-NoProfile','-NonInteractive','-Command',
            "$ErrorActionPreference='Stop'; $sig=Get-AuthenticodeSignature -LiteralPath './.build/sdk/bin/x64/"+name+".dll'; if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'NVIDIA Corporation'){throw 'Invalid NVIDIA signature'}")
        shutil.copyfile(dll,dll.name)
    for src,dst in [('license.txt','Streamline.txt'), ('3rd-party-licenses.md','Streamline-3rd-party.md'), ('bin/x64/nvngx_dlss.license.txt','nvngx_dlss.license.txt'), ('bin/x64/reflex.license.txt','reflex.license.txt')]:
        shutil.copyfile(sdk/src,Path('licenses')/dst)
    Path('artifacts').mkdir(exist_ok=True)
    npm = node/'node_modules/npm/bin/npm-cli.js'
    for args in [['ci','--prefix','runtime'],['install','--prefix','.build/scene','--no-save','three@0.188.0','meshoptimizer@1.0.1']]:
        run(node/'node.exe',npm,*args,'--ignore-scripts','--no-audit','--no-fund','--registry=https://registry.npmjs.org')
    shutil.copyfile(node/'node.exe','runtime/node.exe')
    shutil.copyfile('runtime/node_modules/webgpu/dist/win32-x64/dxcompiler.dll','runtime/dxcompiler.dll')
    for module in ['three','meshoptimizer']:
        shutil.copytree(build/'scene/node_modules'/module,Path('engine/node_modules')/module)
    run(sys.executable,'tools/gen-bindings.py')
    print('[4/5] Compiling Direct3D 12 and Zeta Space',flush=True)
    compile_game(tools,build)
    run(node/'node.exe','runtime/pack.mjs')
    for test in ['navigation','tianheng-asset']:
        run(node/'node.exe','tests/'+test+'.mjs')
    for name, digest in ASSETS.items():
        target = Path('engine')/name
        target.parent.mkdir(exist_ok=True,parents=True)
        shutil.copyfile(ROOT/'content'/name,target)
        require(sha(target)==digest, 'Invalid asset '+name)
    print('[5/5] Packaging and validating game files',flush=True)
    pack = Path('tools/package.mjs')
    text = pack.read_text('utf8')
    marker = "const roots=[...extras,"
    require(text.count(marker)==1, 'Unexpected package script')
    pack.write_text(text.replace(marker, marker+"'runtime/wjm-nr.node','DLSS5使用说明.md','SCOPE.md','ADAPTATION.md','measurements.json',"), 'utf8')
    shutil.copyfile(HERE/'measurements.json','measurements.json')
    run(node/'node.exe',pack)
    output = game/'dist/Zeta-Space'
    require(not (output/'nvngx_dlssnr.dll').exists(), 'Unexpected NR library')
    output.rename(DEST)
    print('Ready:',DEST/'Zeta-Space.exe',flush=True)


def main():
    require(not DEST.exists(), 'Zeta-Space-Game already exists. Use a different parent folder.')
    require(len(str(ROOT)) < 105, 'Use a shorter folder path.')
    ROOT.mkdir(exist_ok=True)
    work = ROOT/('run-'+str(time.time_ns()))
    work.mkdir()
    print('[1/5] Downloading and verifying vendor packages',flush=True)
    with futures.ThreadPoolExecutor(6) as pool:
        pending = [pool.submit(download,CACHE/key,value) for key,value in LOCK.items()]
        content = [pool.submit(scene_file,n) for n in ASSETS]
        for job in futures.as_completed(pending):
            job.result()
        print('[2/5] Checking scene files and applying source changes',flush=True)
        for i, job in enumerate(futures.as_completed(content),1):
            job.result()
            if i%50==0: print(i,'/',len(content),flush=True)
    build_local(work)


if __name__=='__main__':
    main()
