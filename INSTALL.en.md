# Windows x64 installation guide

**English** · [简体中文](INSTALL.md)

The package contains only scripts, manifests, incremental source changes and documentation. The first installation downloads a large number of files from several sites, so a non-metered connection is recommended. Changes to upstream services or files may cause the installation to fail.

1. Reserve at least 12 GB of space. Extract the whole ZIP to a writable directory such as `D:\Games`, keeping the `Zeta-Space-Setup` folder. Do not run it directly from inside the archive.
2. Read the [sources and licensing notes](SCOPE.en.md). Make sure you are entitled to use the base project, assets and tools before double-clicking `Install.cmd`; press Y to continue or N to exit. Administrator rights are not required.
3. The script fetches Python, MinGit, Node.js, Microsoft C++ tools and the Windows SDK, Dawn, NVIDIA Streamline and npm dependencies. It pulls the pinned wjm-space commit and the Deep Space scene files, applies the changes and compiles them. Tool package and scene hashes are listed in `downloads.json` and `assets.json`.
4. When you see Installation complete, run `D:\Games\Zeta-Space-Game\Zeta-Space.exe`. If you use another directory, the game folder sits next to the installer folder.

Standard super resolution and frame generation components come from Streamline. The installer does not fetch the DLSS 5 NR runtime library. Only if you are entitled to use it, place a compatible `nvngx_dlssnr.dll` next to the EXE; see the [operating instructions](DLSS5-GUIDE.en.md). The original soundtrack and radio are not included.

## Interruption and retry

If the network drops, you can start the installer again. Keep `Zeta-Setup-Data` next to it to reuse verified downloads. A retry creates a new build directory and uses additional space. If the game directory already exists, choose a different parent folder so that an existing game is not overwritten. If verification fails, check the sources; do not skip verification.
