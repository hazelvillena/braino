# Braino

![Pixel fragments gather into the Braino brain, reshape into a task, and resolve into a checkmark.](docs/media/braino-motion.gif)

**One shortcut. Start typing.**

<img src="docs/media/braino-app.png" width="410" alt="Braino showing four tasks for Today, one marked Overdue, with an “add something” field below.">

Braino is a compact, local Mac app for small tasks. Press **Control–Space**, write something down, and tuck it away with the same shortcut.

![Writing a note, pressing Control–Space, typing “Call Sam #work” into Braino, then hiding it with the same shortcut and carrying on.](docs/media/braino-demo.gif)

You already have places to keep tasks. Braino focuses on making capture easy to reach, with no account or workspace setup before your first task. Categories, notes and due dates can wait until you need them.

## Using Braino

- **One shortcut:** Control–Space brings Braino forward and focuses the task field. Press it again, or press Esc, to hide it. Click the shortcut at the bottom of the window to change it.
- **Quick capture:** Type in “add something” and press Return. Everything else is optional.
- **Or say it all at once:** End with a day and add a #category: `Call Sam tomorrow #work`, `Report friday` or `Pay rent due jan 5`. A preview shows what Braino understood; choose **Keep as text** if you meant the words literally.
- **Just enough structure:** Today shows tasks planned for today or earlier. This week groups tasks into collapsible day cards, opening at Today. Someday holds tasks without a planned day. Anything planned after Sunday waits under Later in This week.
- **Change your mind:** Open the three-dot menu and tap Today, Tomorrow, Next week or Someday, or pick any other day.
- **Your preferred order:** Hover over a task and drag its grip. A yellow insertion gap shows where it will land, and surrounding tasks slide aside. In This week, you can also drag a task to another day.
- **Easy editing:** Click a title or expand a note to edit it inline. In the three-dot menu, tap Note, Due date or Category to open just that one. Changes save as you make them.
- **Done, then out of the way:** Check a task off to move it into Completed. This section stays hidden until you have completed something and defaults to the past week.
- **Tidy categories:** Choose **Edit categories…** in the category menu to rename or delete one. Its tasks are always kept.
- **There when you start your Mac:** Turn on **Open Braino at login** in Settings (Cmd+,).
- **A little room for mistakes:** The on-screen Undo button restores your latest completion, deletion, move or category change. Hover over a task to reveal Delete.
- **Work from the keyboard:** Arrows move through tasks, Space completes, Return edits, Delete removes and Command–Z undoes.
- **Light or dark:** Braino follows your Mac’s appearance.
- **Stay within reach:** Use the pin to keep Braino above other windows. Closing its window leaves the app running in the menu bar; use Quit Braino to exit.

A due date is separate from a task’s planned day. Adding one does not change the plan, but the task also appears in Today once it is due, marked Overdue if the date has passed. In Today, capture adds to today. In the weekly view, add directly under a day to plan it there. Someday capture stays undated.

Press **Cmd+1, 2 or 3** for Today, This week and Someday. For keyboard reordering, focus a task’s grip and press **Option–↑ / ↓** within its current list or day. Control–Space can clash with macOS input switching or autocomplete in code editors. If it does, pick another shortcut in Settings, or use **Show Braino** in the menu bar.

## Install

Requires an **Apple Silicon Mac with macOS 14 or newer**. The current app version is **1.0.0**.

1. Download `Braino.dmg` from the [Releases page](https://github.com/hazelvillena/braino/releases). If nothing is listed yet, [build it from source](#build-from-source).
2. Quit any older copy of Braino, open the installer and drag Braino into Applications.
3. Open Braino. It asks for one task, then shows you the shortcut. **The first time, macOS will block it**, because Braino is not notarized by Apple yet.
4. Go to **System Settings → Privacy & Security**, scroll down and choose **Open Anyway** next to Braino.

If you would rather not bypass that check, build Braino yourself from the source below. Replacing the app keeps your saved tasks.

## Your data

Tasks and categories stay on your Mac. There is no cloud sync or analytics, and the installed app works offline.

Files are saved in `~/Library/Application Support/Braino/`:

| File | Contents |
| --- | --- |
| `tasks.json` | Tasks, notes, order, planned days, due dates and completion history |
| `categories.json` | Named categories |

Quit Braino before manually backing up or changing these files. Browser-preview tasks are stored separately in that browser and do not sync with the Mac app.

**Agent integration is planned, but is not implemented yet.**

## Build from source

Requires Apple Command Line Tools, Python 3 and Node.js. The build uses the macOS tools already on your machine; there are no runtime packages to install.

```sh
git clone https://github.com/hazelvillena/braino.git
cd braino
./scripts/test.sh
./build.sh
open Braino.app
```

To create an installer:

```sh
./package.sh
```

This builds the app and writes `dist/Braino.dmg`.

## Try the browser preview

From the repository folder, run:

```sh
node preview/server.mjs
```

Open [localhost:4317](http://localhost:4317). The preview uses the same interface as the app, with separate demo data. The global shortcut and keep-on-top behavior require the Mac app; in the browser, Control–Space only focuses capture within the page.

## Development notes

The interface lives in `preview/`. The build bundles it for offline use in WKWebView. AppKit supplies the native window, menu bar, global shortcut, pinning and standard Edit menu, including Cmd+A, Cut, Copy and Paste.

The window starts at its minimum width of 410 points and adjusts its height to fit the content. Long lists scroll inside it.

`./scripts/test.sh` checks task planning and history filters, persistent ordering, move/delete Undo, native storage and migration, categories, the desktop data bridge and bundled-interface parity.

The original transparent brain artwork is `Assets/BrainoMark.png`. `scripts/BrandAssets.swift` generates the app, menu-bar and header assets. The README animation is a motion illustration rather than a recording of the app.

See [product intent](docs/product.md) for the thinking behind Braino, [the design system](docs/design-system.md) for interface guidance, and [the portfolio handoff](docs/portfolio/README.md) for the current visual kit.

## Contributing

Bug reports and small improvements are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
