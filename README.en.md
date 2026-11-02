# Taiwan Debate Analyzer

[繁體中文](README.md) | **English**

This service analyzes the policy presentations of Taiwanese elections. You give a YouTube video link. The service changes the video into a transcript and cuts the transcript into sentences. The Jev model uses Benoit's functional theory of political campaign discourse to classify each sentence as acclaim, attack, defense or other. The service shows the speech of each candidate, who attacks who, and how each candidate answers criticism.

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
- `OPENROUTER_API_KEY`: for the candidate search and the transcription. Get it from [OpenRouter](https://openrouter.ai/keys).

Then open <http://localhost:3000> in your browser. For development, use `npm run dev`. The page updates when you change the code.

## Pages

- Home (`/`): paste a video link to start an analysis. Below it, one card for each analysis; click a card to see its results or to do a step again.
- New analysis (`/new?url=…`): finds the candidates by itself. Confirm them, then start the transcription.
- One analysis (`/runs/<id>`): a step banner at the top has four steps: video source, speaker segmentation, sentence classification and policy summary. The circle in front of a step shows its state; a check mark means done, and a done step has a redo button. The open step is kept in the address as `?step=`; without it the page shows the first step that is not done, or the policy summary when all are done. The results are on the sentence classification page, below the start button. In the sentence list, each sentence has a category, a detail (the topic for self-promotion, the target for an attack, the defense method for a defense) and whether it has specific evidence. All of them can be changed with a drop-down list; the statistics, the attack panel, the policy summary, the downloads and the published copy then use the changed values, and the model's own judgment is not touched.
- On the sentence classification page, click a cell with a number in the "who attacks whom" table. The panel beside it shows one attack at a time with the reply to it; use the previous and next buttons to change.

## Public website

When the analysis is done, the sentence classification page has a publish button at the top. Press it (the first time it asks you to confirm that the content can be public) and the analysis is copied to the `examples/` folder (`EXAMPLES_DIR` changes the place). If you change a category later, the button shows that the copy is out of date, and you can publish again or take it away. The bundle holds only the title, the video, the sentences, the categories and the policy summary; it does not hold the reference transcript, the video address and description, or the confidence numbers.

`npm run build:public` builds a plain static site from `examples/` into `build-public/`. It has two pages: all analyses, and the result of one analysis (the sentences scroll in step with the video). Put the folder on any static host; it needs no server and no key. If the site is not at the root of its domain, use `PUBLIC_BASE=/subpath npm run build:public`. To look at the built site on your computer, run `npm run preview:public` (it builds, then serves <http://localhost:4173>; `PORT` changes the port).

## Pipeline

```mermaid
flowchart LR
    A[YouTube video link] --> B[Find candidates<br/>An LLM reads the video title and description]
    B --> C[Transcribe<br/>MAI-Transcribe-2 makes a transcript with punctuation]
    C --> D[Classify<br/>Jev classifies each sentence]
    D --> E[Statistics<br/>The speech of each candidate]
    E --> F[Policy summary<br/>An LLM writes the main policies of each candidate, only when you ask]
```

1. **Find candidates**: An LLM finds the names of the candidates and the moderator in the video title and description. You can change this list before the transcription starts.
2. **Transcribe**: MAI-Transcribe-2 changes the video audio into a transcript with punctuation. You can add a reference transcript to make the text more correct.
3. **Classify**: You mark the sentence where each speaker starts to speak. The service cuts sentences at full stops, question marks and exclamation marks. Then Jev classifies each sentence.
4. **Policy summary**: When the analysis is complete, press "產生政見摘要" (make the policy summary). The service sends the policies that each candidate said (sentences with the topic policy and the category self-promotion, or defense of their own record; attacks on others are not used) to a model on OpenRouter. For each candidate, it makes at most three policy directions. Each direction has several more specific ideas, and each idea shows the sentences it comes from (click a time to move the video, or open the original sentences). The server does this work, so it continues if you close the page, and you can cancel it. It does several candidates at the same time (at most 4; `SUMMARY_CONCURRENCY` changes this, and a smaller number helps when a free model is often rate-limited) and saves each one when it is done. If you change a category and the sentences that go to the model are different, the summary shows "可能已過時" (may be out of date), and the button makes it again. The model is `SUMMARY_MODEL`; when you do not set it, the service uses the model of the candidate search. The summary never changes a result of the analysis.

## Data structure

The service keeps each analysis in the `data/<id>/` folder:

| File | Content |
|---|---|
| `run.json` | The source of the analysis, the candidates, and the status of each step. |
| `transcript.json` | The transcript with times. |
| `reference.txt` | The reference transcript that you gave (only when you gave one). |
| `speakers.json` | The list of candidates and the speakers that you marked. |
| `analysis.json` | The classification of each sentence and the classifications that you changed. |
| `summary.json` | The policy summary (only after you asked for it): the policy directions of each candidate, their ideas, and the sentences they come from. |
