# Spec Delta

## MODIFIED Requirements

### Requirement: The pages show what the design shows
The home page, the new analysis page, speaker segmentation and sentence classification (with its results and its publish control) SHALL show the parts of the reviewed design and no other permanent parts. The sentence list SHALL NOT have topic, target and defense-type columns, and the results SHALL NOT show a candidate profile or a video.

#### Scenario: Home page
- **WHEN** the user opens `/`
- **THEN** the form, the four steps, the run tiles and a note on where results are kept and what is sent to OpenRouter are shown, and nothing else

#### Scenario: Results on the sentence classification page
- **WHEN** the user opens the sentence classification view of a run with labels
- **THEN** the parts are in this order: the controls, the download buttons and the publish control, the low-confidence notice (only when some sentences are below the threshold), composition, attack matrix and panel, sentence list

#### Scenario: Sentence list
- **WHEN** the sentence list is shown
- **THEN** it has the columns time, speaker, sentence, category and confidence, shows 20 sentences at first, and "show more" adds the next 20

#### Scenario: Low-confidence notice
- **WHEN** the user presses "only these N sentences" in the notice
- **THEN** the sentence list is filtered to the sentences below the threshold and scrolled into view
