<div align="center">
  <a href="https://taiwan-debate-analyzer.pages.dev/"><img alt="website" src="https://img.shields.io/badge/website-taiwan--debate--analyzer.pages.dev-2563eb" /></a>
  <a href="https://www.threads.com/@zaxxattention/post/DgPDru6AlSR"><img alt="post" src="https://img.shields.io/badge/post-Threads-000000?logo=threads&amp;logoColor=white" /></a>
</div>

# 政見發表會逐句分析

**繁體中文** | [English](README.en.md)

這個專案透過大型語言模型（LLM）和 Jev 分類模型分析，對每一場政見發表會或辯論會提供一份精簡的報告。

## 安裝

需要 Node.js 22.17 或更新的版本。安裝步驟：

```bash
pnpm install
cp .env.example .env
pnpm run dev
```

啟動後可以於 <http://localhost:5173/> 查看網站

另外需在 `.env` 填入 API 金鑰才能進行分析：

- `TYPESAFE_API_KEY`：給 Jev 分類每個單位用，於 [TypeSafe](https://console.typesafe.ai) 申請。
- `OPENROUTER_API_KEY`：找候選人、轉錄、切分單位、找出回應關係和寫政見摘要，於 [OpenRouter](https://openrouter.ai/keys) 申請。

也可以直接在網頁的「設定」頁填寫。

還沒有金鑰也可以先在首頁載入「範例資料」試用：它的分類是模擬的，只用來看畫面。

## 公開網站

分析做完後，可以透過發布按鈕將分析複製到 `examples/` 資料夾（可自訂 `EXAMPLES_DIR` 來更改存放位置）。公開的只包含分析結果，不含對照逐字稿、影片說明和信心分數。

接著可以用 `examples/` 的資料建出一個純靜態網站，輸出到 `build-public/`：

```bash
pnpm run build:public
```

把整個資料夾放到任何靜態主機上就能用，不需要伺服器，也不需要金鑰。

如果網站不是放在網域的根目錄，建置時加上子路徑：

```bash
PUBLIC_BASE=/子路徑 pnpm run build:public
```

透過以下指令可以在 <http://localhost:4173>（`PORT` 可以換連接埠）預覽公開網站：

```bash
pnpm run preview:public
```

## 流程

```mermaid
flowchart LR
    A[影片網址] --> B[找候選人]
    B --> C[轉錄]
    C --> S[講者]
    S --> U[切分]
    U --> D[分類]
    D --> E[統計]
    E --> F[摘要]
```

1. **找候選人**：LLM 讀影片標題和說明，列出候選人和主持人，可以在轉錄前修改。
2. **轉錄**：MAI-Transcribe-2 把影片音訊轉成有標點的逐字稿，並標出每一段是哪個聲音。
3. **講者**：講者模型判斷每一段聲音是誰、是申論還是提問，建議換人點，可由使用者確認。
4. **切分**：LLM 把每一輪發言切成單位，一個單位只做一件事（一個問題、一個主張或一個回答）。
5. **分類**：Jev 依 Benoit 的政治競選論述功能理論，把每個單位分成自我宣揚、攻擊、防禦或其他，LLM 再找出每個單位在回應誰，並整理成討論點。
6. **統計**：服務依分類結果算出每位候選人的發言組成、誰攻擊誰，以及每一次攻擊得到哪些回應。
7. **摘要**：LLM 把每位候選人自己說的政見整理成大方向，並在每項主張上附上原句。

## 系統結構

```mermaid
flowchart TB
    subgraph routes["src/routes"]
        pages[頁面]
        api[api]
    end
    pub["src/public<br/>公開網站"]
    subgraph web["lib/web"]
        main[main]
        workspace[workspace]
        explore[explore]
        setting[setting]
        shared[shared]
    end
    subgraph server["lib/server"]
        youtube[youtube]
        transcript[transcript]
        speakers[speakers]
        analysis[analysis]
        jobs[步驟工作]
        stores[存取資料]
    end
    rule["lib/rule"]
    definition["lib/definition"]
    subgraph fs[檔案系統]
        data["data/"]
        examples["examples/"]
        env[".env"]
    end
    OR[OpenRouter]
    TS[TypeSafe]
    YT[YouTube]

    pages --> web
    api --> server
    pub --> web
    pub --> examples
    web --> rule
    server --> rule
    rule --> definition
    server -->|LLM・轉錄| OR
    server -->|Jev| TS
    server -->|yt-dlp| YT
    server --> data & examples & env
```

- **`lib/definition`**：共用的型別和常數（單位、講者、類別、步驟），不依賴其他任何模組。
- **`lib/rule`**：不碰網路也不碰檔案的純規則，例如切句子、算輪次、整理交鋒和決定發布的內容。
- **`lib/server`**：只在伺服器上跑：`youtube` 抓影片資訊和音訊，`transcript` 轉錄，`speakers` 判斷講者，`analysis` 分類和找回應，步驟工作在背景執行每一步（關掉網頁也會繼續），存取資料負責讀寫檔案和設定；它也直接用 `definition`。
- **`lib/web`**：瀏覽器裡的介面，依頁面分組：`main` 是首頁，`workspace` 是一次分析的各個步驟，`explore` 是探索頁，`setting` 是設定頁，`shared` 是共用的元件；它也直接用 `definition`。
- **`src/routes`**：網站的路由：頁面把 `web` 的元件組起來，瀏覽器透過 `api` 叫伺服器開始、查進度或取消一個步驟。
- **`src/public`**：公開網站，借用 `web` 的元件，只讀 `examples/`，不需要伺服器。
- **模型供應商**：OpenRouter 負責所有 LLM 呼叫和轉錄，TypeSafe 提供 Jev 分類；影片音訊透過 yt-dlp 從 YouTube 下載。
- **檔案系統**：`data/` 存每一次分析和首頁的分區，`examples/` 存發布出去的副本，`.env` 存金鑰和設定。

## 資料結構

* 服務把每一次分析存在 `data/runs/<編號>/` 資料夾。
* 首頁左邊的分區（例如 2026地方選舉、2026公投）記在 `data/collections.json`：把分析卡片拖到分區名字上就移過去，雙擊名字改名，拖動名字改順序；
* 不在任何分區的分析在「未歸類」。
* 分區改了，公開網站的 `examples/collections.json` 也跟著改，不用重新發佈。每一筆分析的資料夾裡有：

| 檔案 | 內容 |
|---|---|
| `run.json` | 這次分析的來源、候選人，和每個步驟的狀態。 |
| `transcript.json` | 有時間的逐字稿，和轉錄時的說話者辨識（每一段的時間、聲音編號和文字）。 |
| `reference.txt` | 你提供的對照逐字稿（有提供才有這個檔案）。 |
| `speakers.json` | 候選人名單、你標記的講者，和你給每一輪發言分的段落。 |
| `units.json` | 切分單位的結果：每一輪發言的單位怎麼切、用的模型。 |
| `analysis.json` | 這次分析用的單位切法、每個單位的分類結果、回應哪一個單位、討論點，和你手動修改的值。 |
| `summary.json` | 政見摘要（你按了才有）：每位候選人的政見方向、具體主張，和依據的句子。 |
