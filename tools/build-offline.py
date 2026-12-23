"""Bundle project source into one local HTML for offline QA. No network or build dependencies."""
from pathlib import Path
import re, sys
root=Path(__file__).resolve().parents[1]
out=Path(sys.argv[1]) if len(sys.argv)>1 else root/'dist'/'POPLI-Evolution-0.2.html'
html=(root/'index.html').read_text()
html=re.sub(r'<link rel="stylesheet" href="([^"]+)">',lambda m:'<style>\n'+(root/m[1]).read_text()+'\n</style>',html)
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'<script>\n'+(root/m[1]).read_text()+'\n</script>',html)
assert 'src="js/' not in html and 'href="style.css"' not in html
out.parent.mkdir(parents=True,exist_ok=True);out.write_text(html);print(out,out.stat().st_size)
