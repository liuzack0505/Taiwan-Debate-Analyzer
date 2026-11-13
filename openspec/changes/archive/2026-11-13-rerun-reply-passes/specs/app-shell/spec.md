## ADDED Requirements

### Requirement: The analysis card offers to redo only the reply analysis
When a version 4 analysis has a label for every candidate unit and no job runs, the card of the sentence classification step SHALL show the button 「只重做回應分析」 with a line that gives its estimate (Jev for the reply passes, and the reply links when a link model is used). The button SHALL start the reply passes with no confirmation, because no later result is removed. It SHALL be disabled when the analysis cannot start.

#### Scenario: Done analysis
- **WHEN** the analysis is done
- **THEN** the card shows 「下一步」, 「重新分析」 and 「只重做回應分析」, and a line 「只重做回應分析粗估約 …」

#### Scenario: Running
- **WHEN** the reply passes run
- **THEN** the card shows the progress and 「取消」, and no 「只重做回應分析」

### Requirement: The card says which part of the analysis stopped
When the analysis stopped after every candidate unit had a label, the card SHALL say that the reply analysis stopped, not the classification, and 「開始分析」 SHALL continue only the missing reply parts.

#### Scenario: Stopped in the reply passes
- **WHEN** the user cancelled the reply passes
- **THEN** the card says 「回應分析中斷」, and the results still show every label
