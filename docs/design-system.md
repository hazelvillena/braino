# Braino design system

Current implementation: **1.1.0**. `preview/` defines the interface for both the browser and the Mac app. AppKit supplies the window, menu bar item, shortcut and settings.

## Principles

**One shortcut. Start typing.** See [product intent](product.md) for the thinking.

1. **Small first.** Everything must work at 410×340. A larger window gets more room, not more controls.
2. **White for things, lemon for moments.** Tasks and goals stay white.
3. **Nothing extra.** No status messages on screen, no labels that repeat what is visible, no nested boxes.
4. **Direct.** Click the thing to change the thing. Every change can be undone.
5. **Opt in.** Goals, Done, categories and assistants stay out of sight until someone wants them.

## Colour

Every colour is a token in `styles.css`. Use tokens, never hex values, in new parts. The tests check contrast in light and dark.

| Token | Light / dark | Use |
| --- | --- | --- |
| `--lemon` | `#F5D928` | The active tab, a finished circle, a win, and the outline of what is open |
| `--soft` | `#F9EA8E` / `#5B521D` | The chosen time: Today, Tomorrow, a date |
| `--chosen` | `#191A17` / `#F1F0E8` | Every other choice, such as an icon, the pin or a switch |
| `--ink`, `--muted` | `#191A17`, `#62645A` / `#F1F0E8`, `#ADAFA2` | Words, and quieter words |
| `--paper` | `#F9F8F2` / `#1C1D1A` | The window. Keep `Sources/Braino/main.swift` in step |
| `--surface` | `#FFFFFF` / `#282A25` | Cards |
| `--fill`, `--edge` | | A key and the edge under it |

## Type and spacing

| Size | Use |
| --- | --- |
| 15 | The name |
| 14 | A list’s title when two are side by side |
| 13 | Tasks, goals, steps, notes |
| 12 | Tabs, quarters, days, counts, keys. Nothing is smaller |

Weight, not size, sets a goal (600) apart from its steps (500). The window has 20 px sides (16 when narrow), cards have 14 px inside and 8 px between them, and the add box has 18 px below it. Circles, goal rings, icons and the plus share one centre line, and all words start on another. The tests measure both.

## Parts

- **Keys** have a visible edge and go down when pressed. Quiet keys, like the pin, only show a surface when touched.
- **Tabs** have one lemon mark that slides. With three tabs each has its icon. With more, only the active one does.
- **Quarters** are plain words with a black underline, so they never compete with the tabs.
- **A task** has a circle, its words and at most one word on the right: what is due, its day, its category or who sent it, in that order. A goal’s step shows the goal’s icon instead, and its tooltip gives the name.
- **An open card** gets the lemon outline and a soft glow. A black outline means the keyboard is in charge.
- **A goal** has a ring that fills, an icon to choose, and a count such as 2/5 that gains a tick when full. Only its arrow closes it. Its name stays in view while its steps scroll.
- **The add box** is always there, dashed until used. Its plus turns into a circle as someone types, because those words become the task.

## Words

Short, warm and plain: “add something”, “All clear. Enjoy it.”, “This quarter is over. What next?”. Letting a goal go is as easy as finishing it, and never sounds like failure. No streaks, scores or guilt.

## Motion

Motion shows what happened, then gets out of the way.

- **Adding:** the row rises out of the add box with one spark, and the brain nods.
- **Finishing:** the circle fills, a line runs through the words, the row folds.
- **Going elsewhere:** the task flies to its tab, which gives a small jump.
- **A step done:** the ring fills and the count rolls over. **A goal done:** its ring turns to dots that fly into the brain.
- **Opening:** 170 ms, pushing neighbours down. Rows never overlap.

Typing never waits for an animation, and Undo works during one. With Reduce Motion on, everything happens at once.

## Keyboard and access

Every action works from the keyboard and has a spoken label. What happened is announced to screen readers, since it is not written on screen. Focus moves to the next row when one leaves, and never leaves a field someone is typing in. Esc closes one thing at a time, then hides the window.

## First launch

There is no tour. Someone new is asked for one task, then to press the shortcut, then whether Braino should open with the Mac. Each step can be skipped and is remembered. People who update never see it.

## Identity

The transparent pixel brain is the identity. Keep its silhouette and open spaces. `Assets/BrainoMark.png` is the original, and `scripts/BrandAssets.swift` makes the other sizes. Goal icons are from [Lucide](https://lucide.dev) ([license](../LICENSES/lucide.txt)).
