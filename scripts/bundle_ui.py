"""Bundle the browser interface into the Mac app as plain, offline files."""
from pathlib import Path
import re
import shutil

root = Path(__file__).resolve().parent.parent
out = root / 'Braino.app/Contents/Resources/UI'
out.mkdir(parents=True, exist_ok=True)

html = (root / 'preview/index.html').read_text()
html = html.replace('<script type="module" src="./app.mjs"></script>', '<script src="./app.bundle.js"></script>')
(out / 'index.html').write_text(html)

# WKWebView loads the interface from disk, where module imports are blocked, so the modules
# become one script. They share a scope, which is why top-level names must differ between files.
modules = ['dom', 'icons', 'model', 'view', 'app']


def plain(name):
    source = (root / f'preview/{name}.mjs').read_text()
    source = re.sub(r"^import\s[^;]*?from\s'[^']+';\n", '', source, flags=re.M)
    return re.sub(r'^export ', '', source, flags=re.M)


script = '\n'.join(plain(name) for name in modules)
(out / 'app.bundle.js').write_text('(()=>{\n' + script + '\n})();\n')

shutil.copy2(root / 'preview/styles.css', out / 'styles.css')
shutil.copy2(root / 'Assets/BrainoGlyph.png', out / 'icon.png')
