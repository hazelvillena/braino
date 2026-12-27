# Contributing to Braino

Thanks for helping. Braino is small on purpose, so the best contributions make capture quicker, clearer or more reliable without adding steps.

## Before you start

- Found a bug? Open an issue with what you did, what happened and your macOS version.
- Have a feature idea? Open an issue first. Read [product intent](docs/product.md) to see what Braino is trying to be.

## Where things live

| Path | What it does |
| --- | --- |
| `preview/model.mjs` | Planning rules: Today, This week, Later, due dates, categories, ordering |
| `preview/app.mjs`, `index.html`, `styles.css` | The interface, shared by the Mac app and the browser preview |
| `Sources/Braino.swift` | Mac window, menu bar, shortcut, settings and saving |
| `scripts/bundle_ui.py` | Copies the interface into the app |

You can work on the interface on any computer with `node preview/server.mjs`. The Mac app needs an Apple Silicon Mac.

## Check your change

```sh
./scripts/test.sh
```

That covers the planning rules, saving and the bundled interface. To run the interface tests too:

```sh
npm install --no-save playwright@1 && npx playwright install chromium
python3 scripts/bundle_ui.py && node --test tests/ui.test.mjs
```

Format interface files with `npx prettier@3 --write preview tests/*.mjs`. There are no runtime packages, and we'd like to keep it that way.

GitHub runs all of this on every pull request and attaches a built `Braino.dmg` you can try.
