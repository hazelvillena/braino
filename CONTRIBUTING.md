# Contributing to Braino

Thanks for helping. Braino is small on purpose, so the best contributions make capture quicker, clearer or more reliable without adding steps.

## Before you start

- Found a bug? Open an issue with what you did, what happened and your macOS version.
- Have a feature idea? Open an issue first. Read [product intent](docs/product.md) to see what Braino is trying to be.

## Where things live

| Path | What it does |
| --- | --- |
| `preview/model.mjs` | Planning rules: days, lists, goals, quarters and reading what someone typed |
| `preview/app.mjs` | What Braino knows and every action |
| `preview/view.mjs`, `styles.css` | How it looks |
| `preview/dom.mjs`, `icons.mjs` | A tiny renderer and the icons |
| `Sources/Braino` | Mac window, menu bar, shortcut and settings |
| `Sources/Shared` | Saving, and the inbox between the helper and the app |
| `Sources/Helper` | `braino-mcp`, which lets assistants add things |
| `scripts/bundle_ui.py` | Turns the interface into one offline page inside the app |

You can work on the interface on any computer with `node preview/server.mjs`. The Mac app needs an Apple Silicon Mac.

## Check your change

```sh
./scripts/test.sh
```

That covers the planning rules, saving, the assistant helper and the bundled interface. To run the interface tests too:

```sh
npm install --no-save playwright@1 && npx playwright install chromium
python3 scripts/bundle_ui.py && node --test tests/ui.test.mjs
```

Format interface files with `npx prettier@3 --write preview tests/*.mjs`. The modules share one scope in the app, so top-level names must differ between files. There are no runtime packages, and we'd like to keep it that way.

GitHub runs all of this on every pull request, uses the built app with a real keyboard and mouse (`tests/mac.sh`), and attaches a built `Braino.dmg` you can try.
