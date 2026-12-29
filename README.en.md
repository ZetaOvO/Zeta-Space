![Zeta Space](gallery/title.webp)

# Zeta Space

**English** · [简体中文](README.md)

Fly a ship over forests, land in wetlands, and explore the planet on foot. Zeta Space adds switchable DLSS 5 single-layer and dual-layer quality options to Deep Space.

**[Download the Windows installer · 64 KiB](https://github.com/ZetaOvO/Zeta-Space/releases/download/v1.0.0/Zeta-Space-Setup.zip)** · [Installation guide](INSTALL.en.md) · [Quality settings](DLSS5-GUIDE.en.md) · [Technical overview](TECHNICAL.en.md) · [Adaptation notes](ADAPTATION.en.md) · [Docs site](https://zetaovo.github.io/Zeta-Space/)

> Windows 64-bit · The first installation downloads game resources and build tools from the internet; reserve at least 12 GB. Neural rendering requires a `nvngx_dlssnr.dll` that you are entitled to use; the installer does not download this file.

## In-game comparison

| Off | Single layer | Dual layer |
| :---: | :---: | :---: |
| ![Cabin · Off](gallery/cabin-O.webp) | ![Cabin · Single layer](gallery/cabin-S.webp) | ![Cabin · Dual layer](gallery/cabin-D.webp) |
| ![Canopy · Off](gallery/canopy-play-O.webp) | ![Canopy · Single layer](gallery/canopy-play-S.webp) | ![Canopy · Dual layer](gallery/canopy-play-D.webp) |
| ![Wetland · Off](gallery/fen-O.webp) | ![Wetland · Single layer](gallery/fen-S.webp) | ![Wetland · Dual layer](gallery/fen-D.webp) |

Original project: [Deep Space / Eray114514 and contributors](https://github.com/Eray114514/Deep-Space). Windows port: [wjm-space / wjmdd](https://github.com/wjmdd/wjm-space).

## Install and play

1. Extract the whole archive to a short, writable path with at least 12 GB free. The first installation needs a lot of network traffic.
2. Read the [installation instructions](INSTALL.en.md), then double-click `Install.cmd` and press Y. The installer fetches the base project, scenes and tools from upstream, applies the changes on your machine and compiles them.
3. When it finishes, open `Zeta-Space-Game` next to the installer folder and run `Zeta-Space.exe`.

![System settings](gallery/settings.webp)

Open 「系统设置」 (System Settings) from the main menu, or press **Esc** during flight. With DLSS Super Resolution enabled, press **F10** to cycle through Off, Single layer and Dual layer, and press **F2** to confirm the active mode and processing size. If video memory is tight, try single layer and the 720p cap first; the interface keeps the original output resolution.

**Testing status** Local build and packaging checks using cached files have passed. A fresh install from the network has not been fully verified yet. Without the NR runtime installed, the game reaches the forest scene, but the super-resolution processing count in the background test flight did not grow as expected, so automated acceptance did not pass.

## Adaptation log

The first version could call neural rendering at startup, yet once flying there was almost no visible change. Replaying 32 frames of the same input, the old version changed only 1 frame. After the queue and present notifications were completed, all 31 frames except the warm-up frame showed changes.

[Read the investigation and performance measurements](ADAPTATION.en.md) · [View the per-frame verification data](measurements.json) · [Sources and licenses](SCOPE.en.md)

Independently maintained by ZetaOvO. The DLSS 5 adaptation is still experimental and is not endorsed by upstream or NVIDIA.

## Advanced options · Manual build

Prepare Git, Python 3.12, Node.js 24.16.0 for Windows x64, PowerShell 7, Visual Studio 2022 C++ desktop tools and the Windows SDK. Run the examples below from the root of this repository. Your local copy of the base repository must contain `d47397f6faeaddf8b5f72ba0d086303c58b0e170`. The scene assets correspond to Deep Space `c82f8b1737ed01c160a1f4d3a891af646fc91ed6`. Check the license of every component yourself.

```powershell
python assemble.py ..\wjm-space ..\Zeta-Build
Set-Location ..\Zeta-Build
pwsh -File tools/build.ps1 -Upstream ..\Deep-Space
.\tools\direct.cmd nr
.\runtime\node.exe runtime/pack.mjs
```

The first step only reads local Git commits, not uncommitted files, and the output directory must not exist. It verifies SHA256 before and after each change, and the generated tree excludes the original CI and external upload scripts. Later upstream build steps need network access for build dependencies. Only if you are entitled to use it, place a matching `nvngx_dlssnr.dll` next to the EXE. When a component is missing, the base game path is kept. You can use `runtime/node.exe tools/package.mjs --local-nr` to create an internal test folder locally; append `--validate` to check the manifest. Do not publish this folder directly.

## Verification

Use unused test tags. Test screenshots and saves are written under `artifacts` in the generated directory, and the tests write to the local game log.

```powershell
.\Zeta-Space.exe --verify --scenario=nr-delivery --menu --tag=menuA --slot=menuA --width=1920 --height=1080 --quality=1 --frames=0 --places=canopy
```

After it exits, keep `--slot=menuA`, switch to `--scenario=nr-menu --restore --tag=menuB`, remove `--menu`, and check whether the dual layer and 720p settings are restored. For per-frame sampling, use `--scenario=nr-accept --nr-audit --move --tag=flyA --slot=flyA --places=canopy`. Locally, only one RTX 5060 Laptop 8 GB machine has been verified; compatibility with other GPUs and drivers is unknown.
