import sys, os
from playwright.sync_api import sync_playwright
from pathlib import Path
from shutil import which
import os
ROOT = Path(__file__).resolve().parents[1]
CHROME = os.environ.get("CHROME_BIN")
LAUNCH = {"executable_path": CHROME} if CHROME else {}
out = sys.argv[1]; os.makedirs(out, exist_ok=True); errors = []
with sync_playwright() as p:
    b = p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1440, 'height': 810})
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'ERR_TUNNEL' not in m.text else None)
    pg.goto((ROOT / 'index.html').as_uri()); pg.wait_for_timeout(600)
    pg.locator("#obSkip").click();pg.evaluate("P.settings.unlockAll=1")
    for mode in ['classic','rush','survival','chaos','zen','memory','confusion','gravity','rhythm','multitouch','daily','training']:
        pg.evaluate(f"P.app.start('{mode}')"); pg.wait_for_timeout(3000)
        pg.wait_for_timeout(5500)
        s = pg.evaluate("P.app.G ? ({t:+P.app.G.t.toFixed(1), orbs:P.app.G.orbs.length, rule:P.app.G.rule.kind, types:[...new Set(P.app.G.orbs.map(o=>o.type))].join(',')}) : 'terminó sola (sin jugar): ' + document.body.dataset.screen")
        print(mode, s)
        if mode in ('chaos','memory','confusion','multitouch','rhythm','gravity'): pg.screenshot(path=f'{out}/mode_{mode}.png')
    # replay del último resultado
    pg.evaluate("P.app.start('classic')"); pg.wait_for_timeout(3300)
    for i in range(40):
        pg.evaluate("(()=>{const G=P.app.G; const o=G.orbs.find(o=>P.judge(G,o)==='ok'); P.app.pending.push(o?{k:'d',x:o.x,y:o.y,id:1}:{k:'d',x:800,y:450,id:1}); P.app.pending.push({k:'u',x:0,y:0,id:1});})()"); pg.wait_for_timeout(120)
    pg.evaluate("P.endGame(P.app.G,'quit')"); pg.wait_for_timeout(2600)
    print('pantalla', pg.evaluate("document.body.dataset.screen"))
    pg.click('#rReplay'); pg.wait_for_timeout(3500); pg.screenshot(path=f'{out}/replay.png')
    print('replay tick', pg.evaluate("P.app.rep && P.app.rep.G.tick"), 'de', pg.evaluate("P.app.rep && P.app.rep.ticks"))
    b.close()
print('errores:', errors or 'ninguno')

sys.exit(1 if errors else 0)
