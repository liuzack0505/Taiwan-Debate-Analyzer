# Experiments

Test data: 2024 presidential policy debate (96 min, 2,085 cues). Reference: human transcript (HackMD, CC0), aligned to the cues (92.5% of characters match). F1 = strong marks (。？！) vs the human punctuation.

## 1. Speech-to-text (audio → cues)

| Model / method | Result | Problem |
|---|---|---|
| Whisper large-v3-turbo | 4.41% Simplified-only characters; about 11 min per 98 min (Apple Silicon) | Simplified characters; inserts 。 inside continuous speech (47% of sentences under 20 characters) |
| Breeze-ASR-25 (q8 GGML) | 0.02% Simplified-only; about 17 min per 98 min (Apple Silicon); Windows RTX 3060 Ti: 10 min audio in 29.8 s | No punctuation (3 periods in 2,078 cues); every cue gap 0.00 s; recognition errors (「立社」 for 「綠色」) |
| Breeze-ASR-25 + flash attention (Windows) | 21.7 s for 10 min audio (1.37x faster), 99.5% text agreement | macOS not measured |
| Fun-ASR-Nano, Qwen3-ASR | not tested | needs a different runtime |

Test on two 10-minute clips (A: 10–20 min, B: 50–60 min of the video), Windows RTX 3060 Ti, character error rate (CER) against the human transcript. Strong-mark F1 = 。？！ per cue vs the human punctuation.

| Model | CER A / B | Strong-mark F1 A / B | Time per 10 min | Problem |
|---|---|---|---|---|
| Breeze-ASR-25 q8 (current) | 8.0% / 4.7% | no punctuation (0–1 marks) | 22 s / 23 s | no punctuation; a punctuation prompt changes nothing |
| Breeze-ASR-26 q8 (community GGML, checksum verified) | 17–32% / 19–24% | about 12 commas, no periods (with prompt) | 242–674 s; 17–19 s with temperature fallback off | only 20–33 cues per 10 min (about 30 s each); more errors than 25; slow with fallback on |
| Breeze-ASR-26 q8, fallback off, clip A | 10–36% | 0 periods | 17–19 s | still 20 cues; errors higher than 25 |
| SenseVoice 2024 int8 (sherpa-onnx, CPU, Silero VAD) + OpenCC | 13.3% / 14.3% | 0.61 / 0.66 | 13.5 s | outputs Simplified (CER 43% before conversion); error rate 2–3× Breeze; punctuation about twice as dense as the human text (6 strong marks per 100 characters vs 3.2) |
| Whisper large-v3-turbo, Traditional prompt | 8.5% / 7.2% | 0.26 / 0.10 | 7.7 s | only 0.7–1.0 strong marks per 100 characters (recall 6–17%) |
| Whisper large-v3-turbo, no prompt | 11.7% / 6.2% (after OpenCC) | no punctuation | 8–10 s | Simplified characters (97 in clip A); no punctuation |

Cloud speech-to-text through OpenRouter (`/api/v1/audio/transcriptions`, 2-minute chunks because of the 60 s timeout, `language: zh`, word timestamps). Both models output Simplified Chinese; scores are after converting with OpenCC (cn → tw).

| Model | Test data | CER | Strong-mark F1 | Cost | Problem |
|---|---|---|---|---|---|
| microsoft/mai-transcribe-2 | clips A / B | 4.2% / 8.1% | 0.83 / 0.71 | $0.017 per 10 min ($0.10 per hour) | Simplified output |
| elevenlabs/scribe-v2 | clips A / B | 7.7% / 11.7% | 0.77 / 0.70 | $0.037 per 10 min ($0.22 per hour) | more errors; Simplified output |
| microsoft/mai-transcribe-2 | whole debate (96 min) | 22.2% (Breeze-25: 18.3%, same imperfect reference) | 0.67 (P 0.77, R 0.59); Jev on the same gold: 0.70 (P 0.59–0.63, R 0.79–0.85) | $0.163 | recall 0.59 (misses 41% of the human sentence ends) |
| microsoft/mai-transcribe-2, where its strong marks fall in the human transcript | whole debate | | sentence end 74%, comma 14%, mid-clause 12% (Jev end ≥ 0.7: 63% / 21% / 16%) | | 12% mid-clause |
| microsoft/mai-transcribe-2, H units (cut at its strong marks) | whole debate | | 780 units, median 24, p10 10, p90 51, max 104 | | 13% under 12 characters; 42 units over 60 |
| Both | | | | | per-character timestamps available; needs the OpenRouter key; audio leaves the machine; Simplified-to-Traditional conversion needed; 2-minute chunk edges cut sentences |

