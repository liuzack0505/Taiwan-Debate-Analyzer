# Spec Delta

## ADDED Requirements

### Requirement: The results of step 4 are in three tabs
Below the card of the sentence classification step and its notices, the results SHALL be in three tabs in this order: 統計, 單位 and 討論點. Only the selected tab SHALL show its content. 統計 SHALL be selected when the step opens, unless the address names a tab. The 討論點 tab SHALL show the number of points. The tabs SHALL work with the arrow keys, and the selected tab SHALL be in the address so that a reload keeps it.

#### Scenario: Open
- **WHEN** the user opens step 4 of a run with labels
- **THEN** the 統計 tab is selected and shows the section filter with the composition, the attack matrix and panel, and the exchanges

#### Scenario: Units
- **WHEN** the user selects 單位
- **THEN** the low-confidence notice (when some units are below the threshold) and the unit list show, and the statistics do not

#### Scenario: Link to a tab
- **WHEN** the user opens the address of step 4 with the 討論點 tab
- **THEN** the 討論點 tab is selected

#### Scenario: Keyboard
- **WHEN** the focus is on the 統計 tab and the user presses the right arrow key
- **THEN** the 單位 tab is selected and has the focus

## MODIFIED Requirements

### Requirement: The pages show what the design shows
The home page, the new analysis page, speaker segmentation and sentence classification (with its results and its publish control) SHALL show the parts of the reviewed design and no other permanent parts. The results SHALL NOT show a candidate profile or a video.

#### Scenario: Home page
- **WHEN** the user opens `/`
- **THEN** the form, the four steps, the run tiles and a note on where results are kept and what is sent to OpenRouter are shown, and nothing else

#### Scenario: Results on the sentence classification page
- **WHEN** the user opens the sentence classification view of a run with labels
- **THEN** the parts are in this order: the controls, the download buttons and the publish control, the notices, and the three tabs 統計, 單位 and 討論點 with the content of the selected tab

#### Scenario: Sentence list
- **WHEN** the unit list is shown
- **THEN** it has the columns time, speaker, unit text, category, detail, speech act and confidence, shows 20 units at first, and "show more" adds the next 20

#### Scenario: Low-confidence notice
- **WHEN** the user presses "only these N units" in the notice
- **THEN** the 單位 tab is selected, and the unit list is filtered to the units below the threshold and scrolled into view
