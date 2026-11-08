# Taiwan Debate Analyzer

[繁體中文](README.md) | **English**

This service analyzes the policy presentations and debates of Taiwanese elections. You give a YouTube video link. The service changes the video into a transcript and cuts the transcript into units. A unit does one thing (one question, one claim or one answer); it can be several sentences or part of one. The Jev model uses Benoit's functional theory of political campaign discourse to classify each unit as acclaim, attack, defense or other. The service shows the speech of each candidate, who attacks who, how each candidate answers criticism, and, in media questions and cross-examination, who answers whom and whether each question was answered (when it was not, which of Bull's types of non-reply was used).

## Installation

You must have Node.js 22.17 or later.

```bash
npm install
cp .env.example .env
npm run build
npm start
```

Put two API keys in `.env`:

- `TYPESAFE_API_KEY`: for Jev classification. Get it from [TypeSafe](https://console.typesafe.ai).
- `OPENROUTER_API_KEY`: for the candidate search, the transcription, cutting each turn into units, and the policy summary. Get it from [OpenRouter](https://openrouter.ai/keys). Without it, each sentence is one unit.

You can also fill in the keys later on the settings page. Then open <http://localhost:3000> in your browser. For development, use `npm run dev`. The page updates when you change the code.

## Pages

- Home (`/`): paste a video link to start an analysis. Below it, one card for each analysis; click a card to see its results or to do a step again. The bin at the top right of a card (shown on hover, always shown on phones) deletes the analysis: the card asks first, and a delete cannot be undone. A published analysis is unpublished as well, and a running step is stopped. Unreadable records can be deleted the same way.
- New analysis (`/new?url=…`): finds the candidates by itself. Confirm them, then start the transcription.
- Settings (`/settings`, 「設定」 in the header): the API keys, the models and the pipeline parameters (concurrent Jev requests, sentences per batch, context before and after, the short-unit merge length, concurrent turns in the unit split, concurrent candidates in the summary, the confidence threshold, and under 進階 the audio chunk length and the keyword cap). 「儲存設定」 writes the changed values to `.env` in the project folder (other lines and comments stay) and they apply at once, with no restart; a step that is already running keeps the values it started with. A saved key shows only its last 4 characters; the OpenRouter key can be checked with 「測試連線」 (free). Note: a value set as an environment variable in your shell wins again after the app restarts.
- One analysis (`/runs/<id>`): a step banner at the top has five steps: video source, speakers and sections, unit splitting, sentence classification and policy summary. The circle in front of a step shows its state; a check mark means done. The redo button of a step is in its own card, not in the banner. The open step is kept in the address as `?step=`; without it the page shows the first step that is not done, or the policy summary when all are done. Every step starts the same way: the video title, the step name, and one card that says what the step will do or did (with a rough token count and cost for a step that calls a paid model) and holds all the buttons of the step: start (開始轉錄, 開始建議, 開始切分, 開始分析, 產生結論), only 取消 (cancel) while it runs, and 下一步 (next) plus the redo button (重新轉錄, 重新建議, 重新分析, 重新產生) when it is done. For an analysis or a summary that stopped part way, start does only the missing part. The unit step has two redo buttons: 「切分變動的 N 輪」 cuts only the turns that changed in step 2, and 「全部重新切分」 cuts every turn again. The results are on the sentence classification page, below the start button. In the unit list, each unit has a category, a detail (the topic for self-promotion, the target for an attack, the defense method for a defense) and whether it is a question or an assertion. All of them can be changed with a drop-down list; the statistics, the attack panel, the policy summary, the downloads and the published copy then use the changed values, and the model's own judgment is not touched.
- Explore (`/runs/<id>/explore`, 「探索」 on the left of the policy summary card once the summary is done): a full-screen canvas. Drag it or turn the wheel to move it; hold Ctrl (⌘ on a Mac) and turn the wheel, or pinch, to zoom; 「全部顯示」 fits the whole article. The canvas holds only the transcript, laid out like an article (one paragraph per turn, each unit on its own line and underlined in its category colour). Rest the mouse on a candidate's unit for 1 second and a card appears next to it: the speaker, the time, 類別 and 主題, each with the model's confidence (only the classification results, nothing from the reply chains); a category or topic you changed shows your value and a line 「使用者改過，模型：…」. The card closes when the pointer leaves the unit or the canvas is dragged or zoomed; moderator units and keyboard focus get no card. A slightly transparent panel floats at the top left with tabs, and it opens on 「發言組成」. A run with a video has a fifth tab 「影片」 at the end, with the video and a 「跟隨」 button. In any tab, a double click on a unit in the article or in a list of the panel plays the video from that unit; a single click does what it did before (in 回應鏈 it selects the chain), and ‹ ›, a tab change, a matrix cell or an idea do not move the video. In the other tabs the video is hidden and keeps playing. While it plays, the unit at the current time has a dashed frame and a mark on the mini-map. When 「跟隨」 is on, the canvas follows that unit; your own drag, zoom, 「全部顯示」, a mini-map click or a move from the panel turns it off, and 「跟隨」 or a double click turns it on again. Folding the panel pauses the video. When the YouTube player cannot load, a plain embed is shown and it does not follow the text. The other four tabs:
  - 發言組成: each candidate's category shares and the share of policy, with a ‹ section › switch (all → 申論 → 提問 → 交叉詰問 → all). Every switch in the panel is one "‹ title ›" row with the buttons at the edges and the title in the middle, and every switch loops (after the last item comes the first).
  - 回應鏈: without a chain, the exchange table (questions answered or not). ‹ › show one reply chain at a time, and the exchange table is part of the loop (table → first chain → … → last chain → table) (the first words, the number of units, the answer verdict and its units); the canvas moves to it, lights up its units and draws a line in the left margin from each unit to the unit it replies to. Hovering a line shows what it means (a reply, whether the question was answered and how it was avoided, the asker's reaction). Clicking a unit in the panel moves the canvas there (the transcript column is zoomed to fit between the panel and the mini-map and centred there, with the unit at mid-height); in this tab, clicking a unit of a chain in the text selects that chain.
  - 攻擊: the 「攻擊誰」 table. Clicking a cell shows its attacks one at a time with their replies (‹ › to step, ← 回到表格 back to the table); the canvas lights up the attack and its replies, joined by lines.
  - 結論: switch the candidate and the direction with ‹ ›, then click an idea to light up the units it comes from and step through them with ‹ ›; ← 回到政見 (or Escape) goes back to the ideas and leaves the canvas where it is.

  Switching tabs clears the highlights of the previous tab and does not move the canvas; ▴ folds the panel up to its header and ▾ unfolds it. The mini-map in the corner shows the whole debate; click it to move there. The page is read-only; Escape or a click on empty canvas clears the selection.
- Under the timeline of the speakers and sections page there are sections: statement, question round (moderator or media questions) and cross-examination. Each turn (one speaker talking without a break) is one row with the kind that the turn model suggests; you can change it, and a kind you chose is kept when you ask for suggestions again. A turn is the stretch between two turn points and cannot be split. Click a row to move the video there and scroll the transcript to that sentence. A turn with no kind is read as a statement in the analysis.
- The results on the sentence classification page have a section filter on the composition, and an "交鋒" (exchanges) table: for each candidate, in question rounds and cross-examination, how many questions they replied to, replied to by implication, or did not reply to (following Bull and Mayer; a partial answer counts as no reply), and the most frequent types of non-reply. How to show the reply chains will be decided later. The unit list has a column for question or assertion.
- On the sentence classification page, click a cell with a number in the "who attacks whom" table. The panel beside it shows one attack at a time with the reply to it; use the previous and next buttons to change.

## Public website

When the analysis is done, the sentence classification page has a publish button at the top. Press it (the first time it asks you to confirm that the content can be public) and the analysis is copied to the `examples/` folder (`EXAMPLES_DIR` changes the place). If you change a category later, the button shows that the copy is out of date, and you can publish again or take it away. The bundle holds only the title, the video, the units, the categories, question or assertion, the reply chains, the sections, the judgments of the questions and the policy summary; it does not hold the reference transcript, the video address and description, or the confidence numbers. On the public site, when the pointer is on any unit of a reply chain (or you tap it on a phone), the whole chain is shown, and each step can play the video from its time.

`npm run build:public` builds a plain static site from `examples/` into `build-public/`. It has two pages: all analyses, and the result of one analysis (the sentences scroll in step with the video). Put the folder on any static host; it needs no server and no key. If the site is not at the root of its domain, use `PUBLIC_BASE=/subpath npm run build:public`. To look at the built site on your computer, run `npm run preview:public` (it builds, then serves <http://localhost:4173>; `PORT` changes the port).

## Pipeline

```mermaid
flowchart LR
    A[YouTube video link] --> B[Find candidates<br/>An LLM reads the video title and description]
    B --> C[Transcribe<br/>MAI-Transcribe-2 makes a transcript with punctuation]
    C --> S[Speakers and sections<br/>voice changes suggest the turn points; you confirm]
    S --> U[Unit splitting<br/>an LLM cuts each turn into units of one move (when you start it)]
    U --> D[Classify<br/>Jev classifies each unit, finds what it replies to, judges the answers]
    D --> E[Statistics<br/>The speech of each candidate]
    E --> F[Policy summary<br/>An LLM writes the main policies of each candidate, only when you ask]
```

1. **Find candidates**: An LLM (`OPENROUTER_MODEL`, default Claude Haiku 5.5, about US$0.0002 each time) finds the names of the candidates and the moderator in the video title and description. You can change this list before the transcription starts.
2. **Transcribe**: MAI-Transcribe-2 changes the video audio into a transcript with punctuation, and tells which voice speaks in each part (speaker diarization). You can add a reference transcript to make the text more correct.
3. **Speakers and sections**: The turn points come from the speaker diarization of the transcription (where the voice changes). Diarization only tells different voices apart, so a turn model on OpenRouter (`OPENROUTER_MODEL`, default Claude Haiku 5.5, about US$0.012 for one debate) reads the text of each voice with the candidates, the moderator and the video description, and says who speaks and whether it is a statement, a question round or cross-examination. Neighbouring voices of one speaker join into one turn. A turn point that the model cannot name is tagged 「選擇講者」 (choose the speaker), and you must choose one before the next step. You confirm or change every suggestion. Running this step again (「重新建議」 or redo in the banner) only asks the turn model again for the speakers and kinds: your own turn points and kinds stay and the candidates are not searched again; 「取消」 stops the model and changes no turn point. A transcript without diarization (pasted text, the sample) gets no suggestions; you place the turn points.
4. **Unit splitting**: When you press start, the service cuts sentences at full stops, question marks and exclamation marks, then sends each turn to a model on OpenRouter (`SPLIT_MODEL`, default Claude Haiku 5.5, about US$0.03 for one debate), which joins or splits the sentences into units (no text is changed; if the model fails, that turn has one unit per sentence). You can see the units on this page but not change them; when you change a turn point later, only the turns that changed are split again.
5. **Classify**: The units must be split first. Then Jev classifies each unit (category, topic, target, defense method, question or assertion), finds which earlier unit each candidate unit replies to, judges for each question in question rounds and cross-examination whether each candidate replied and, if not, which of Bull's types of non-reply was used, and finally how the asker reacted to the answer (accepts, challenges, asks again, moves on).
6. **Policy summary**: When the analysis is complete, press "產生結論" (make the summary). The service sends the policies that each candidate said (sentences with the topic policy and the category self-promotion, or defense of their own record; attacks on others are not used) to a model on OpenRouter. For each candidate, it makes at most three policy directions. Each direction has several more specific ideas, and each idea shows the sentences it comes from (click a time to move the video, or open the original sentences). The server does this work, so it continues if you close the page, and you can cancel it. It does several candidates at the same time (at most 4; `SUMMARY_CONCURRENCY` changes this, and a smaller number helps when the model is often rate-limited) and saves each one when it is done. If you change a category and the sentences that go to the model are different, the summary shows "可能已過時" (may be out of date), and the button makes it again. The model is the same one as for the candidate search and the turn model (`OPENROUTER_MODEL`, default Claude Haiku 5.5, about US$0.005 for one debate): change it once and all three steps change. The summary never changes a result of the analysis.

## Data structure

The service keeps each analysis in the `data/<id>/` folder:

| File | Content |
|---|---|
| `run.json` | The source of the analysis, the candidates, and the status of each step. |
| `transcript.json` | The transcript with times, and the voice segments of the transcription (time, voice number and text of each). |
| `reference.txt` | The reference transcript that you gave (only when you gave one). |
| `speakers.json` | The list of candidates, the speakers that you marked, and the section kind that you gave each turn. |
| `units.json` | The result of unit splitting: how the units of each turn were cut, and the model used. |
| `analysis.json` | How the units that this analysis used were cut, the classification of each unit, what it replies to, the judgments of the questions, the follow-ups, and the values that you changed. |
| `summary.json` | The policy summary (only after you asked for it): the policy directions of each candidate, their ideas, and the sentences they come from. |
