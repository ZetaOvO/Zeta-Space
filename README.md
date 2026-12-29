![Zeta Space](gallery/title.webp)


# Zeta Space

**简体中文** · [English](README.en.md)

驾驶飞船掠过森林，降落在湿地，步行探索星球。Zeta Space 为 Deep Space 加入了可在游戏中切换的 DLSS 5 单层和双层画质选项。

**[下载 Windows 安装器 · 64 KiB](https://github.com/ZetaOvO/Zeta-Space/releases/download/v1.0.0/Zeta-Space-Setup.zip)**　·　[安装指南](INSTALL.md)　·　[画质设置](DLSS5使用说明.md)　·　[技术路线](TECHNICAL.md)　·　[适配手记](ADAPTATION.md)　·　[在线文档](https://zetaovo.github.io/Zeta-Space/)

> Windows 64 位 · 首次安装会联网下载游戏资源和编译工具，请预留至少 12 GB。启用神经渲染需要自行提供有权使用的 `nvngx_dlssnr.dll`，安装器不会下载这个文件。

## 实机对比

| 关闭 | 单层 | 双层 |
| :---: | :---: | :---: |
| ![船舱 · 关闭](gallery/cabin-O.webp) | ![船舱 · 单层](gallery/cabin-S.webp) | ![船舱 · 双层](gallery/cabin-D.webp) |
| ![林冠 · 关闭](gallery/canopy-play-O.webp) | ![林冠 · 单层](gallery/canopy-play-S.webp) | ![林冠 · 双层](gallery/canopy-play-D.webp) |
| ![湿地 · 关闭](gallery/fen-O.webp) | ![湿地 · 单层](gallery/fen-S.webp) | ![湿地 · 双层](gallery/fen-D.webp) |

原作 [Deep Space / Eray114514 及贡献者](https://github.com/Eray114514/Deep-Space)，Windows 移植 [wjm-space / wjmdd](https://github.com/wjmdd/wjm-space)。

## 安装与游玩

1. 完整解压到可写的短路径，预留至少 12 GB。首次安装需要大量网络流量。
2. 阅读 [安装说明](INSTALL.md)，双击 `Install.cmd` 并按 Y。安装器从上游获取基础工程、场景和工具，在本机应用改动并编译。
3. 完成后打开安装目录旁的 `Zeta-Space-Game`，运行 `Zeta-Space.exe`。

![系统设置](gallery/settings.webp)

在主菜单打开「系统设置」，飞行中按 **Esc** 也能调整。启用 DLSS 超分后，按 **F10** 循环切换关闭、单层、双层，按 **F2** 确认当前生效的档位和处理尺寸。显存吃紧时先试单层和 720p 上限，界面仍保持原来的输出分辨率。

**测试进度**　使用缓存的本地编译和打包检查已通过。全新联网安装尚未完整验证。未装 NR 运行库时，游戏已进入森林场景，但后台试飞的超分处理计数未按预期增长，自动验收未通过。

## 适配记录

最初的版本能在启动时成功调用神经渲染，飞起来却几乎看不到变化。用同一段输入重放 32 帧，旧版只改变了 1 帧。补齐队列和呈现通知后，除预热帧外的 31 帧都有变化。

[阅读排查过程与性能实测](ADAPTATION.md) · [查看逐帧验证数据](measurements.json) · [来源与许可](SCOPE.md)

ZetaOvO 独立维护。DLSS 5 适配仍处于实验阶段，未获上游或 NVIDIA 背书。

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
