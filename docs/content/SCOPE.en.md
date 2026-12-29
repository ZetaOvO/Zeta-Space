# Sources and release scope

**English** · [简体中文](SCOPE.md)

The release unit of this repository consists of the local installation scripts, download manifests, incremental source changes, adaptation documentation, test numbers and in-game screenshots that show quality differences. Publicly readable projects do not automatically allow all of their content to be redistributed. The scope here is divided item by item based on local materials, and no third-party component is relicensed.

| Content | Handling |
| --- | --- |
| [Deep Space / Eray114514 and contributors](https://github.com/Eray114514/Deep-Space) | Keep the [original software license and additional attribution requirements](notices/Deep-Space.txt). The game's main menu and documents keep the original attribution. Third-party resources are handled under their own licenses. |
| [wjm-space / wjmdd](https://github.com/wjmdd/wjm-space) | The local baseline shows no separate license covering all newly added code and the Tianheng-class models. The installer fetches pinned commits from upstream on the user's computer; the incremental package does not contain the full source, models or commit history. |
| NVIDIA, Dawn, Node, DXC, ReShade, RenoDX and others | The repository includes no third-party binaries, SDK headers or plug-ins. The SDK's conditional distribution terms are not sufficient to show that the separately obtained NR runtime library belongs to content that may be redistributed. |
| Video processing experiment | Keep the [MIT notice of the reference project](notices/video2dlssnr.txt). Its executables are not included. |
| Scenes, art, audio and screenshots | Only compressed gameplay and menu screenshots are shown. No music, sound effects, fonts, textures, Quixel scan data, ship assets, third-party art prototypes or local resource directories are uploaded. |

The local reference version of the NR runtime library is 310.8.0.0, SHA256 `e16bcf15e16e13f527491cdf7845b2fe6521a738d8f7c9c721866a8496e1fc8e`. Verification only identifies the file version. The interface used is marked Reserved18 in the local SDK; compatibility is not guaranteed. The DLSS name is used to describe the technology and is not certified by NVIDIA. Zeta Space and upstream are maintained independently.

Full game packages, build outputs, internal logs, old CI and temporary file upload tools are not part of this repository's release. Before publishing a complete game, the basis for redistribution must be completed and distribution terms and trademark usage conditions checked. Art and UI rights in the screenshots belong to their respective rights holders; showing the screenshots does not grant a license to reuse the assets. The additions in this repository are not granted a unified open-source license.
