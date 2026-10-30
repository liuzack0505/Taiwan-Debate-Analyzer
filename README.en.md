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

## Pipeline

```mermaid
flowchart LR
    A[YouTube video link] --> B[Find candidates<br/>An LLM reads the video title and description]
    B --> C[Transcribe<br/>MAI-Transcribe-2 makes a transcript with punctuation]
    C --> D[Classify<br/>Jev classifies each sentence]
    D --> E[Statistics<br/>The speech of each candidate]
```

1. **Find candidates**: An LLM finds the names of the candidates and the moderator in the video title and description. You can change this list before the transcription starts.
2. **Transcribe**: MAI-Transcribe-2 changes the video audio into a transcript with punctuation. You can add a reference transcript to make the text more correct.
3. **Classify**: You mark the sentence where each speaker starts to speak. The service cuts sentences at full stops, question marks and exclamation marks. Then Jev classifies each sentence.

## Data structure

The service keeps each analysis in the `data/<id>/` folder:

| File | Content |
|---|---|
| `run.json` | The source of the analysis, the candidates, and the status of each step. |
| `transcript.json` | The transcript with times. |
| `reference.txt` | The reference transcript that you gave (only when you gave one). |
| `speakers.json` | The list of candidates and the speakers that you marked. |
| `analysis.json` | The classification of each sentence and the classifications that you changed. |
