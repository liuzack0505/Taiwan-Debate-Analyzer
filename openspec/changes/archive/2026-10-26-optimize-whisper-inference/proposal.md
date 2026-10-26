## Why

Speech-to-text is the only slow, hardware-bound step of the app (Breeze takes about 17 minutes for a 98-minute debate on the Apple Silicon machine where it was measured). It is now also run on Windows with an NVIDIA GPU (RTX 3060 Ti, 8 GB), and the code was written for one machine and never tuned:

- `lib/whisper.js` creates the context with only `use_gpu: true`. `flash_attn` is not set, so whether attention runs the fast path depends on the binding's default, which nobody checked. The Windows package (`@whisper-cpp-node/win32-x64`) documents flash attention and Vulkan as opt-in options.
- On Windows the GPU backend is **Vulkan**, not CUDA. The binding can list devices (`getGpuDevices()`) and choose one (`gpu_device`); the code never does. A laptop or desktop with an integrated GPU next to the NVIDIA card can end up on the wrong device, and nothing tells the user which device ran.
- If the GPU context fails to initialise (old driver, no Vulkan, out of memory) the whole transcription fails instead of running slower on the CPU.
- The model (1.6 GB) is loaded only after the audio has finished downloading and converting, although the two do not depend on each other.
- There are no measurements. Nobody knows the real-time factor on either platform, whether a change helps, or whether it changes the text.

The project is tested on Windows (NVIDIA) and on macOS (Apple Silicon), so every setting must be correct on both, and any speed-up must not change the Traditional-Chinese output quality that the `breeze-default-model` change established.

## What Changes

- **A repeatable benchmark** (`scripts/bench-whisper.js`): transcribes the same clip with named option sets and prints load time, transcription time, real-time factor, GPU memory when `nvidia-smi` exists, and the character agreement with a baseline run. It is how every option below is accepted or rejected, on each platform.
- **One function chooses the context options per platform** (`contextOptions`): GPU on, flash attention on if the benchmark shows it is faster and the text agrees, no OpenVINO (Intel-only) and no Core ML (needs an extra encoder file that does not exist for Breeze). Pure function of platform, available devices and environment, so it is unit-testable without a GPU.
- **Windows picks the right GPU**: the discrete GPU with the most memory unless `WHISPER_GPU_DEVICE` names an index. macOS has a single Metal device and is left alone. The chosen device is written to the server console once per transcription.
- **GPU failure falls back to the CPU** with a console warning and a progress note, instead of failing the request.
- **The model loads while the audio downloads**, so the load time (seconds) is hidden behind the download.
- Out of scope: voice-activity detection / silence skipping (changes timestamps and needs another model file; candidate for a later change), streaming audio into Whisper while it downloads, keeping the model in VRAM between jobs (an idle 1.6 GB is a cost on an 8 GB card), CUDA builds (the binding ships none), a different or re-quantised model, running several jobs at once, changes to Jev concurrency (network-bound, not GPU).

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `audio-transcription`: transcription runs on the best available GPU on each supported platform, falls back to the CPU when the GPU is unusable, and reports which device it used; the speed-ups must not change the transcript beyond a small tolerance.

## Impact

- Code: `lib/whisper.js` (`contextOptions`, device choice, CPU fallback, model load overlapped with download), new `scripts/bench-whisper.js`, tests in `test/whisper.test.js`, README/AGENT.md (new env vars, measured numbers).
- Dependencies: none (uses what `whisper-cpp-node` already exposes: `getGpuDevices`, `gpu_device`, `flash_attn`).
- Behaviour: same transcript format and `via: 'whisper'`; new optional environment variable `WHISPER_GPU_DEVICE`; possibly a faster run. Existing saved runs are untouched.
- Assumptions: "ios" in the request is read as **macOS on Apple Silicon** (the only Apple platform `whisper-cpp-node` ships for and the one the repo already targets); iOS itself is not a target of a Node server. macOS cannot be measured from this Windows machine, so its part is limited to settings that are safe by construction plus a manual checklist for the owner.
- Risk: numbers will come from one GPU (RTX 3060 Ti) and one clip; flash attention can change a few characters. Mitigated by the agreement gate in the design.
