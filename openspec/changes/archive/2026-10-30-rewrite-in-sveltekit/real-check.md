# Full check on Windows with real keys (task 4.2)

Built app (`npm run build && npm start`), real `.env` keys, Chrome, on a copy of `data/`. 2026-10-30.

- Mode: `jev`, model jev-1.14.0; speaker search available: true (nvidia/nemotron-3-ultra-550b-a55b:free).
- Sample, real Jev: results in 2 s, 35 sentences classified; results header: "模型 jev-1.14.0。有 3 句信心低於 50%，建議在逐句清單複查。".
- Existing run `f05c2747` opened by address: 2085 transcript lines, 389 result rows, YouTube player iframe: 1.
- Candidates found from the title and description: 侯友宜、賴清德、柯文哲; moderator: 李進勇.
- Transcription started (run `89d292ae`); page closed while it showed "語音轉文字中 0 / 49 段，長影片需要幾分鐘（可以關掉網頁，伺服器會繼續做）".
- With no page open, the transcript step became `done` after 57 s more.
- Reopened by address: 2516 transcript lines; "【#PLive】12/20 ｜2024大選總統候選人 首場電視政見發表會 現場直播，雲端語音辨識（機器辨識，可能有錯字），2516 段"; run bar offers 從這一步繼續 for the speaker step: true.
- Transcription cost logged by the server: US$0.164.
- Page console errors: none.
- Server errors: none.

Notes:
- A first attempt timed out after 120 s waiting for the candidate search; the free OpenRouter model was slow at that moment (a direct call right after took 10 s). The rerun above used a 300 s limit.
- The browser requests `/favicon.ico` and gets 404 (the old page had no favicon either); that request is not counted as a page error.
