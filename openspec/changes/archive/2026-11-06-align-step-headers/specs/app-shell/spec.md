# Spec Delta

## ADDED Requirements

### Requirement: Every step starts with the same header
Under the step banner, the view of every step SHALL start with the video title, then the step name as the page heading, then one card. The card SHALL hold one or two lines about the step, the step's notices and errors, and all the buttons of the step. No step SHALL show its buttons anywhere else on the page.

#### Scenario: Same order on every step
- **WHEN** the user opens any of the five steps of a saved run
- **THEN** the page shows, from the top, the video title, the step name and one card with the step's lines and buttons

#### Scenario: Lines before and after
- **WHEN** the unit step has turns that are not cut yet
- **THEN** its card says how many turns there are and gives the estimate for the turns not cut; when all are cut, it says how many units came out

#### Scenario: Estimate for a paid model
- **WHEN** a step calls a paid model and its model is the default Claude Haiku 5.5
- **THEN** the card gives a rough token count and a rough cost in US dollars, and with another model only the token count

#### Scenario: Speaker step
- **WHEN** the user opens the speaker step
- **THEN** its card shows the turn points, the turns and the turn model estimate, and the unknown speakers if there are any; it shows no classification estimate ("候選人發言共 …") and no model note, and the page has no footer under the transcript

### Requirement: Every step has the same four buttons
Each step SHALL offer a start button, a cancel button, a next button and a redo button, shown by the step's state, with these labels: 影片來源 開始轉錄 / 取消 / 下一步 / 重新轉錄; 發言者分段 開始建議 / 取消 / 下一步 / 重新建議; 切分單位 開始切分 / 取消 / 下一步 / 切分變動的 N 輪 and 全部重新切分; 逐句分類 開始分析 / 取消 / 下一步 / 重新分析; 政見摘要 產生結論 / 取消 / 重新產生 (no next button). The next button SHALL read only "下一步".

#### Scenario: Not started
- **WHEN** a step has not run
- **THEN** its card shows the start button and no next or redo button

#### Scenario: Running
- **WHEN** a step is running
- **THEN** its card shows the progress and "取消", and no start, next or redo button

#### Scenario: Stopped part way
- **WHEN** the analysis or the summary stopped with some results saved
- **THEN** the start button continues and does only the missing part, and the redo button does the whole step again

#### Scenario: Done
- **WHEN** a step is done and a later step exists
- **THEN** its card shows "下一步" as the main button and the redo button, and "下一步" opens the next step

#### Scenario: Redo asks first
- **WHEN** the user presses the redo button of a step whose later steps have results
- **THEN** a confirmation is shown before anything is cleared

#### Scenario: Cancel the speaker suggestions
- **WHEN** the user presses "取消" while the speaker suggestions run
- **THEN** the request stops and no marks change

#### Scenario: Speaker step runs only the turn model again
- **WHEN** the user presses "重新建議" in the speaker step
- **THEN** only the turn model runs, giving the speaker and the kind of each turn; the turn points the user placed and the kinds the user chose stay, the candidates are not found again, and no turn point is placed except from the voice changes of the transcription

#### Scenario: Unit step redo choices
- **WHEN** the unit step is done and 5 turns changed in the speaker step
- **THEN** its card shows "下一步", "切分變動的 5 輪" and "全部重新切分"; the first cuts only those 5 turns, and the second discards all units and cuts every turn after the redo confirmation

#### Scenario: Nothing changed
- **WHEN** the unit step is done and no turn changed
- **THEN** "切分變動的 N 輪" is not shown, and "全部重新切分" is

### Requirement: The speaker step is named speakers and sections
The second step SHALL be named "講者與段落" (speakers and sections) in the banner, the page title, the home page steps and every message.

#### Scenario: Label
- **WHEN** any page shows the name of the second step
- **THEN** the name is "講者與段落" and the name "發言者分段" appears nowhere

### Requirement: A done step is done again from its own card
The step banner SHALL NOT show a redo action. A step SHALL be done again only from the redo button in its own card (重新轉錄, 重新建議, 全部重新切分, 重新分析, 重新產生). Redo SHALL use the rules of the step: later steps are reset when an earlier step is done again, and the user SHALL confirm first when a later step is done, or when the step sends the audio to an outside service (video source).

#### Scenario: No redo in the banner
- **WHEN** the user opens a run where every step is done
- **THEN** the banner shows the five steps and their states and no redo button

#### Scenario: Redo with later steps done
- **WHEN** the user presses 重新分析 and the summary is done
- **THEN** the app asks the user to confirm that the summary will be reset, and starts only after the user confirms

#### Scenario: Redo of the video source
- **WHEN** the user presses 重新轉錄
- **THEN** the app asks the user to confirm that the audio is sent again to the speech service, and starts only after the user confirms

#### Scenario: Redo without later results
- **WHEN** the user presses 重新產生 on the policy summary
- **THEN** the summary starts again with no further question

## MODIFIED Requirements

### Requirement: Only cancel is offered while the analysis runs
While the analysis of a run is running, the sentence classification view SHALL show the cancel button and SHALL NOT show the start button. The start button SHALL be shown again when the analysis stops. When the analysis is done, the view SHALL show "下一步" as the main button and "重新分析".

#### Scenario: Running
- **WHEN** the analysis is running
- **THEN** the cancel button is shown and the start button is not

#### Scenario: Stopped
- **WHEN** the analysis is cancelled or failed
- **THEN** the start button is shown again

#### Scenario: Done
- **WHEN** the analysis is done
- **THEN** the card shows "下一步", "重新分析", and the download and publish buttons

## REMOVED Requirements

### Requirement: The speaker step is named speaker segmentation
**Reason**: The turn points now come from the speaker diarization of step 1, so the second step no longer cuts anything; it sets the speaker and the section kind of each turn. It is renamed "講者與段落" (speakers and sections).
**Migration**: None.

### Requirement: A done step can be done again from the banner
**Reason**: Every step's card now has its own redo button, so the banner's 重做 was a second copy. The redo rules move to "A done step is done again from its own card".
**Migration**: None.
