# Spec Delta

## MODIFIED Requirements

### Requirement: Names and counts in tables do not break
In every table of the app, a candidate name SHALL NOT break inside the name, and a count SHALL stay on the same line as the last word of its label. The attack matrix SHALL fit in 358 px (a 390 px window with its margins) without a sideways scroll.

#### Scenario: Names and counts
- **WHEN** the attack matrix is shown in a window 390 px wide
- **THEN** no candidate name breaks, and the table does not scroll sideways

### Requirement: The results of step 4 are in three tabs
Below the card of the sentence classification step and its notices, the results SHALL be in three tabs in this order: 統計, 單位 and 討論點. Only the selected tab SHALL show its content. 統計 SHALL be selected when the step opens, unless the address names a tab. The 討論點 tab SHALL show the number of points. The tabs SHALL work with the arrow keys, and the selected tab SHALL be in the address so that a reload keeps it.

#### Scenario: Open
- **WHEN** the user opens step 4 of a run with labels
- **THEN** the 統計 tab is selected and shows the section filter with the composition, and the attack matrix and panel, and no exchanges table

#### Scenario: Units
- **WHEN** the user selects 單位
- **THEN** the low-confidence notice (when some units are below the threshold) and the unit list show, and the statistics do not

#### Scenario: Link to a tab
- **WHEN** the user opens the address of step 4 with the 討論點 tab
- **THEN** the 討論點 tab is selected

#### Scenario: Keyboard
- **WHEN** the focus is on the 統計 tab and the user presses the right arrow key
- **THEN** the 單位 tab is selected and has the focus

### Requirement: The analysis card offers to redo only the reply analysis
When an analysis has a label for every candidate unit and no job runs, the card of the sentence classification step SHALL show the button 「只重做交鋒分析」 with a line that gives the estimate of the exchange pass when an exchange model is used. The button SHALL start the reply passes with no confirmation, because no later result is removed. It SHALL be disabled when the analysis cannot start.

#### Scenario: Done analysis
- **WHEN** the analysis is done
- **THEN** the card shows 「下一步」, 「重新分析」 and 「只重做交鋒分析」, and a line 「只重做交鋒分析粗估約 …」

#### Scenario: Running
- **WHEN** the reply passes run
- **THEN** the card shows the progress and 「取消」, and no 「只重做交鋒分析」

## REMOVED Requirements

### Requirement: The results show the exchanges as a table
**Reason**: The table counted the answer verdicts, and the analysis no longer makes them.
**Migration**: None. The 討論點 tab shows who replied to whom.
