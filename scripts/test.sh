#!/bin/zsh
# Everything that can be checked without opening a window.
set -eu
cd "${0:A:h}/.."
python3 scripts/bundle_ui.py
python3 tests/bundle.test.py
node --check Braino.app/Contents/Resources/UI/app.bundle.js
node --test tests/model.test.mjs
mkdir -p .cache/native-tests .cache/modules
cp tests/native.swift .cache/native-tests/main.swift
compile() { swiftc -target arm64-apple-macos14.0 -swift-version 5 -module-cache-path "$PWD/.cache/modules" Sources/Shared/*.swift "$@"; }
compile .cache/native-tests/main.swift -o .cache/native-tests/check
compile Sources/Helper/main.swift -o .cache/native-tests/braino-mcp
.cache/native-tests/check "$PWD/.cache/native-tests/data"
python3 tests/helper.test.py .cache/native-tests/braino-mcp
