## ADDED Requirements

### Requirement: The panel has a video tab
When the run has a YouTube video, the panel SHALL have a fifth tab 「影片」 after 結論, with the video and a 跟隨 button. The panel SHALL still open on 發言組成. When the user changes to another tab, the video SHALL be hidden and SHALL keep playing. When the run has no video, the panel SHALL have no 影片 tab.

When the YouTube player cannot load, the 影片 tab SHALL show the plain embed of the video and a note that the video does not follow the text, and no 跟隨 button. The rest of the page SHALL work.

#### Scenario: Video tab
- **WHEN** the user opens the explore page of a run with a video and chooses 影片
- **THEN** the panel shows the video and the 跟隨 button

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
A double click on a unit on the canvas, in every tab, or on a unit in a list of the panel SHALL play the video from the start of that unit and SHALL NOT select text. A single click SHALL do only what it does now: in 回應鏈 it selects the chain of the unit, a click in a panel list moves the canvas to the unit, and in the other modes a click on the canvas does nothing to the video. The previous and next buttons, a change of tab, a matrix cell and an idea SHALL NOT move the video.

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

### Requirement: The playing unit is marked
While the video plays, the unit at the current time of the video SHALL be marked on the canvas and on the mini-map. Between two units, the last unit that started SHALL be marked. The mark SHALL be different from the highlight of the current mode and SHALL stay with it.

#### Scenario: Mark between units
- **WHEN** the video time is after the end of one unit and before the start of the next
- **THEN** the unit that started last is marked

### Requirement: The canvas can follow the video
When 跟隨 is on, the canvas SHALL move so that the playing unit stays in view when it changes. 跟隨 SHALL be on when the page opens. Pan, zoom, 全部顯示, a click on the mini-map and a move of the canvas from the panel SHALL turn it off. The 跟隨 button and a double click on a unit SHALL turn it on again. The page SHALL NOT show the time of the video outside the player.

#### Scenario: Follow the video
- **WHEN** 跟隨 is on and the video moves into the next unit, which is out of view
- **THEN** that unit is marked and the canvas moves to it

#### Scenario: Pan turns follow off
- **WHEN** the user drags the canvas while the video plays
- **THEN** 跟隨 is off, the playing unit is still marked, and the canvas does not move when the playing unit changes

#### Scenario: Turn follow on again
- **WHEN** 跟隨 is off and the user presses 跟隨
- **THEN** the canvas moves to the playing unit and follows it again

### Requirement: A move to a unit centres the transcript column
When the canvas moves to a unit because of the panel or because of 跟隨, the canvas SHALL zoom so that the width of the transcript column fits the space between the right edge of the panel and the left edge of the mini-map, with the same margin on both sides, and SHALL put the column in the middle of that space. The unit SHALL be at the middle of the height of the canvas.

#### Scenario: Click a unit in the panel
- **WHEN** the user clicks a unit in the list of a chain
- **THEN** the transcript column is centred between the panel and the mini-map, it fills that space except for the margins, and the unit is at the middle of the height

#### Scenario: Different window widths
- **WHEN** the same click is made in a wide window and in a narrower window
- **THEN** the zoom is larger in the wide window, and in both the column is centred between the panel and the mini-map

## MODIFIED Requirements

### Requirement: The chain card folds up
The panel SHALL have a button that folds it up to its header. The folded header SHALL keep the tabs, and in the 回應鏈 mode it SHALL also keep the position and the previous and next buttons. The panel SHALL have a button that unfolds it again. The folded panel SHALL stay at the top left.

Folding the panel SHALL pause the video. Unfolding the panel SHALL keep the video at the time where it was paused. It SHALL NOT start to play again by itself.

#### Scenario: Fold and unfold
- **WHEN** the user folds the panel, presses the next button and unfolds the panel
- **THEN** the panel shows only its header while it is folded, and after the user unfolds it, it shows the next chain

#### Scenario: Fold pauses the video
- **WHEN** the video plays at 05:00 and the user folds the panel, then unfolds it
- **THEN** the video is paused while the panel is folded, and after the unfold it is at 05:00 and is paused

### Requirement: The transcript is laid out as an article
The canvas SHALL show the whole transcript as one centered column of paragraphs in time order, like an article. The article SHALL be the only content on the canvas.

Each paragraph SHALL be one turn: consecutive units of the same speaker. A paragraph SHALL start with the name of the speaker, in the colour of the speaker, and the time of its first unit. When the sections are known, a heading SHALL mark the start of each section (申論, 提問, 交叉詰問).

Each unit SHALL be a piece of text in its paragraph and SHALL start on a new line. It SHALL have the colour of its category, with the changes of the user, and it SHALL be clickable. Units of the moderator and of other speakers SHALL have no category colour.

#### Scenario: Paragraphs follow the turns
- **WHEN** a candidate speaks three units and then the moderator speaks
- **THEN** the three units are one paragraph under the name of the candidate, and the moderator starts a new paragraph

#### Scenario: One unit per line
- **WHEN** a paragraph has three units
- **THEN** each unit starts on its own line, one under the other

#### Scenario: Only the transcript is on the canvas
- **WHEN** the user opens the explore page of a run with statistics, exchanges and a conclusion
- **THEN** the canvas shows only the article, and the statistics, the exchanges and the conclusion are in the panel

### Requirement: A conclusion idea links to its source units
In the 結論 mode, the panel SHALL show the conclusion (policy summary). It SHALL have a 「‹ candidate ›」 row and, under it, a 「‹ direction ›」 row for the directions (政見方向) of that candidate, with the position of the direction (for example 「2 / 3」). A change of candidate SHALL show the first direction of that candidate. The panel SHALL show the ideas of the selected direction, each with the number of its source units. When the run has no conclusion, the panel SHALL tell the user that the conclusion has not been made.

A click on an idea SHALL select it, and these things SHALL occur:
- Its source units are highlighted, and the other text fades. No lines are drawn.
- The canvas moves to the first source unit.
- The panel shows the idea and the list of its source units, with a 「‹ 第 i / n 句 ›」 row for the source units and a button to go back to the ideas. A click on a unit in the list moves the canvas to that unit.

Cancel (the button or Escape) SHALL clear the idea and return the panel to the list of ideas. It SHALL NOT move the canvas: the canvas stays at the last source unit the user looked at. A source unit that is no longer in the transcript SHALL not be shown.

#### Scenario: Switch the candidate and the direction
- **WHEN** the 結論 mode shows the last direction of the first candidate and the user presses the next direction button, then the previous candidate button
- **THEN** the panel shows the first direction of the first candidate, and then the first direction of the last candidate

#### Scenario: Idea with two sources
- **WHEN** the user selects a candidate and a direction, and clicks an idea that comes from two units
- **THEN** both units are highlighted, and the next button moves the canvas from the first unit to the second unit

#### Scenario: Cancel goes back to the conclusion
- **WHEN** the user clicks an idea, goes to its second source unit and presses cancel
- **THEN** the highlight is gone, the panel shows the ideas again, and the canvas stays at the second source unit

