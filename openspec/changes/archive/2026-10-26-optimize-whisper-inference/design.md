# Design

## Context

See proposal.md — Why. Current state of `lib/whisper.js`, observed:

- `transcribeVideo` does: `ensureModel` → download + ffmpeg to wav → `createWhisperContext({ model, use_gpu: true, no_prints: true })` → sequential 10-minute chunks through `transcribeAsync`. One job at a time (`busy`).
- `whisper-cpp-node` 0.2.12 exposes per-platform native packages. **Windows x64 = Vulkan** (GPU for any vendor) **+ OpenVINO** (Intel only) + AVX2; **macOS arm64 = Metal** (+ optional Core ML). There is no CUDA build. Context options available: `use_gpu`, `flash_attn`, `gpu_device`, `use_coreml`, `use_openvino`; helper `getGpuDevices()` → `[{ index, name, description, type: 'gpu'|'igpu', memory_free, memory_total }]`, never throws.
- Test machine (Windows): RTX 3060 Ti, 8 GB, driver 610.88, 20 logical CPUs. Breeze q8 is 1.66 GB, so it fits with room for the compute buffers.
- Not known: the binding's default for `flash_attn`, and whether Windows already picks the NVIDIA device. Both are measured first (task 1), not assumed.
- macOS cannot be measured on the development machine. Any macOS-specific behaviour is limited to what is safe by construction and verified by unit tests of the option function plus an owner checklist.

## Goals / Non-Goals

**Goals:**
- Best-effort fastest Breeze/turbo inference on Windows+NVIDIA (Vulkan) and macOS+Apple Silicon (Metal) with the same code path and no per-OS branches outside one small function.
- Never fail only because the GPU is unusable.
- Every default is backed by a measurement and a text-agreement check.

**Non-Goals:**
- CUDA/TensorRT, a different inference engine, or a different model or quantisation.
- VAD, streaming transcription, model keep-alive, concurrent jobs (see proposal for why).
- Changing the transcript format, chunk length (600 s) or the name-hint prompt.

## Decisions

1. **Measure first, via a benchmark script.** `scripts/bench-whisper.js <wav|--video id> [--seconds N] [--variants a,b,c]` builds the context for each named variant (`baseline` = today's options, `flash`, `device-N`, `cpu`), transcribes the same audio once per variant (after one warm-up chunk so shader compilation is not counted), and prints JSON: `loadMs`, `transcribeMs`, `rtf = transcribeMs / audioMs`, GPU memory peak from `nvidia-smi --query-gpu=memory.used` sampling when it exists (skipped silently otherwise, so the script runs on macOS), and `agreement` = 1 − normalised edit distance of the text against the first variant (cues joined, whitespace removed). Alternative: ad-hoc timing in the console — rejected, not repeatable, can't be run by the owner on the Mac.
2. **One pure function decides the options.** `contextOptions({ model, platform, arch, devices, env })` returns `{ model, use_gpu: true, flash_attn, gpu_device?, no_prints: true }`:
   - `flash_attn`: a module constant that is set from the benchmark result (expected `true`); if the benchmark shows no gain or less than 99% agreement it stays `false` and the spec's "stays off" scenario applies. `WHISPER_FLASH_ATTN=0|1` overrides for troubleshooting.
   - `gpu_device`: only when `platform === 'win32'` and more than one device is reported (or `WHISPER_GPU_DEVICE` is set): the `type === 'gpu'` device with the largest `memory_total`, else the first. A bad `WHISPER_GPU_DEVICE` logs a warning and falls back to the automatic choice. On macOS nothing is set.
   - Never sets `use_openvino` (Intel-only, needs OpenVINO model files that Breeze does not have) or `use_coreml` (needs a `*-encoder.mlmodelc` next to the model; none exists for the community Breeze file).
   Alternative: separate `if (win32) … else …` blocks inline — rejected, it cannot be tested without both OSes.
3. **GPU → CPU fallback in one place.** `openContext(model, opts)` tries the GPU options; on a thrown error logs `[whisper] GPU 啟動失敗，改用 CPU：<error>`, emits `onProgress({ stage: 'cpu-fallback' })` and retries with `use_gpu: false, flash_attn: false`. A second failure is wrapped in the existing `WhisperError` text. Transcription *during* a chunk that crashes the native layer cannot be caught and is out of scope.
4. **Device line.** After the context opens, log `[whisper] <model> on <device description | CPU>`. On macOS the device name comes from `getGpuDevices()[0]` when present, else `Metal`.
5. **Overlap model load and audio download.** Start `openContext` (it is synchronous native work, so run it from `setImmediate` after `ensureModel` resolves, inside a promise) at the same time as `downloadWav`; `await Promise.all`. Because `createWhisperContext` is synchronous it blocks the event loop for its duration (seconds); the download is a child process (yt-dlp, ffmpeg) so it keeps running. On any failure or abort the cleanup in `finally` frees the context and removes the temp dir (already the shape of the current code). Alternative: a model keep-alive between jobs — rejected, it holds ~2 GB of VRAM on an 8 GB card while the user plays or renders.
6. **Acceptance gate.** The defaults in (2) change only if the benchmark on the same ≥10-minute Chinese clip shows `transcribeMs` lower than baseline and `agreement ≥ 0.99`. The numbers (clip, GPU, times, agreement) go in README and in the change's final report, with the macOS rows marked "not measured here" until the owner runs the same script.

## Risks / Trade-offs

- [Flash attention changes a few tokens] → agreement gate at 99%, off-switch env var, default stays off if it fails.
- [Vulkan device indices differ from `nvidia-smi` indices] → we use the binding's own `index` from `getGpuDevices()` and print the chosen device's name, never `nvidia-smi` numbering.
- [Picking the largest-memory GPU is wrong for some multi-GPU rigs] → `WHISPER_GPU_DEVICE` override, and the device is logged.
- [CPU fallback is very slow (hours for a long debate)] → it is announced in the progress stream and console so the user can cancel; failing outright was the alternative and gave the user nothing.
- [Loading the model on the event loop thread blocks the server for a few seconds] → already true today (it happens after the download); moving it earlier does not make it longer. Progress/poll requests are delayed only by that window.
- [macOS unmeasured] → options on macOS are the same as today plus `flash_attn` only if the owner's run of the benchmark also passes the gate; until then a platform-specific constant keeps it off on `darwin`.
- [One GPU, one clip] → stated in the report; the benchmark script is the tool for other machines.

## Migration Plan

No data or API change. New optional env vars: `WHISPER_GPU_DEVICE`, `WHISPER_FLASH_ATTN`. Rollback is reverting the commit; saved runs are unaffected.

## Open Questions

- Whether a q5 quantisation of Breeze would be faster at equal quality on the 3060 Ti: needs a model file that does not exist as a pinned community download; not part of this change.
