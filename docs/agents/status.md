# Known gaps and roadmap

## Known gaps and untested parts

- The real Jev call path and the YouTube fetch path were written against documentation but were
  **never run** in the original build environment (no network access to those hosts). The first
  real run may surface field-name or caption-format issues. Check the server console.
- Transcription errors degrade classification and nothing is corrected afterwards. Model comparisons and measurements are in `experiment.md`.
- The macOS paths (yt-dlp/ffmpeg download and run) have not been run by the maintainer.
- The page phase was compared with the old page on the same data (`openspec/changes/archive/*rewrite-in-sveltekit/compare-old-app.md`).

## Roadmap the owner has discussed

1. (policy part done) The policy summary of each candidate is the fifth step (`summary`). Still open: a summary of the criticisms each candidate received and their responses (grouped by candidate × category). Jev cannot write this.
2. (done) Cloud transcription with punctuation-based sentence units.
3. Comparing the same candidate across multiple debates (from exported JSON).
4. Possibly making it public. If so: publish the classification criteria and a human-checked
   accuracy sample, because political tools get accused of bias.
