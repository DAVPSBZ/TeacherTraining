"""Builds docs/index.html and docs/admin.html (GitHub Pages) from the Apps Script HTML files."""
import pathlib
root = pathlib.Path(__file__).parent
src = root / 'apps-script'
style = (src / 'Style.html').read_text(encoding='utf-8')
inject = style + '\n<script src="config.js"></script>\n<script src="api.js"></script>'
for name, out in (('Index', 'index'), ('Admin', 'admin')):
    html = (src / f'{name}.html').read_text(encoding='utf-8')
    assert "<?!= include('Style'); ?>" in html
    (root / 'docs' / f'{out}.html').write_text(html.replace("<?!= include('Style'); ?>", inject), encoding='utf-8')
print('docs/ built')