## 2. Sentence ends / cut positions (cues → units)

| Model / method | Result | Problem |
|---|---|---|
| Jev end probability per cue (3 before, 2 after) | F1 0.67 (0.69 at threshold 0.6); current units: median 50 characters, 17% of cuts mid-clause | 「完全一黨專制」 only 0.38; 「立案不對」 0.73 (wrong cut) |
| Jev, wider context (8 before, 5 after) | same two errors | no improvement |
| Jev, re-worded question | same two errors | no improvement |
| Global cut choice from Jev probabilities + length preference | cuts after 「可以講一把抓」 instead of 「完全一黨專制」 | signal is wrong, not the rule |
| Retune `END_P` / `UNIT_MIN` | F1 up only with short units (median 19–22) | cannot reproduce the example split |
| sherpa-onnx CT-Transformer zh-en (int8, 72 MB) | almost no punctuation in garbled speech; splits 「現。在立社」 | trained on Simplified Chinese; worse than Jev |
| nemotron-3-ultra (free), cue numbers of sentence ends per 40-cue window | first run 4/4 cuts; 6 repeats: 2–4 of 4 cuts, 0–4 extra | not stable (same window twice differed); 44–718 s per window |
| Cut at human punctuation (strong marks, no cap) | 751 units, median 22, p90 57, longest 179; 0% mid-clause | 15% of units under 12 characters; 65 units over 60 |
| Same cut with Jev predicted marks (。？) | 1,207 units, median 15; 19% mid-clause | 35% of units under 12 characters |
| Same cut with Jev end probability ≥ 0.7 | 881 units, median 18; 16% mid-clause | 27% under 12 characters; longest 235 |

## 3. Adding punctuation to a transcript without it (free models on OpenRouter)

Test A: clean text, no punctuation, scored per character (6 windows of about 380 characters).

| Model | F1 | Calls OK | Keeps text exactly | Problem |
|---|---|---|---|---|
| nvidia/nemotron-3-ultra-550b-a55b:free | 0.62 | 6/6 | 6/6 | 23 s average, 49 s max |
| xingchen-agi/xing4.0-29b-a4b:free | 0.59 | 4/6 | 0/4 | changes characters; 429 |
| dots-studio/dots-3-note-preview:free | 0.55 | 2/6 | 0/2 | 400 "bad request" |
| liquid/lfm-2.5-2.6b:free | 0.54 | 3/6 | 1/3 | reasoning mandatory; 429 |
| nvidia/nemotron-3.5-lightning:free | 0.48 | 6/6 | 4/6 | |
| nvidia/nemotron-3.5-super-vl:free | 0.41 | 6/6 | 5/6 | adds few periods (recall 0.43) |
| google/gemma-4-26b-a4b-it:free, gemma-4-31b-it:free | not measured | 0/6 | | 429 every time |
| recursive/flint-v1.0:free | not measured | 0/6 | | 429 / reasoning only |
| thinkingmachines/inkling:free, inkling-small:free | not usable | 0/6 | | agent-only (403) |

Test B: real Breeze cues (ASR text), per cue (6 windows × 40 cues).

| Model / method | F1 | Calls OK | Problem |
|---|---|---|---|
| Jev end probability ≥ 0.7 | 0.67 | | |
| nemotron-3-ultra (free) | 0.67 | 3/6 | 429; changed characters (0/3 exact) |
| Jev predicted marks (。？) | 0.66 | | |
| xingchen 4.0 | 0.57 | 4/6 | changes characters |
| nemotron-3.5-lightning | 0.55 | 6/6 | changes characters |
| nemotron-3.5-super-vl | 0.44 | 6/6 | adds few periods |

Test C: clean text cut into real cues (6 windows × 40 cues).

