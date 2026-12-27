# Braino design system

Current implementation: **1.0.0**. The shared HTML, CSS and JavaScript in `preview/` define the interface in both the browser and the Mac app. Native AppKit code supplies the window, menu bar, global shortcut, text-editing menus and persistence. Earlier separate SwiftUI controls are no longer part of the app.

## Product principle

**One shortcut. Start typing.**

Braino aims to reduce the effort of capturing a small task. People already have tools; the design opportunity is making the way into this one short and predictable. Writing comes before organizing. See [product intent](product.md) for the positioning, scope and claims to use in the portfolio.

## Visual foundations

| Token | Value | Use |
| --- | --- | --- |
| Lemon | `--yellow` `#F5D928` | Selected pill, completion and other focused feedback, the same in both appearances |
| Carbon | `--ink` `#191A17` / `#F1F0E8` | Text, icons and scratch line |
| Canvas | `--paper` `#F9F8F2` / `#1C1D1A` | Window background. Keep `Sources/Braino.swift` in step |
| Surface | `--surface` `#FFFFFF` / `#282A25` | Tasks and weekly day cards |
| Muted | `--muted` `#62645A` / `#ADAFA2` | Supporting text and placeholders |
| Tint | `--tint` | Pale lemon behind counts, Today and first-launch cards |
| Danger | `--danger` | Overdue label and destructive text |
| Divider | `--line` | Quiet separation |
| Type | System sans: `-apple-system`, `BlinkMacSystemFont`, `Segoe UI`, sans-serif | Shared browser and desktop stack |
| Task radius | 14 px | Rounded task surfaces |
| Spacing | 4, 8, 12, 16, 24 px | Repeated rhythm |

Values are light / dark. Every colour in `styles.css` is a token, so new components must use tokens rather than hex values. Text on lemon always uses `--on-yellow`. The tests check contrast in both appearances.

The wordmark is the strongest text. Section headings are compact, approximately 19 px; planning-pill labels are approximately 11 px. No text is smaller than 11 px. Keep the top area short so tasks are visible when the shortcut opens the window. Avoid serif headings and decorative subtitles inside the app.

The supplied transparent pixel brain is the identity. Preserve its silhouette and open spaces; do not replace it with a solid fill. `Assets/BrainoMark.png` is the original source. The Dock and installer icon use a larger brain over a shaded lemon tile; header and menu-bar marks remain transparent. `scripts/BrandAssets.swift` generates these assets.

## Layout and controls

- **Left edges:** row circles and the add field’s plus start at 31px; all words start at 60px. The tests check this.
- **Right edges:** cards, the add field and the footer end together. A slim scrollbar has its own space in the window margin, so card width never changes.
- **Text:** 13px for tasks and capture, 12px for tabs, 11px for supporting text and never smaller.
- **Targets:** every control accepts clicks over at least 24×24px, even when it looks smaller.
- **Icon column:** the pin, the “…” buttons and the capture options share one centre line. Align what is drawn, not the box around it.
- **Height:** the list asks the window for up to 360px (440px with a panel open, 320px for This week), then fits the height it gets. The smallest window is 410×340. After a click the window glides to its new height in 200 ms; from the keyboard it is instant. A window someone resizes keeps its height until the content changes.
- **Footer:** always at the bottom of the window. Messages and Undo replace the tagline, so nothing moves when they appear.
- **More below:** a soft fade at the bottom of a list means it scrolls.

## Keyboard

Up and Down move through tasks, including from the add field. Space completes, Return edits the title, Delete removes, Command–Z undoes. Focus moves to the next task after one leaves, and never leaves a field someone is typing in.

## First launch

There is no tour. Someone with no saved tasks sees three steps inside the normal window, each skippable and remembered if they quit:

1. **Capture:** the empty state asks “What’s on your mind?”
2. **Shortcut:** a card asks them to press it. Bringing Braino back completes the step, so they learn by doing. “Use another shortcut” opens Settings.
3. **Login:** offer to open Braino when the Mac starts.

People updating from an earlier version never see it.

## Capture and focus

The input reads “add something” inside a soft dashed container. Return saves and leaves capture ready for another task. The footer reads “Log your to-dos.”

Capture also reads a day at the end of the text and a #category anywhere in it. Always preview what was understood before saving and offer “Keep as text”. The category filter stays hidden until a category exists.

A title is sufficient. Due date and category controls start collapsed; opening them should be a choice, not a required step. Due dates begin unset. Category defaults to none unless a category filter supplies the capture context.

Control–Space shows and focuses the Mac app from the background. Pressing it again while the window is active hides it. Escape closes whatever is open first, then hides the window. Returning by any route other than the shortcut keeps an edit in progress. A category or due date chosen for capture applies to one task only. Delayed focus callbacks must never reopen a hidden window. In This week, capture focus goes to today's inline field, expanding its day card if needed. The browser shortcut only focuses capture within the page.

## Planning and metadata

