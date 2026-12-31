# Braino

![Pixel fragments gather into the Braino brain, reshape into a task, and resolve into a checkmark.](docs/media/braino-motion.gif)

**One shortcut. Start typing.**

<img src="docs/media/braino-app.png" width="410" alt="Braino showing four tasks for Today, one marked Overdue, with an “add something” field below.">

Braino is a compact, local Mac app for small tasks. Press **Control–Space**, write something down, and tuck it away with the same shortcut.

![Writing a note, pressing Control–Space, typing “Call Sam #work” into Braino, then hiding it with the same shortcut and carrying on.](docs/media/braino-demo.gif)

You already have places to keep tasks. Braino focuses on making capture easy to reach, with no account or workspace setup before your first task. Categories, notes and due dates can wait until you need them.

## Using Braino

- **One shortcut:** Control–Space brings Braino forward, ready to type. Press it again, or Esc, to hide it.
- **Quick capture:** Type in “add something” and press Return. Everything else is optional.
- **Or say it all at once:** `Call Sam tomorrow #work`, `Report friday` or `Pay rent due jan 5`. Small chips show what Braino understood. Click one to keep it as plain words.
- **Three simple places:** Today, This week and Someday. A task moves to Today by itself when its day comes or when it falls due.
- **Click to change anything:** Click a task to edit its words, add a note, or move it to another day.
- **Your order:** Drag a task up or down.
- **A little room for mistakes:** Undo is at the top after every change, and Command–Z goes back further.
- **Paste a list:** Several lines become several tasks.

### Goals

Type `Goal: Run a 10k` anywhere, or switch on **Goals** with the sliders button. A goal belongs to a quarter or a year and has small steps. Steps have no day until you give them one, and then they show up in Today or This week with the goal’s icon. On Mondays, Braino picks one goal that has nothing lined up and asks for one small step. The bell changes that to monthly or never. When a quarter ends, each goal gets one easy answer: done, next quarter, or let it go.

### Make it yours

The sliders button lets you hide, show and reorder the tabs. **Done** shows what you finished, and any category can have its own tab. Click a category there to rename or delete it. Its tasks are always kept. The pin keeps Braino above other windows, and a wider window shows two lists side by side.

### Ask an assistant

Claude Code, ChatGPT, Cursor and other apps that support local MCP servers can add tasks and goals for you. Open the sliders button, choose **Ask an assistant**, and follow two or three short steps. For Claude Code it is:

```sh
claude mcp add --scope user braino -- /Applications/Braino.app/Contents/MacOS/braino-mcp
```

An assistant can only add. It cannot change, finish or delete anything, and it cannot read your list unless you switch on **Let it see my list**. What it reads then goes to that assistant’s provider, like anything else in your chat. To disconnect Claude Code, run `claude mcp remove braino`.

### Keyboard

| Key | What it does |
| --- | --- |
| Control–Space | Show or hide Braino. Change it in Settings (Command–comma) |
| Command–1, 2, 3… | Switch tabs |
| ↑ ↓ | Move through the list |
| Space, Return, Delete | Finish, edit, delete |
| Option–↑ ↓ | Reorder |
| Command–Z | Undo |

Control–Space can clash with macOS input switching or autocomplete in code editors. If it does, pick another shortcut in Settings, or use **Show Braino** in the menu bar. Closing the window leaves Braino in the menu bar.

## Install

Requires an **Apple Silicon Mac with macOS 14 or newer**. The current app version is **1.1.0**.

1. Download `Braino.dmg` from the [Releases page](https://github.com/hazelvillena/braino/releases). If nothing is listed yet, [build it from source](#build-from-source).
2. Quit any older copy of Braino, open the installer and drag Braino into Applications.
3. Open Braino. It asks for one task, then shows you the shortcut. **The first time, macOS will block it**, because Braino is not notarized by Apple yet.
4. Go to **System Settings → Privacy & Security**, scroll down and choose **Open Anyway** next to Braino.

If you would rather not bypass that check, build Braino yourself from the source below. Replacing the app keeps your saved tasks.

## Your data

Everything stays on your Mac. There is no account, cloud sync or analytics, and the installed app works offline.

Files are saved in `~/Library/Application Support/Braino/`:

| File | Contents |
| --- | --- |
| `tasks.json` | Tasks, notes, order, planned days, due dates and completion history |
| `goals.json` | Goals and their quarters |
| `categories.json`, `setup.json` | Category names, tabs and reminders |
| `inbox/` | What an assistant added, until Braino picks it up |

Quit Braino before manually backing up or changing these files. Browser-preview tasks are stored separately in that browser and do not sync with the Mac app.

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

The interface lives in `preview/` and is the same in the browser and the Mac app. AppKit supplies the window, menu bar item, shortcut and settings. The assistant helper is a separate small program inside the app. [CONTRIBUTING.md](CONTRIBUTING.md) shows where everything is.

The original transparent brain artwork is `Assets/BrainoMark.png`. `scripts/BrandAssets.swift` generates the app, menu-bar and header assets. The README animation is a motion illustration rather than a recording of the app.

See [product intent](docs/product.md) for the thinking behind Braino, [the design system](docs/design-system.md) for interface guidance, and [the portfolio handoff](docs/portfolio/README.md) for the current visual kit.

## Contributing

Bug reports and small improvements are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