| Model / method | F1 | Calls OK | Problem |
|---|---|---|---|
| Jev end probability ≥ 0.6 | 0.69 | | |
| Jev predicted marks (。？) | 0.66 | | |
| nemotron-3-ultra, lightning, super-vl | not measured | 0/6 each | free quota exhausted (429) |
| xingchen 4.0 | 0.73 | 2/6 | too few windows |

Test D: retest after the credit top-up (1000 requests/day, 20/minute), 12 windows × 40 cues each, clean cues and ASR cues. Calls OK = calls that returned usable text, out of 12.

| Model / method | Clean cues F1 (calls OK) | ASR cues F1 (calls OK) | Problem |
|---|---|---|---|
| Jev end probability ≥ 0.6 | 0.72 | 0.71 | |
| Jev end probability ≥ 0.5 | 0.72 | 0.70 | |
| Jev predicted marks (。？) | 0.70 | 0.68 | |
| nvidia/nemotron-3.5-lightning:free | 0.70 (12) | 0.63 (12) | changes characters on ASR text (1/12 exact) |
| nvidia/nemotron-3-ultra-550b-a55b:free | 0.65 (12) | 0.66 (12) | 10–17 s average; changes characters (1/12 exact on ASR text) |
| xingchen-agi/xing4.0-29b-a4b:free | 0.67 (9) | 0.66 (7) | changes characters; 429 |
| nvidia/nemotron-3.5-super-vl:free | 0.65 (12) | 0.43 (12) | adds few periods on ASR text (recall 0.36) |
| liquid/lfm-2.5-2.6b:free | 0.51 (11) | 0.51 (10) | recall 0.44–0.45; changes characters on ASR text (0/10 exact) |
| dots-studio/dots-3-note-preview:free | 0.71 (4) | 0.62 (5) | 400 "bad request" on most calls |
| google/gemma-4-26b-a4b-it:free | 0.54 (2) | 0.62 (4) | 429 upstream on most calls |
| google/gemma-4-31b-it:free | 0.63 (1) | 0.75 (2) | 429 upstream on most calls |
| recursive/flint-v1.0:free | 0.68 (1) | 0.79 (1) | empty output, 30–60 s per call, 429 |

## 4. Units classified by Jev (whole debate, candidate units only)

| Units | Items | Median characters | Avg function confidence | Under 0.5 | Labeled "other" | Problem |
|---|---|---|---|---|---|---|
| Current rule (Jev 0.7, min 40, cap 70) | 389 | 51 | 0.824 | 12% | 6% | units mix two sentences; 17% of cuts mid-clause |
| MAI strong marks (H, text with punctuation) | 743 | 27 | 0.796 | 16% | 12% | units under 12 characters: conf 0.73 (78 units) |
| Human strong marks (H, text with punctuation) | 703 | 25 | 0.792 | 17% | 13% | units under 12 characters: conf 0.78 (72 units) |

Confidence by unit length (characters): MAI units: under 12 → 0.73, 12–24 → 0.81, 25–44 → 0.79, 45+ → 0.82. Human units: under 12 → 0.78, 12–24 → 0.76, 25–44 → 0.78, 45+ → 0.87.

Example (cues 62–73) with MAI strong marks: 「…可以講一把抓，完全一黨專制。」 / 「獨裁和阿爸的經營底下，不僅弊病叢生，也是弊案不斷。」 / 「現在綠色執政可以說是貪腐無能的暴政。」 / 「賴清德先生，你有講過，2024是一場民主跟專制的選擇。」. The current rule gives 53, 42 and 50 characters with two sentences in each unit.

## 5. MAI-Transcribe-2 keyword hints (OpenRouter, provider option `azure`)

Test passage: 40 s containing 「獨裁和阿爸的經營底下」 (human transcript: 「惡霸」).

| Request | Result | Problem |
|---|---|---|
| No hints | 「独裁和阿爸」 | misheard |
| `provider.options.azure.phraseList.phrases` = 4 exact words (Simplified) | 「独裁和恶霸」 | works; terms are hints, not forced output |
| Same, phrases in Traditional | 「独裁和惡霸」 (Traditional characters copied from the phrase) | output mixes scripts until converted |
| 50 phrases (random clause fragments plus the target) | 「独裁和压马」 | irrelevant phrases push the model to wrong words |
| 200 phrases | 「独裁和阿嬷」 | same |
| 500 / 1,000 / 2,000 phrases | HTTP 400 | limit is between 200 and 500 phrases |
| `azure.phrases`, `azure.prompt`, `azure.enhancedMode.modelOptions`, `azure.modelOptions` (transcribeStyle clean) | no change from the baseline | unsupported shapes are silently dropped |
| Free-text reference, captions or a prompt | not accepted | the model only takes a keyword list (`phraseList.phrases`) |

