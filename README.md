# 政見發表會逐句分析

**繁體中文** | [English](README.en.md)

這個服務分析臺灣選舉的政見發表會。你提供 YouTube 影片網址，服務把影片轉成逐字稿，再把逐字稿切成句子。Jev 模型依 Benoit 的政治競選論述功能理論，把每一句分類為自我宣揚、攻擊、防禦或其他。服務顯示每位候選人的發言組成、誰攻擊誰，以及每位候選人怎麼回應質疑。

## 安裝

需要 Node.js 22.17 或更新的版本。

```bash
npm install
cp .env.example .env
npm run build
npm start
```

在 `.env` 填入兩個 API 金鑰：

- `TYPESAFE_API_KEY`：Jev 分類用。到 [TypeSafe](https://console.typesafe.ai) 取得。
- `OPENROUTER_API_KEY`：找候選人和轉錄用。到 [OpenRouter](https://openrouter.ai/keys) 取得。

然後在瀏覽器開啟 <http://localhost:3000>。開發時用 `npm run dev`，改了程式碼，網頁會自動更新。

## 流程

```mermaid
flowchart LR
    A[YouTube 影片網址] --> B[找候選人<br/>LLM 讀影片標題和說明]
    B --> C[轉錄<br/>MAI-Transcribe-2 把音訊轉成有標點的逐字稿]
    C --> D[分類<br/>Jev 分類每一句]
    D --> E[統計<br/>每位候選人的發言組成]
```

1. **找候選人**：LLM 從影片標題和說明找出候選人和主持人的名字。你可以在轉錄前修改這份名單。
2. **轉錄**：MAI-Transcribe-2 把影片音訊轉成有標點的逐字稿。你可以加一份對照逐字稿，讓文字更正確。
3. **分類**：你標記每一位講者從哪一句開始說話。服務在句號、問號和驚嘆號切句子，然後 Jev 分類每一句。

## 資料結構

服務把每一次分析存在 `data/<編號>/` 資料夾：

| 檔案 | 內容 |
|---|---|
| `run.json` | 這次分析的來源、候選人，和每個步驟的狀態。 |
| `transcript.json` | 有時間的逐字稿。 |
| `reference.txt` | 你提供的對照逐字稿（有提供才有這個檔案）。 |
| `speakers.json` | 候選人名單，和你標記的講者。 |
| `analysis.json` | 每一句的分類結果，和你手動修改的分類。 |
