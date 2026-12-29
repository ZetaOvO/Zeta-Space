# Adaptation notes

**English** · [简体中文](ADAPTATION.md)

## Why one successful call can mislead

The early plug-in could create objects during warm-up, but in flight real-time single layer looked almost the same as Off. With fixed input, speed, depth and camera data, replaying 32 frames changed only 1 frame on the old path. After the queue and present notifications were completed, 31 frames changed, with the first frame used for warm-up. This experiment shows that initialization logs are not enough to prove that the player sees the processed result.

## Choosing direct video-memory access

1. The game first finishes super resolution and tone mapping. Convert the world image to FP16 and hand it to the same D3D12 DIRECT queue the game uses, together with the depth and motion vectors of that frame. Normal play does not read the whole frame back to the CPU.
2. Single layer computes once. Dual layer hands the first layer's result to a second processing object, and each layer keeps its own history. The first layer and the final image have to be checked separately; two submissions are not a substitute for checking the result.
3. With the 720p cap, the change is computed on the low-resolution input and added back to the original output. This option does not change the HUD or the screen size. During fast motion the external asynchronous path is easily affected by history misalignment, so the default entry uses the direct connection.
4. When switching resolution or reducing layers, old resources are released and history is reset before the next super-resolution resolve. Releasing after super resolution completes would clear this frame's ready marker. When super resolution is off, NR stands by and resumes when it is turned back on.
5. Finally the UI is composited. F2 reads the actual runtime state; F10 and the settings menu write the same saved entry. The old save path is kept for upgrades.

The native part is in `overlay/platform/neural.hpp`; texture and resolution switching are in `overlay/runtime/nr-gpu.mjs` and `scene-filter.mjs`. `changes.json` records character offsets, deletion lengths and inserted text against the baseline files; positions are computed after normalizing to LF.

## Verification method

Operate the menu through the real input adapter, and after each mode stabilizes compare at least 8 consecutive world frames. With Off, the number of new processing calls should be 0; single layer equals the frame count; dual layer equals twice the frame count. Then capture the same frame's input, processing result and premultiplied RGBA UI, recomposite each with the original display module, and compare pixel by pixel against the game PNG. With Off the difference must be 0. With NR on, check whether the world image changed and whether the final image keeps that change. UI overlays lower the average difference.

In the isolated verification of the renamed build at 1080p, quality preset, without frame generation, one round of menu switching recorded 305 processed frames and 362 processing calls, and 9 PNGs matched the original GPU composition. After a restart: 254 frames and 508 processing calls. Mean absolute differences of the original 8-bit RGB channels are listed in measurements.json; the values only measure the strength of change and cannot be used as a quality score. Integer CPU composition sometimes differs by one color step, so the independent GPU composition is used as the final criterion.

## Frame rate and video memory

Measured in the foreground on the same hardware before the rename, at 1080p output, DLSS Performance, 720p single layer and 3× frame generation: in the 120 m forest area about 27.46 base frames and 82.38 displayed frames, in the wetland 23.15 and 69.46, on the grassy slope 18.40 and 55.20. Whole-card video memory peaked at 7,642 MiB. The base frame rate determines interactive response; the displayed frame rate cannot replace it. Dual layer may make leaves too bright and small text softer. Try single layer first, and lower the processing resolution if video memory is tight.
