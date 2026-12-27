# Portfolio and media kit

**One shortcut. Start typing.**

Open [index.html](index.html) to see the whole kit as a finished project page. Copy its order, or take single files from [assets](assets).

People already have places to keep tasks. Braino explores a shorter way in: a global shortcut, a small window and optional details. Describe the aim as reducing friction, not as being frictionless for everyone.

## Files

Each image comes as `-wide` (2880 × 1800) for computers and `-tall` (1080 × 1350) for phones and social posts.

| File | Message |
| --- | --- |
| `hero` | One shortcut. Start typing. |
| `loop` | There and back. A diagram of the shortcut. |
| `sentence` | Write it how you’d say it. A diagram of typed days and categories. |
| `views` | Now, soon, or someday. |
| `edit` | Change your mind in one tap. |
| `dark` | Day and night. |
| `local` | Your tasks stay on your Mac. A diagram of how tasks are saved. |

| Video | Use |
| --- | --- |
| `demo-wide`, `demo-tall` | Eight seconds, silent. Put it first on the page. |
| `loop-move`, `loop-finish`, `loop-views` | One feature each, 1200 × 900, under five seconds. |
| [Gallery tile](../media/braino-gallery-square.mp4) | The abstract pixel animation, for a project gallery. |

`social-preview.png` (1280 × 640) is for GitHub’s social preview. [braino-demo.gif](../media/braino-demo.gif) is the demo for the repository README.

## Using the videos

- Use `autoplay muted loop playsinline` with the matching `-poster.jpg`.
- Give every video a pause button. The [accessibility guideline](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide) asks for one when motion runs longer than five seconds.
- Do not autoplay for people who use reduced motion.
- `index.html` does all three, and swaps in the phone versions on small screens.

## Rebuilding the kit

Everything is drawn from the real interface, so it can be redone after a design change. It needs Playwright and ffmpeg.

```sh
python3 scripts/bundle_ui.py
node docs/portfolio/source/render.mjs
```

Add names to redo only some files, such as `hero` or `film-demo`. Scenes and wording are in `source/stage.js`. The posters and the README animation are exported from the finished videos.

## What to claim

Stay with what the app does: the shortcut, quick capture, optional details, a small window and local files. Faster capture and fewer interruptions are goals, not measured results. Add your own role, timeframe and observations, without invented numbers. Agent integration is planned, not available.

The desktop in the demo is staged around the real interface. It is not a screen recording.

The numbered JPEGs in `assets`, `braino-hotkey` and `braino-desktop` belong to the earlier kit and show the older design.

See [case-study copy](case-study-copy.md), [product intent](../product.md) and [the design system](../design-system.md).
