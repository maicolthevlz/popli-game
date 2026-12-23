# Pruebas de navegador (Playwright + Chrome): arranca el juego, juega con el ratón y captura pantallas.
import sys, json, time
from playwright.sync_api import sync_playwright
from pathlib import Path
from shutil import which
import os
ROOT = Path(__file__).resolve().parents[1]
CHROME = os.environ.get("CHROME_BIN")
LAUNCH = {"executable_path": CHROME} if CHROME else {}
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'
import os; os.makedirs(out, exist_ok=True)
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(**LAUNCH, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width': 1440, 'height': 810})
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto((ROOT / 'index.html').as_uri()); pg.wait_for_timeout(1200)
    pg.screenshot(path=f'{out}/01_onboard.png')
    pg.locator("#obSkip").click()
    pg.wait_for_timeout(2500); pg.screenshot(path=f'{out}/02_home.png')
    pg.evaluate("P.UI.show('modes')"); pg.wait_for_timeout(900); pg.screenshot(path=f'{out}/03_modes.png')
    pg.evaluate("P.settings.unlockAll=1; P.saveSettings()")
    pg.evaluate("P.app.start('chaos')"); pg.wait_for_timeout(3200)
    # Jugar: clic en orbes válidos durante ~14 s
    def click_valid():
        info = pg.evaluate("""()=>{const G=P.app.G; if(!G) return null; const v=document.getElementById('cv').getBoundingClientRect();
          const s=Math.min(innerWidth/1600, innerHeight/900), ox=(innerWidth-1600*s)/2, oy=(innerHeight-900*s)/2;
          const c=G.orbs.filter(o=>!o.dead && o.type!=='bomb' && o.type!=='link' && o.type!=='hold' && P.judge(G,o)==='ok' && (o.type!=='ghost'||o.vis>.6) && G.t-Math.max(o.spawnT,o.colorT)>0.25);
          if(!c.length) return null; c.sort((a,b)=>(a.life-a.age)-(b.life-b.age)); const o=c[0]; return [ox+o.x*s, oy+o.y*s];}""")
        if info: pg.mouse.click(info[0], info[1])
    t0 = time.time(); shot = 0
    while time.time() - t0 < 16:
        click_valid(); pg.wait_for_timeout(130)
        if shot == 0 and time.time() - t0 > 7: pg.screenshot(path=f'{out}/04_game.png'); shot = 1
        if shot == 1 and time.time() - t0 > 12: pg.screenshot(path=f'{out}/05_game2.png'); shot = 2
    st = pg.evaluate("({score:P.app.G&&P.app.G.score, combo:P.app.G&&P.app.G.combo, t:P.app.G&&P.app.G.t, fps:document.getElementById('fps').textContent})")
    print('estado en partida', st)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500); pg.screenshot(path=f'{out}/06_pause.png')
    pg.click('#pFinish'); pg.wait_for_timeout(2600); pg.screenshot(path=f'{out}/07_results.png')
    pg.evaluate("P.UI.show('profile')"); pg.wait_for_timeout(1500); pg.screenshot(path=f'{out}/08_profile.png')
    pg.evaluate("P.UI.show('collection')"); pg.wait_for_timeout(900); pg.screenshot(path=f'{out}/09_collection.png')
    pg.locator("#materialImpact").click(); pg.wait_for_timeout(180); pg.screenshot(path=f'{out}/10_collection_pop.png')
    pg.evaluate("P.UI.show('settings')"); pg.wait_for_timeout(700); pg.screenshot(path=f'{out}/11_settings.png')
    b.close()
print('errores de consola:', errors if errors else 'ninguno')
sys.exit(1 if errors else 0)
