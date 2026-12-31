#!/bin/zsh
# Uses the built app like a person would, and leaves screenshots in shots/. Meant for GitHub’s Mac:
# it types into whatever is in front. Run ./build.sh first.
set -eu
cd "${0:A:h}/.."
data=$(mktemp -d); export BRAINO_TEST_DATA_DIR=$data
mkdir -p shots
keys() { osascript -e "tell application \"System Events\" to $1"; sleep 0.8; }
add() { keys "keystroke \"$1\""; keys 'key code 36'; }
snap() { screencapture -x "shots/$1.png" || true; }
frame() { osascript -e 'tell application "System Events" to tell process "Braino" to get {position, size} of window 1' | tr -d ' '; }
click() { # A point in the window. Negative x counts from its right edge.
  IFS=, read -r x y w h <<< "$(frame)"
  osascript -l JavaScript tests/mouse.js $(( $1 < 0 ? x + w + $1 : x + $1 )) $(( y + $2 )); sleep 0.8
}
failures=0
fail() { print "FAILED: $1"; failures=$((failures + 1)); snap "failed-$failures"; }
expect() { # What to check, then a Python condition over the saved files.
  python3 - "$data" "$2" <<'PY' && print "ok: $1" || fail "$1"
import json, sys
from pathlib import Path
data = {p.stem: json.loads(p.read_text()) for p in Path(sys.argv[1]).glob('*.json')}
tasks, goals, setup = data.get('tasks', []), data.get('goals', []), data.get('setup', {})
sys.exit(not eval(sys.argv[2]))
PY
}
defaults delete local.braino.tasks 2>/dev/null || true

Braino.app/Contents/MacOS/Braino &
pid=$!
trap 'kill $pid 2>/dev/null || true' EXIT
sleep 8
snap 01-launch
add "Send the invoice #work"
expect "typing right after launch saves a task" 'tasks[0]["title"] == "Send the invoice" and tasks[0]["bucket"] == "work"'
snap 02-welcome
keys 'key code 49 using control down'
snap 03-hidden
keys 'key code 49 using control down'
snap 04-back
click -110 141 # “Not now” on the last welcome card.
add "Call the dentist"
add "Goal: Reach ten users"
expect "a typed goal is saved" 'goals[0]["title"] == "Reach ten users"'
snap 05-today

keys 'keystroke "4" using command down'
snap 06-goals
keys 'key code 126'
keys 'key code 36'
add "Draft the launch post"
snap 07-goal-open
expect "a step belongs to its goal" 'tasks[-1]["goal"] == goals[0]["id"] and "scheduled" not in tasks[-1]'

click -67 19
snap 08-arrange
click -54 140 # The switch for This week.
expect "buttons in the title bar work, and so does the panel under them" 'any(v["id"] == "week" and not v["on"] for v in setup["views"])'
click -67 19
before=$(frame)
IFS=, read -r x y w h <<< "$before"
osascript -l JavaScript tests/mouse.js $((x + 230)) $((y + 19)) $((x + 330)) $((y + 79)); sleep 1
print "window: $before, then $(frame)"
[[ "$(frame)" != "$before" ]] && print "ok: the header moves the window" || fail "the header moves the window"
snap 09-moved

keys 'keystroke "1" using command down'
Braino.app/Contents/MacOS/braino-mcp <<'JSON'
{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"claude-code","version":"1"}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"add_tasks","arguments":{"tasks":[{"title":"Buy running shoes"}]}}}
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"add_goal","arguments":{"title":"Run a 10k","steps":[{"title":"Pick a route"}]}}}
JSON
sleep 2
snap 10-assistant
expect "what an assistant adds arrives while Braino is open" 'any(t["title"] == "Buy running shoes" and t["source"] == "Claude" for t in tasks) and goals[-1]["title"] == "Run a 10k"'
[[ -z "$(ls "$data/inbox")" ]] || fail "the inbox is emptied"
keys 'keystroke "z" using command down'
expect "one Undo takes it all back" 'all(t["title"] != "Buy running shoes" for t in tasks) and len(goals) == 1'

keys 'tell appearance preferences to set dark mode to true'
snap 11-dark
keys 'tell process "Braino" to set size of window 1 to {760, 480}'
snap 12-wide-dark
keys 'tell appearance preferences to set dark mode to false'
keys 'tell process "Braino" to set size of window 1 to {200, 200}'
snap 13-smallest
keys 'keystroke "," using command down'
snap 14-settings
kill -0 $pid
[[ $failures == 0 ]] || { print "$failures checks failed."; exit 1; }
print "The built app works with the keyboard, the mouse and an assistant."
