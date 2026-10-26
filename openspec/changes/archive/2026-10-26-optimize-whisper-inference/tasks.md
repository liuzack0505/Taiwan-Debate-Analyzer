# Tasks

## 1. Benchmark and baseline

- [x] 1.1 Add `scripts/bench-whisper.js` (variants, warm-up chunk, `loadMs`/`transcribeMs`/`rtf`, optional `nvidia-smi` memory sampling, `agreement` against the first variant; runs on macOS without `nvidia-smi`). Verify: a unit test of the agreement function (identical text = 1, one changed character in 100 ≈ 0.99, whitespace ignored) passes, and `node scripts/bench-whisper.js --help` runs.
- [x] 1.2 Record a ≥10-minute Chinese clip and run the baseline variant on this Windows machine (RTX 3060 Ti). Verify: the baseline `rtf`, `loadMs`, the GPU `getGpuDevices()` list and whether the binding defaults to the NVIDIA device are written down for the later report.

## 2. Context options per platform

- [x] 2.1 Add the pure `contextOptions({ model, platform, arch, devices, env })` in `lib/whisper.js` (GPU on; discrete-GPU-with-most-memory choice on Windows when several devices; `WHISPER_GPU_DEVICE` with bad-value warning; `WHISPER_FLASH_ATTN` override; never OpenVINO or Core ML; nothing device-related on macOS). Verify: unit tests with fake device lists cover iGPU+NVIDIA, single GPU, valid and invalid `WHISPER_GPU_DEVICE`, darwin, and the env override.
- [x] 2.2 Run the benchmark variants `baseline` vs `flash` (and `device-N` if more than one device is listed) on the clip from 1.2. Verify: the output table is saved; set the per-platform `flash_attn` constant to `true` only where `transcribeMs` is lower and `agreement ≥ 0.99`, otherwise leave it `false` (macOS stays `false` until the owner's run); the decision and numbers are recorded in the final report.

## 3. GPU fallback, device report, overlap

- [x] 3.1 Add `openContext` with the GPU → CPU retry, the `cpu-fallback` progress event and the one-line `[whisper] <model> on <device>` log, and use it in `transcribeVideo`. Verify: tests with a fake binding cover a successful GPU open (device line logged), a GPU throw then CPU success (warning + progress event + transcript returned), and both failing (`WhisperError` with the error text).
- [x] 3.2 Load the model context in parallel with `downloadWav` and release it on abort or failure. Verify: a test with a fake binding and a fake slow download shows `createWhisperContext` is called before the download resolves, and that a download failure and an abort both call `ctx.free()` and remove the temp directory; the existing `transcribeVideo` tests still pass.

## 4. Document and check on both platforms

- [x] 4.1 Update `README.md` (what runs where: Vulkan on Windows incl. NVIDIA, Metal on macOS; `WHISPER_GPU_DEVICE`, `WHISPER_FLASH_ATTN`; CPU fallback; the measured Windows numbers; a short "run `node scripts/bench-whisper.js` on your Mac and compare" checklist) and `AGENT.md` (file map entry for `contextOptions`/`openContext` and the benchmark). Verify: every env var, file name and command named in the docs exists in the code, and the documented benchmark command runs as written.
- [x] 4.2 Run the real pipeline on this Windows machine end to end on a short Chinese clip. Verify: the console shows the device line naming the NVIDIA GPU, `via: 'whisper'`, cues ordered, Simplified-only share ≤ 0.5%, and `npm test` is green.
- [x] 4.3 Check the macOS path by reading, not running: `isSupported()` still accepts only darwin-arm64 and win32-x64, the options function returns no Windows-only fields on `darwin`, and yt-dlp/ffmpeg asset names still resolve. Verify: the unit tests from 2.1 pass with `platform: 'darwin'`; the macOS rows of the report say "not measured here".
