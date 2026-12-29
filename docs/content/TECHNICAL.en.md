# Technical overview

**English** · [简体中文](TECHNICAL.md)

[Back to home](README.en.md) · [Adaptation notes](ADAPTATION.en.md) · [Measured data](measurements.json)

Zeta Space hooks neural rendering (NR) in after the game finishes super resolution and tone mapping. That way the ship, vegetation and water surface are processed together, while instruments, menus and text are still drawn by the game at screen resolution.

## How a frame reaches the screen

```mermaid
flowchart TD
    A[Scene render] --> B[DLSS super resolution and tone mapping]
    B --> C{Neural rendering mode}
    C -->|Off| H[Composite game UI]
    C -->|Single or dual layer| D[Convert to FP16 textures]
    D --> E[First layer]
    A -->|Depth and motion vectors| E
    E -->|Single layer| G[Restore to output size]
    E -->|Dual layer| F[Second layer]
    A -->|Depth and motion vectors| F
    F --> G
    G --> H
    H --> I[Present]
```

The number of layers here means how many times each rendered game frame passes through neural rendering. Dual layer hands the output of the first layer to the second layer, and the two processing instances keep their own frame history. Frame generation is controlled separately; enabling dual layer does not double the displayed frame rate.

## Why the in-game direct connection

Early experiments handed frames to an external process for asynchronous processing. When the ship turned quickly, the camera might already have rotated further by the time the result came back. Even with motion-vector correction, areas that had just appeared from behind a tree had no old pixels to reuse.

The current path submits work on the game's own D3D12 DIRECT queue. Scene color, depth and motion vectors come from the same frame, the result stays in video memory and goes straight into UI composition. Normal play avoids the cost of reading back and re-uploading whole frames. The trade-off is that presentation has to wait for this frame's processing to finish, and the second layer also has to wait for the first layer.

## How the 720p cap keeps original detail

Taking 1920 × 1080 output as an example, with the cap enabled neural rendering processes a 1280 × 720 image, so each layer handles about 44% of the original pixels. The game still keeps a 1080p scene texture.

1. Downscale the scene to 720p and keep the input before processing.
2. Run one or two layers at that size.
3. Sample the textures from before and after processing at the output size, compute the color change of each pixel, and add it back to the original scene.

```text
Final scene = original scene + upscaled processed result − upscaled processing input
```

Where the color does not change, the last two terms cancel each other out and the original detail is kept. The shader finally clamps colors to the valid range. When the output height is already 720p or less, the original size is used directly. A drop in pixel count cannot be converted directly into video memory or frame rate gains.

## How history frames are handled when switching modes

- **Switching layers** marks the history for reset. When reducing layers or changing the processing size, old resources are released before the next super-resolution resolve, so the ready marker that was just generated is not cleared.
- **Turning off DLSS Super Resolution** pauses neural rendering in the current implementation. Processing resumes after super resolution is turned back on.
- **Requesting dual layer but completing only one** makes the runtime update the mode according to the actual number of completions and log a warning. Press F2 to check the current state.

## How to confirm that real-time single layer takes effect

The original failure happened during flight. Initialization succeeded and static tests showed changes, but replaying 32 frames of fixed input changed only 1 frame. After the queue and present notifications were completed, the same test changed 31 frames, with the first frame used for warm-up.

Verification now has three steps. First, count the calls actually completed during stable running. Then check the scene input and output of the same frame. Finally, recomposite with the original UI and compare pixel by pixel against the game screenshot. This distinguishes three cases: processing did not run, processing ran but the pixels did not change, and the result was overwritten before display.

| Check | Off | Single layer | Dual layer |
| --- | --- | --- | --- |
| Expected processing count per 8 stable rendered frames | 0 | 8 | 16 |
| Scene textures that must be kept | Original frame | Input, output | Input, first layer, second layer |
| Screenshots where GPU recomposition matched exactly in local samples | 2 / 2 | 5 / 5 | 2 / 2 |

These results come from the local test machine with a matching runtime library (RTX 5060 Laptop 8 GB). Matching pixels show that the processing result reached the final image; they do not mean the image quality is necessarily better. The public installer does not include the NR runtime library; for installation verification progress see the [home page](README.en.md#install-and-play).

## Code entry points

| What you want to trace | Start here |
| --- | --- |
| How each frame is submitted, switched and counted | [SceneGPU.processFrame and prepare](overlay/runtime/nr-gpu.mjs) |
| How depth, motion vectors and history resets are passed | [D3D12 native implementation](overlay/platform/neural.hpp) |
| How low-resolution changes are added back to the original image | [The restore shader in SceneFilter](overlay/runtime/scene-filter.mjs) |
| How the external asynchronous experiment passes the image back | [scene-nr.mjs](overlay/runtime/scene-nr.mjs) |
| How per-frame results are recorded | [Sampling logic](overlay/tests/nr-audit.mjs) · [Acceptance scenario](overlay/tests/nr-accept.mjs) |

The project is based on [Deep Space / Eray114514 and contributors](https://github.com/Eray114514/Deep-Space) and [wjm-space / wjmdd](https://github.com/wjmdd/wjm-space). This document describes the experimental implementation of Zeta Space; for interface and runtime library limits see the [release scope](SCOPE.en.md).