- **Today:** tasks planned for today and earlier. Tasks do not silently disappear at midnight.
- **This week:** Monday–Sunday in local time, with a white collapsible card and inline capture for every day, including empty days. Entering the view initially scrolls Today to the top; earlier days remain above it. Today is not a sticky header.
- **Later:** a card after Sunday in This week, shown only when tasks are planned beyond this week.
- **Someday:** tasks without a planned day.
- **Move to:** the first row of the three-dot panel: Today, Tomorrow, Next week (Monday) or Someday. One tap applies it and offers Undo. “Pick a day” covers everything else.
- **Due date:** separate from planning placement. Setting one never changes the plan. Once due, the task also appears in Today with “Due today” or a quiet Overdue label.
- **Categories:** optional names, with All, Uncategorized and named filters. The custom category menu includes New category…; named categories persist even when empty. Creating one never changes the filter. Edit categories… renames, merges or deletes; tasks are always kept.
- **Completed:** absent until at least one task is completed. It opens with Past week selected and honors the category filter. Reopen a task using its check.

Completed ranges use local calendar dates: Past day is today; Past week is today plus six previous dates; Past month is today plus 29 previous dates. Custom dates are inclusive. Legacy completions without timestamps appear in All time; do not invent completion dates.

The category trigger sits immediately before the task count and reads “All” when unfiltered. Open tasks display only explicitly assigned due dates and categories, not logging-date records.

## Window and list density

The desktop starts at its minimum width of 410 points. Its height fits content within screen limits. Capture remains reachable outside the main task scroll region.

The weekly list has its own scroll area, capped at `min(48vh, 370px)` in the shared CSS. Day cards start expanded and can be collapsed independently. The same shared layout runs in WKWebView; there is no separate native weekly layout to maintain.

Task cards must not shrink inside the flex list. Opening a structured task editor releases the ordinary task-list height cap so Save/Cancel and padding remain reachable.

## Editing, ordering and recovery

Titles and expanded notes edit directly in place and persist as typed. There is no separate Edit note link. The icon-only note chevron sits immediately before the ellipsis. The three-dot panel shows only the move choices and four quiet links: Pick a day, Note, Due date and Category. One detail opens at a time and saves as it changes, so there is no Save or Cancel. Only one task’s panel is open at once; Escape closes it.

A small grip before the check appears on hover or focus. Pointer capture supports dragging in both browser and WebKit. A lifted task preview follows the pointer; a full yellow destination gap opens while neighbors slide aside. The task settles into its final position on release. Edge scrolling supports long lists. Empty or collapsed weekly days accept a drop and open after a successful move. Escape cancels.

Order persists in the task array. Cross-day moves change the planning day, not the due date. Category-filtered moves preserve unrelated tasks and metadata. Completed history remains ordered by completion date. Keyboard alternative: focus the grip, then Option–Up/Down within the current list or day.

Delete appears on hover or keyboard focus. Completion, deletion, moving and category changes share the latest-action on-screen Undo slot. Its label names the action it reverses. Move Undo restores the prior order and planning day while preserving later text edits and newly captured tasks.

## Motion

Motion should clarify what changed without delaying capture or creating another step.

- **Planning:** one continuous sliding yellow highlight, with a separate short content fade/settle. Preserve the highlight element through rerenders.
- **Notes and day cards:** animate expansion downward and reverse on collapse; collapsed content remains inaccessible to keyboard and screen readers.
- **Completion:** immediate yellow check and settling feedback, a line that runs through the words across every wrapped line, then the row fades, the gap closes and the task joins history at approximately 480 ms. Ticking several at once never restarts an animation. Retain Undo.
- **Ordering:** show the destination before release, slide neighbors into place, then settle and briefly highlight the dropped task.
- **Three-dot panel:** unfolds in 180 ms.
- **Delete:** the row fades in 150 ms while its neighbors close the gap.
- **Move:** a task leaving the view flies to its new tab, which pulses once.
- **Clearing Today:** the brain gathers from its pixels.
- **Switching views:** the view slides in from the side of its tab while the window glides to its new height. Nothing else changes size at the same time.
- **Undo:** what comes back fades into the space its neighbours make.
- **Press:** controls shrink slightly while held.
- **Duration:** everything stays under 300 ms except completion, the glow after dropping a task, and gathering the brain.
- **Keyboard:** Return, the global shortcut and keyboard-pressed buttons are instant. Only clicks unfold, fade or fly.
- **Reduced motion:** respect OS preferences; the browser also offers a Reduce motion control. Keep static state feedback understandable without movement.

Portfolio animation can use a more expressive keypress, spring and tuck-away to explain the interaction. Label it as a motion illustration; do not imply that a staged animation is a native-app recording. Gallery covers remain graphics without wordmarks, taglines or interface chrome.

## Voice and validation

Prefer practical language about capture and access. Avoid framing users as lacking places to write, or implying that all existing tools are too formal. Aim for low friction; do not claim it is frictionless for everyone.

Subjective satisfaction and reduced interruption are design hypotheses. Do not claim a completion animation releases dopamine or universally “scratches the brain.” Validate by observing first capture, repeated use, keyboard navigation and reduced motion.

Further reading retained from the original design exploration:

- [NN/g: The Role of Animation and Motion in UX](https://www.nngroup.com/articles/animation-purpose-ux/)
- [NN/g: Executing UX Animations](https://www.nngroup.com/articles/animation-duration/)
- [Deci & Ryan: The What and Why of Goal Pursuits](https://selfdeterminationtheory.org/SDT/documents/2000_DeciRyan_PIWhatWhy.pdf)
- [W3C: Understanding Animation from Interactions](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions)
