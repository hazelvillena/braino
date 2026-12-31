"""The Mac app and the browser preview must be the same interface."""
from pathlib import Path
import re

root = Path(__file__).resolve().parent.parent
bundle = root / 'Braino.app/Contents/Resources/UI'
assert (bundle / 'styles.css').read_bytes() == (root / 'preview/styles.css').read_bytes(), 'Styles drifted'
assert (bundle / 'icon.png').read_bytes() == (root / 'Assets/BrainoGlyph.png').read_bytes()

html = (bundle / 'index.html').read_text()
assert 'type="module"' not in html and './app.bundle.js' in html
assert 'src="/' not in html and 'href="/' not in html, 'Absolute paths break in the Mac app'

script = (bundle / 'app.bundle.js').read_text()
assert script.startswith('(()=>{')
assert not re.search(r'^(import|export)\s', script, re.M), 'A module line was left in the bundle'
names = re.findall(r'^(?:export )?(?:const|function|class) (\w+)', script, re.M)
twice = {name for name in names if names.count(name) > 1}
assert not twice, f'Modules share one scope in the app, so these names must differ: {twice}'
for module in (root / 'preview').glob('*.mjs'):
    if module.name == 'server.mjs':
        continue
    body = re.sub(r"^import\s[^;]*?;\n", '', module.read_text(), flags=re.M)
    assert re.sub(r'^export ', '', body, flags=re.M) in script, f'{module.name} drifted from the preview'
print('The Mac app and the preview share one interface.')
