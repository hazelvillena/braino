"""Bundle the browser interface into the Mac app as plain, offline files."""
from pathlib import Path
import re
import shutil

root = Path(__file__).resolve().parent.parent
out = root / 'Braino.app/Contents/Resources/UI'
out.mkdir(parents=True, exist_ok=True)

html = (root / 'preview/index.html').read_text()
html = html.replace('href="/', 'href="./').replace('src="/', 'src="./')
html = html.replace('<script type="module" src="./app.mjs"></script>', '<script src="./app.bundle.js"></script>')
(out / 'index.html').write_text(html)

# WKWebView loads the interface from disk, where module imports are blocked.
model = re.sub(r'^export ', '', (root / 'preview/model.mjs').read_text(), flags=re.M)
app = re.sub(r'^import\s*\{.*?\}\s*from\s*[^;]+;\n', '', (root / 'preview/app.mjs').read_text(), count=1, flags=re.S)
(out / 'app.bundle.js').write_text('(()=>{\n' + model + '\n' + app + '\n})();')

shutil.copy2(root / 'preview/styles.css', out / 'styles.css')
shutil.copy2(root / 'Assets/BrainoGlyph.png', out / 'icon.png')
