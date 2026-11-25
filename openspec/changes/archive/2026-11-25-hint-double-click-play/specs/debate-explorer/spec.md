## MODIFIED Requirements

### Requirement: The panel has a video tab
When the run has a YouTube video, the panel SHALL have a fifth tab 「影片」 after 結論, with the video, a 跟隨 button and, next to the button, the muted hint 「連點兩下句子開始播放影片」. The panel SHALL still open on 發言組成. When the user changes to another tab, the video SHALL be hidden and SHALL keep playing. When the run has no video, the panel SHALL have no 影片 tab.

When the YouTube player cannot load, the 影片 tab SHALL show the plain embed of the video and a note that the video does not follow the text, and no 跟隨 button and no hint. The rest of the page SHALL work.

#### Scenario: Video tab
- **WHEN** the user opens the explore page of a run with a video and chooses 影片
- **THEN** the panel shows the video, the 跟隨 button and the hint 「連點兩下句子開始播放影片」

#### Scenario: Another tab keeps playing
- **WHEN** the video plays and the user changes to 回應鏈
- **THEN** the video is hidden and keeps playing

#### Scenario: Run without a video
- **WHEN** the user opens the explore page of a run that has no video
- **THEN** the panel has the four tabs and no 影片 tab

#### Scenario: Player does not load
- **WHEN** the YouTube player script fails to load
- **THEN** the 影片 tab shows the plain embed and says that the video does not follow the text

### Requirement: A double click on a unit plays the video from it
A double click on a unit on the canvas, in every tab, or on a unit in a list of the panel SHALL play the video from the start of that unit and SHALL NOT select text. On a touch screen, two taps on the same unit within 350 ms SHALL count as a double click, also in a browser that does not send a double click for a double tap; the video SHALL start once, not twice. A single click SHALL do only what it does now: in 回應鏈 it selects the chain of the unit, a click in a panel list moves the canvas to the unit, and in the other modes a click on the canvas does nothing to the video. The previous and next buttons, a change of tab, a matrix cell and an idea SHALL NOT move the video.

#### Scenario: Single click on the canvas
- **WHEN** in the 發言組成 mode the user clicks a unit once
- **THEN** the video does not move

#### Scenario: Double click on the canvas
- **WHEN** the user double-clicks a unit that starts at 12:34
- **THEN** the video plays from 12:34 and no text is selected

#### Scenario: Single click on a chain unit
- **WHEN** in the 回應鏈 mode the user clicks a unit of a chain once
- **THEN** the chain is selected and the video does not move

#### Scenario: Panel list
- **WHEN** a chain is selected and the user clicks its third unit in the panel once, then double-clicks it
- **THEN** the first click moves the canvas to the unit, and the double click plays the video from its start

#### Scenario: Paging does not move the video
- **WHEN** the user presses the next button of a chain, an attack or a source unit
- **THEN** the video does not move

#### Scenario: Double tap on a phone
- **WHEN** on a touch screen the user taps a unit twice within 350 ms
- **THEN** the video plays once from the start of the unit

#### Scenario: Two slow taps
- **WHEN** on a touch screen the user taps a unit, waits half a second and taps it again
- **THEN** the video does not move

### Requirement: A hover card shows the classification of a unit
When the pointer rests on a unit of a candidate for 1 second, a floating card SHALL appear next to the unit. The card SHALL show the speaker and the time of the unit, the category (類別) and the topic (主題), each with the confidence of the model as a percentage. The card SHALL show only the results of the classification of the unit. It SHALL NOT show results of the reply, answer or follow-up calls. When the recheck model chose the category or the topic again (see `confidence-recheck`) and the value changed, the card SHALL show the line 「Haiku 重選，Jev：」 with the value and the confidence of Jev. When the run has a video that the page can play, the card SHALL end with the muted hint 「連點兩下從這句開始放影片」; without a video, or when the player cannot load, it SHALL NOT show the hint.

#### Scenario: Rest on a unit
- **WHEN** the pointer stays on a candidate's attack unit about policy for 1 second
- **THEN** a card next to the unit shows the speaker, the time, 類別 攻擊 with its confidence and 主題 政策 with its confidence

#### Scenario: Short hover
- **WHEN** the pointer moves over a unit and leaves it before 1 second
- **THEN** no card appears

#### Scenario: A rechecked category
- **WHEN** Jev chose 防禦 with 42 %, the recheck model chose 攻擊, and the pointer rests on the unit for 1 second
- **THEN** the card shows 類別 攻擊 and the line 「Haiku 重選，Jev：防禦 42%」

#### Scenario: Play hint
- **WHEN** the run has a video and the pointer rests on a unit for 1 second
- **THEN** the card ends with 「連點兩下從這句開始放影片」

#### Scenario: No video
- **WHEN** the run has no video and the pointer rests on a unit for 1 second
- **THEN** the card has no play hint
