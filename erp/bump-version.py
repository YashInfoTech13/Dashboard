# Run before each deploy: stamps a new version on every script/style link so browsers fetch fresh copies.
import re, time, pathlib
v = time.strftime('%Y%m%d%H%M')
root = pathlib.Path(__file__).parent
files = [root / 'index.html', root / 'card.html', root / 'board.html', root / 'survey.html', root / 'board.js', *root.glob('js/**/*.js')]
pat = re.compile(r"""((?:from|import)\s*\(?\s*['"]|src=["']|href=["'])(\.{1,2}/[^'"?]+?\.(?:js|css)|(?:js|css)/[^'"?]+?\.(?:js|css)|board\.js|config\.js)(\?v=\d+)?(['"])""")
for f in files:
    s = f.read_text(); n = pat.sub(lambda m: f"{m[1]}{m[2]}?v={v}{m[4]}", s)
    if n != s: f.write_text(n); print('stamped', f.relative_to(root))
print('version', v)
