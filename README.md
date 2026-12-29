# Zeta Space

Windows x64 · D3D12 · 实验性 DLSS 5 神经渲染适配

## [下载 Windows 安装器 ZIP](https://github.com/ZetaOvO/Zeta-Space/releases/download/v1.0.0/Zeta-Space-Setup.zip)

1. 完整解压到可写的短路径，预留至少 12 GB。首次安装需要大量网络流量。
2. 阅读 [安装说明](INSTALL.md)，双击 `Install.cmd` 并按 Y。安装器从上游获取基础工程、场景和工具，在本机应用改动并编译。
3. 完成后打开安装目录旁的 `Zeta-Space-Game`，运行 `Zeta-Space.exe`。

**实验版** · 安装器不提供或下载 DLSS 5 专用 `nvngx_dlssnr.dll`。启用神经渲染需要自行提供获准使用的兼容版本。使用缓存的构建与打包检查已通过，全新联网安装尚未完整验证。无 NR 版本已进入森林场景，后台试飞时超分处理计数未按预期增长，自动验收未通过。

## 画质选项与适配经验

Zeta Space 将场景神经渲染放在游戏调色之后、界面合成之前。可以在主菜单或暂停时切换关闭、单层和双层，独立选择跟随输出或 720p 上限。F2 查看实际处理尺寸，F10 切换并保存层数。

基于 [Deep Space / Eray114514 及贡献者](https://github.com/Eray114514/Deep-Space) 和 [wjm-space / wjmdd](https://github.com/wjmdd/wjm-space) 的 Windows、D3D12、DLSS 超分及帧生成移植。ZetaOvO 独立维护。上游和 NVIDIA 均未为本项目背书。

- [适配经验、性能取舍与同帧验证](ADAPTATION.md)
- [操作说明](DLSS5使用说明.md)
- [来源、许可和发布边界](SCOPE.md)
- [实测数值](measurements.json)

## 高级选项 · 手动构建

准备 Git、Python 3.12、Windows x64 Node.js 24.16.0、PowerShell 7、Visual Studio 2022 C++ 桌面工具与 Windows SDK。以下示例从本仓库根目录执行。基础仓库必须在本地包含 `d47397f6faeaddf8b5f72ba0d086303c58b0e170`。场景资源对应 Deep Space `c82f8b1737ed01c160a1f4d3a891af646fc91ed6`。请自行核对各组件的使用许可。

```powershell
python assemble.py ..\wjm-space ..\Zeta-Build
Set-Location ..\Zeta-Build
pwsh -File tools/build.ps1 -Upstream ..\Deep-Space
.\tools\direct.cmd nr
.\runtime\node.exe runtime/pack.mjs
```

第一步只读本地 Git 提交，不读取未提交文件，生成目录必须不存在。它核验变更前后的 SHA256，生成时排除原 CI 和外部上传脚本。后续上游构建需联网取得编译依赖。仅在你有权使用时，把匹配的 `nvngx_dlssnr.dll` 放到 EXE 同级目录。组件缺失时保留基础游戏路径。可用 `runtime/node.exe tools/package.mjs --local-nr` 在本地生成内部测试目录，追加 `--validate` 核对清单。勿将这个目录直接发布。

## 验证

使用空闲测试标签。测试截图和存档在生成目录的 `artifacts` 下，测试会写入本机游戏日志。

```powershell
.\Zeta-Space.exe --verify --scenario=nr-delivery --menu --tag=menuA --slot=menuA --width=1920 --height=1080 --quality=1 --frames=0 --places=canopy
```

等待退出后，沿用 `--slot=menuA`，换成 `--scenario=nr-menu --restore --tag=menuB`，去掉 `--menu`，检查双层和 720p 是否恢复。逐帧采样可用 `--scenario=nr-accept --nr-audit --move --tag=flyA --slot=flyA --places=canopy`。本地只验证过一台 RTX 5060 Laptop 8 GB，其他 GPU 与驱动的兼容性未知。