## 6. End-to-end on the whole debate (96 min, real app flow, audio cached locally)

Candidates: 侯友宜, 賴清德, 柯文哲; moderator 李進勇 (from the video description). Jev run with every unit assigned to one speaker (confidence only).

| Run | Cues | Units | Units median / p10 / p90 / max chars | Avg function confidence | Confidence by length (10–24 / 25–44 / 45–69 / 70+) | Under 0.5 | Cost | Problem |
|---|---|---|---|---|---|---|---|---|
| URL only (cloud, with name hints) | 2,513 | 687 | 30 / 16 / 61 / 123 | 0.809 | 0.808 / 0.797 / 0.819 / 0.871 | 14% | $0.164 | none; the example splits into two units at 「完全一黨專制。」 |
| URL + HackMD text as untimed reference (cloud+reference) | 2,235 | 836 | 24 / 14 / 55 / 161 | 0.800 | 0.785 / 0.790 / 0.851 / 0.913 | 17% | $0.164 | the human text has a comma at the example, so it stays one unit (strong marks only) |

Units under 10 characters never appear (merged into a neighbour of the same speaker). Jev analysis took 21 s for 687 units. Transcription about 45 s with the audio already downloaded.

## 7. Keyword hints on the whole debate (names only, 3 candidates + moderator)

Scored against the human transcript (HackMD): character error rate on content characters, strong-mark (。？！) precision/recall/F1 after character alignment.

| Request | CER | Strong marks (hyp / human) | P / R / F1 | Cost | Problem |
|---|---|---|---|---|---|
| Names as keyword hints | 20.45% | 735 / 956 | 0.634 / 0.487 / 0.551 | $0.164 | no measurable effect |
| No hints | 20.41% | 739 / 956 | 0.632 / 0.488 / 0.551 | $0.164 | none |

Candidate and moderator names are written the same number of times in both transcripts (侯友宜 9, 賴清德 17, 柯文哲 7, 李進勇 1 content matches; the human text has far more because it writes the speaker labels in full), so the model already writes these names correctly without hints. Hints did not make anything worse, so names-only hints stay on; the benefit seen in section 5 is for rare or misheard words, not these names.

## 8. Reply links: Haiku proposes, rules type them (2026 Taipei mayoral debate, TVBS / 三立)

