## MODIFIED Requirements

### Requirement: The style is low contrast and stays readable
The app SHALL use greyed whites and blacks, desaturated colors and one system font stack. Body text SHALL have a contrast ratio of at least 4.5:1 with its background, and large text and controls at least 3:1. The four sentence categories SHALL stay different from each other without relying on color alone, by a text label or mark. Every control SHALL show a visible focus ring, and the pages SHALL work at a width of 375 px without sideways scrolling of the page.

The focus ring SHALL be a 2 px line in the focus colour. The focus colour SHALL have a contrast of at least 3:1 with the page background, the card background and the hover tint, in light mode and in dark mode. The ring SHALL show for keyboard focus. It SHALL NOT show after a mouse click. This SHALL also apply to the clickable text that is not a button: the units of the explore page and the lines of the transcript. A tint SHALL NOT be the only mark of keyboard focus.

#### Scenario: Text contrast
- **WHEN** the text and background colors of the pages are checked
- **THEN** body text is at least 4.5:1 and large text at least 3:1

#### Scenario: Categories
- **WHEN** a sentence of each category is shown
- **THEN** each has its category name or mark in addition to its color

#### Scenario: Keyboard focus
- **WHEN** the user moves through the controls with the keyboard
- **THEN** each control shows a visible focus ring

#### Scenario: Keyboard focus on reading text in dark mode
- **WHEN** in dark mode the user presses Tab to move to the next unit of the explore article
- **THEN** that unit shows a 2 px ring in the focus colour, which is clearly different from the background

#### Scenario: No ring after a mouse click
- **WHEN** the user clicks a unit of the explore article with the mouse
- **THEN** the unit shows no focus ring

#### Scenario: Narrow screen
- **WHEN** the page is shown at a width of 375 px
- **THEN** the page does not scroll sideways
