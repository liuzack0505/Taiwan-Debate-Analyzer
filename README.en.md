<div align="center">
  <a href="https://taiwan-debate-analyzer.pages.dev/"><img alt="website" src="https://img.shields.io/badge/website-taiwan--debate--analyzer.pages.dev-2563eb" /></a>
  <a href="https://www.threads.com/@zaxxattention/post/DgPDru6AlSR"><img alt="post" src="https://img.shields.io/badge/post-Threads-000000?logo=threads&amp;logoColor=white" /></a>
</div>

# Taiwan Debate Analyzer

[繁體中文](README.md) | **English**

This project uses large language models (LLMs) and the Jev classification model to analyze each policy presentation or debate and give a short report on it.

## Installation

You need Node.js 22.17 or later. To install:

```bash
pnpm install
cp .env.example .env
pnpm run dev
```

When it starts, open the site at <http://localhost:5173/>.

To run an analysis, you must also put the API keys in `.env`:

- `TYPESAFE_API_KEY`: Jev uses it to classify each unit. Get it from [TypeSafe](https://console.typesafe.ai).
- `OPENROUTER_API_KEY`: for the candidate search, the transcription, the unit splitting, the reply links and the policy summary. Get it from [OpenRouter](https://openrouter.ai/keys).

You can also fill them in on the settings page of the site.

Without keys you can still load the sample (範例資料) on the home page: its classification is a stand-in, only good for seeing the pages.

## Public website

When an analysis is done, the publish button copies it to the `examples/` folder (set `EXAMPLES_DIR` to use a different place). Only the analysis results are public: the reference transcript, the video description and the confidence numbers are not included.

Then you can build a plain static site from `examples/` into `build-public/`:

```bash
pnpm run build:public
```

Put the folder on any static host. It needs no server and no key.

If the site is not at the root of its domain, add the subpath when you build:

```bash
PUBLIC_BASE=/subpath pnpm run build:public
```

Run the command below to preview the public site at <http://localhost:4173> (`PORT` changes the port):

```bash
pnpm run preview:public
```

## Pipeline

```mermaid
flowchart LR
    A[Video URL] --> B[Candidates]
    B --> C[Transcribe]
    C --> S[Speakers]
    S --> U[Split]
    U --> D[Classify]
    D --> E[Stats]
    E --> F[Summary]
```

1. **Candidates**: an LLM reads the video title and description and lists the candidates and moderators, which you can change before transcription.
2. **Transcribe**: MAI-Transcribe-2 changes the video audio into a transcript with punctuation and marks which voice speaks in each segment.
3. **Speakers**: the speaker model decides who each voice is and whether a part is a statement or a question, then suggests the turn points for the user to confirm.
4. **Split**: an LLM cuts each turn into units, and each unit does one thing (one question, one claim or one answer).
5. **Classify**: Jev uses Benoit's functional theory of political campaign discourse to classify each unit as acclaim, attack, defense or other, then an LLM finds what each unit replies to and groups the replies into discussion points.
6. **Stats**: the service uses the classification to count the speech composition of each candidate, who attacks whom, and how each candidate answers criticism.
7. **Summary**: an LLM groups the policies that each candidate stated into main directions, and attaches the original sentences to each idea.

## System structure

```mermaid
flowchart TB
    subgraph routes["src/routes"]
        pages[pages]
        api[api]
    end
    pub["src/public<br/>public website"]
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
        jobs[jobs]
        stores[stores]
    end
    rule["lib/rule"]
    definition["lib/definition"]
    subgraph fs[filesystem]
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
    server -->|LLM, transcription| OR
    server -->|Jev| TS
    server -->|yt-dlp| YT
    server --> data & examples & env
```

- **`lib/definition`**: the shared types and constants (units, speakers, categories, steps). It uses no other module.
- **`lib/rule`**: pure rules that touch no network and no file, for example sentence cutting, turn counting, exchanges and the content of a publish.
- **`lib/server`**: runs only on the server. `youtube` gets the video data and audio, `transcript` transcribes, `speakers` finds the speakers, `analysis` classifies and finds the replies, `jobs` runs each step in the background (it continues when you close the page), and `stores` reads and writes the files and settings. It also uses `definition` directly.

- **`src/routes`**: the routes of the site. The pages put the `web` components together, and the browser uses `api` to start, check or cancel a step on the server.
- **`src/public`**: the public website. It uses the `web` components, reads only `examples/`, and needs no server.
- **Model providers**: OpenRouter does all LLM calls and the transcription, and TypeSafe gives the Jev classification. The video audio comes from YouTube through yt-dlp.
- **Filesystem**: `data/` keeps each analysis and the collections of the home page, `examples/` keeps the published copies, and `.env` keeps the keys and settings.

## Data structure

* The service keeps each analysis in the `data/runs/<id>/` folder.
* The collections at the left of the home page (for example 2026地方選舉, 2026公投) are in `data/collections.json`: drag a tile onto a collection name to move the analysis, double-click a name to rename it, and drag a name to change the order.
* An analysis in no collection is in 「未歸類」.
* A change of the collections also changes `examples/collections.json` of the public site, with no new publish. The folder of each analysis has:

| File | Content |
|---|---|
| `run.json` | The source of the analysis, the candidates, and the status of each step. |
| `transcript.json` | The transcript with times, and the voice segments of the transcription (time, voice number and text of each). |
| `reference.txt` | The reference transcript that you gave (only when you gave one). |
| `speakers.json` | The list of candidates, the speakers that you marked, and the section kind that you gave each turn. |
| `units.json` | The result of unit splitting: how the units of each turn were cut, and the model used. |
| `analysis.json` | How the units that this analysis used were cut, the classification of each unit, what it replies to, the discussion points, and the values that you changed. |
| `summary.json` | The policy summary (only after you asked for it): the policy directions of each candidate, their ideas, and the sentences they come from. |
