## REMOVED Requirements

### Requirement: Runs saved before this source form still open
**Reason**: AGENT.md: no compatibility code for old runs. Runs made from captions or the local speech model, and their old analyses, are not kept working.
**Migration**: Make a new run of the video through the source form. The pasted and sample sources of the API stay (`PUT /api/runs/:id/transcript`).
