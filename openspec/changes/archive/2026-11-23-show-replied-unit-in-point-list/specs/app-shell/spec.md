# Spec Delta

## ADDED Requirements

### Requirement: Every page has the same frame
The site header and the content of every page (the home page, the settings page, each step of a run, and the pages of the public site) SHALL use one frame: 1,200 px wide at most, with a padding of 16 px on each side, so the content is 1,168 px wide at most. The content of the 統計, 單位 and 討論點 tabs of step 4 SHALL have the width and the left edge of the frame, so that a change of tab or of step does not change the frame. A part that has a smaller width of its own (the home hero, the home form, an intro line) SHALL keep it. The explore page SHALL fill the window and has no frame.

#### Scenario: Change the tab
- **WHEN** the window is 1440 px wide and the user selects 統計, then 單位, then 討論點
- **THEN** the content of each tab is 1,168 px wide and starts at the same left position

#### Scenario: The step card
- **WHEN** the window is 1440 px wide
- **THEN** the card of the sentence classification step and the header start at the same left position as the tabs, and the card is 1,168 px wide

#### Scenario: A narrow window
- **WHEN** the window is 390 px wide
- **THEN** the content stops 16 px from each edge of the window and the page does not scroll sideways
