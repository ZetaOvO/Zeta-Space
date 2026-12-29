# Windows x64 安装说明

**简体中文** · [English](INSTALL.en.md)

安装包只含脚本、清单、增量源码和文档。首次安装会从多个站点下载大量文件，建议使用非计量网络。上游服务或文件变动可能导致安装失败。

1. 预留至少 12 GB 空间。把整个 ZIP 解压到可写目录，例如 `D:\Games`，保留 `Zeta-Space-Setup` 文件夹。请勿直接在压缩包中运行。
2. 查看 [来源和许可说明](SCOPE.md)。请确认有权使用基础项目、素材和各项工具后再双击 `Install.cmd`，按 Y 继续或 N 退出。无需管理员权限。
3. 脚本获取 Python、MinGit、Node.js、Microsoft C++ 工具和 Windows SDK、Dawn、NVIDIA Streamline 及 npm 依赖。它会拉取 wjm-space 固定提交和 Deep Space 场景文件，应用改动并编译。工具包及场景哈希见 `downloads.json` 和 `assets.json`。
4. 出现 Installation complete 后，运行 `D:\Games\Zeta-Space-Game\Zeta-Space.exe`。如果使用其他目录，游戏文件夹与安装器文件夹同级。

普通超分及帧生成组件来自 Streamline。安装器不会获取 DLSS 5 NR 运行库。仅在有权使用时将兼容的 `nvngx_dlssnr.dll` 放在 EXE 旁，参见 [操作说明](DLSS5使用说明.md)。不提供原版配乐和电台。

## 中断与重试

网络中断后可以重开安装器。保留同级 `Zeta-Setup-Data` 可复用已校验的下载，重试会新建构建目录并占用额外空间。若游戏目录已存在，换一个父目录以免覆盖已有游戏。校验失败时请核对来源，勿跳过校验。