Test data: run `46c98b66` (TVBS / 三立 2026 臺北市長辯論, 361 units, 269 candidate units, 92 moderator and media units). Gold: `test/fixtures/tvbs-links-2026.json`, labelled by Claude; the owner decided the 19 doubtful items and three rules (comment and rebut are one type; a parent anywhere in the same opponent turn counts as correct; in a cross-examination round, a reply to a question or attack in the asker's turns is an answer, and rebut is only for replies outside the round). 162 candidate units have a parent; the other parents listed for a unit also count. Speakers as fixed in the gold (the run has 7 units with a wrong speaker). Script: `scripts/measure-links.ts` (`--rescore` scores a saved result again without calling any service).

Flow: (0) Jev labels each moderator and media unit question / procedural / context. (1) Haiku 5.5, one request per candidate turn, gets the whole transcript in a cached prefix and lists the parents of each unit in the turn (rules: earlier, another speaker, a host unit only when it is a question; checked, one retry with the reasons). (2) Link type by rules only: cross-examination rounds come from the turn order (a new round when the same candidate speaks twice in a row or after four turns; turns 1 and 3 are the asker's); in the same round, the answerer linking to a question or attack in the asker's turns → answer, the asker linking to the answerer's reply → follow_up; a candidate linking to a media question inside its reply window → answer; everything else → rebut. Only questions in the asker's turns and media questions open a reply window, not rhetorical questions inside answers. The first measurement also asked Jev to check and type the links that the window rule did not cover; that step is removed (row below).

Precision = units with a predicted parent whose parent is correct; recall = gold units with a parent that got a correct one. Main score: a parent in the same opponent turn as a gold parent is correct; strict: only the listed units.

| Method | Precision | Recall | Strict P / R | No parent where gold has none | Problem |
|---|---|---|---|---|---|
| Current analysis (stage 3, Jev picks from recent units) | 0.812 | 0.586 | 0.812 / 0.586 | not measured | misses most later parts of an answer; greetings chained to the moderator |
| Jev host acts (step 0) | 98.9% of 92 host units right | | | | finds all 7 media questions, including 「市府將如何…介入」 and 「請兩位…告訴國人…願景」 |
| Haiku proposals (step 1) | 0.947 | 1.000 | 0.895 / 0.944 | 0.916 | extra parents on new questions or attacks, linked to the last thing the rival said |
| Haiku + Jev check (removed) | 0.946 | 0.975 | 0.898 / 0.926 | 0.916 | Jev dropped 5 links: 3 correct, 2 wrong, so the check is removed |
| App implementation (2026-11-09, `reply-links.ts`, all parents) | 0.925 | 0.988 | 0.902 / 0.963 | 0.888 | same prompt, transcript and checks as 「Haiku proposals」 (the transcript text is byte-identical); the difference is run-to-run variation of the model (no temperature is sent, as measured); 173 units got a parent, the gold has 162 |
| App implementation, first parent only (what the app keeps) | 0.919 | 0.981 | 0.844 / 0.901 | 0.888 | the first measurement gave 0.93 / 0.98 |

Link type on the 239 correct links (answer / rebut / follow_up):

| Type method | Accuracy | Problem |
|---|---|---|
| Reply windows from every question + Jev for the rest (first measurement) | 0.739 | rhetorical questions inside answers open their own windows: follow-ups called answers and the reverse; Jev calls answers to cross-examination questions "rebut" |
| Rules, windows only from the asker's turns | 0.837 | follow-up rule fires across rounds (even in the closing statements); attacks without a question mark in the asker's turn give "rebut" |
| Rules, same round only, asker's attacks count as questions (before the third rule) | 0.891 | all 37 follow-ups right; 23 of 55 gold rebuttals called answer: in cross-examination the asker's turn is both a question and an attack, and the gold is not consistent on which one a reply answers |
| Same rules, gold relabelled with the third rule (current) | 0.962 | 9 errors: 6 where Haiku picks the question in the asker's turn but the gold parent is the asker's record or defense in the same turn (scored as the same parent, different type), 1 media answer, and the closing statement answering an earlier question (`s319`), typed rebut because it is outside the round |
| App implementation (`exchangeView` in `shared/exchanges.ts`, the same rules: identical kinds on all 29,904 candidate-unit pairs) | 0.975 (all parents, 244 links); 0.994 (first parent only, 159 links) | 4 rebuttals typed answer, 2 answers typed rebut |

Cost of the whole run (with the removed Jev check): US$0.066 in 119 s; without it the flow costs Haiku US$0.060 plus at most US$0.005 for the 92 Jev host-act requests. Haiku: 53 requests (42 turns, 11 retries), 2.02 M prompt tokens of which 1.97 M from the cache (38 K written), 71 K output tokens (64 K reasoning), US$0.060 (OpenRouter `usage.cost`). Jev: 138 requests (92 host acts, 46 link types), 128 K input tokens, about US$0.005 (estimate at US$0.042 per million tokens; Jev returns no cost).

App implementation run (2026-11-09, `scripts/measure-links.ts` now calls the app code: `hostActs` in `jev.ts`, `linkTranscript` / `linkTurn` in `reply-links.ts`, `exchangeView`): Jev host acts 98.9% right (all 7 media questions found). Haiku: 55 requests (42 turns, 13 retries, no turn failed after its retry), 2.09 M prompt tokens of which 2.05 M from the cache (38 K written), 72 K output tokens (65 K reasoning), US$0.0615. Jev: 92 requests, 94 K input tokens, about US$0.004. Total US$0.066 in 118 s. Raw result: `test-results/measure-links-2026-11-08T18-23-39-674Z.json` (`--rescore` scores it again).

## 9. Discussion points: one request over the whole debate (2026 Taipei mayoral debate, TVBS / 三立)

Problem: a chain was every unit that the reply links connect. A reply often answers one thing and starts another, so one chain held several discussion points (the 松山機場 chain ended at AI 紅利 and at a new debate date; 營養午餐 was in three chains).

Flow: after the reply links, one request to Haiku 5.5 with the whole transcript (the lines of `linkTranscript`) and a prompt that asks for the discussion points: a title and the units that speak about that one concrete thing, from any section. A unit can be in several points. Checks: the unit exists; a host or media unit only when it is a question; two units and two speakers or more for each point. Code: `src/lib/server/discussion-points.ts`; `scripts/measure-points.ts` prints the points of a run. There is no gold file: the points were read.

Test data: run `46c98b66` (359 units, 267 candidate units, 7 moderator and media questions).

| Run | Points | Units in a point | Units in two points or more | Candidate units in no point | Time | Cost | Result |
|---|---|---|---|---|---|---|---|
| Prototype (2026-11-13; a unit in one point at most, no sub-question rule) | 22 | 162 | 0 | 105 | 82 s | US$0.012 | Each point is one thing. With `max_tokens` 16000 and no limit on reasoning the answer was cut (all 16000 tokens were reasoning); `max_tokens` 40000 with `reasoning.max_tokens` 12000 completed. |
| Prompt 1 (2026-11-14; a unit in each point it speaks about; one point for each sub-question of a host or media turn) | 27 | 158 | 7 | 114 | 69 s | US$0.011 | The media question about daily life was cut into 4 points (commute, childcare, elders and sport, leisure), with the question unit in all 4. 松山機場 and AI 紅利 are 2 points. The 都更 media question stayed one point of 20 units. |
| Prompt 2 (same day; the rule says that sub-questions under one theme are separate points, with a 都更 example) | 31 | 168 | 6 | 104 | 93 s | US$0.014 | The 都更 media question is cut into 4 points (speed and Tokyo, screening, disclosure, when owners disagree). This is the prompt in the app. |
| App run (「只重做回應分析」 on the run, prompt 2) | 32 | 134 | 6 | 137 | about 70 s for the point request | US$0.072 for the links and the points | The estimate on the page said about US$0.07. |

What is still wrong:
- The result changes from run to run (31 and 32 points, 168 and 134 units in a point with the same prompt). The model sends no temperature.
- Titles for the same thing change between runs.
- 2 of the 7 moderator and media questions are in no point (prompt 1 and 2).
- Long cross-examination turns can be one large point (for example 毒駕酒駕, 9 to 16 units).
- About 40% to 50% of the candidate units are in no point. Most are statements that nobody replied to, which is the rule, but nobody counted the wrong ones.

The user corrects these in the 討論點 tab of step 4 (checklist of points for each unit, title, 「這不是回應」).

## 10. Recheck of low-confidence Jev answers (2026 Taipei mayoral debate, TVBS / 三立)

2026-11-14. Only the reply passes were done again on the saved analysis (the Jev labels stayed), `LOW_CONFIDENCE` 50 %, `RECHECK_MODEL` Claude Haiku 5.5, whole transcript cached. Compared with the saved analysis from before.

| Pass | Answers | Below 50 % and asked | Changed by Haiku |
|---|---|---|---|
| Labels (5 fields) | 267 units, 1335 fields | 197 fields (150 units) | 100 fields: defense type 43, topic 25, target 18, category 9, speech act 5 |
| Answer judgments | 55 | 35 | 26 (answered or type of non-reply) |
| Follow-ups | 25 | 2 | 2 |

- Extra cost: US$0.037 (link cost US$0.072 → US$0.109).
- Defense type and target are the most changed fields. Most of their low confidences are on units where the field does not apply (`not_defense`, `none`), so many changes there are between "does not apply" values. Nobody checked them by hand.
- **The `s115` case is not fixed by this.** Jev gave its speech act `question` a confidence of 0.74, above the threshold, so it was not asked again. Only its topic was asked (the answer stayed `character`). The wrong "question" label was not low-confidence.
- The judgment of `s115` for 沈伯洋 was made again by Jev in this run (`none`, attacks the questioner, confidence 0.04), and Haiku changed the type to `political_point`.
- No accuracy was measured: there is no gold for these fields, only the counts of what changed.
