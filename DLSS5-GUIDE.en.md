# Zeta Space · Operating guide

**English** · [简体中文](DLSS5使用说明.md)

Open `Zeta-Space.exe`. Choose 「系统设置」 (System Settings) from the main menu; during flight you can press Esc to enter it. Use the up and down keys to select, and the left and right keys or the mouse wheel to adjust.

- 「DLSS 5 神经渲染」 (DLSS 5 Neural Rendering) offers Off, Single layer and Dual layer. The default is Single layer. F10 cycles through the modes, and the choice is remembered across restarts.
- 「DLSS 5 处理分辨率」 (DLSS 5 Processing Resolution) follows the output by default. The 720p cap only lowers the processing size of neural rendering; the screen output size stays the same.
- Press F2 to view the active mode. Choosing native resolution pauses neural rendering. It resumes once DLSS Super Resolution is enabled again.
- When video memory is limited, start with Single layer. On 8 GB devices you can try the 720p cap, DLSS Performance and 3× frame generation. The frame generation multiplier depends on what the game actually supports.
- `Zeta-Space.exe --no-dlss5` force-disables all NR paths. Saves and logs stay in `%LOCALAPPDATA%\wjm-space`. Only enable the experimental features if you are entitled to use the relevant runtime library.
