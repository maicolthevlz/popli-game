"""Real Chromium UI smoke; captures desktop and mobile landscape. No injected game state."""
import os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1] if len(sys.argv)>1 else 'test-results/evolution')
OUT.mkdir(parents=True,exist_ok=True)
errors=[]
with sync_playwright() as p:
    launch = {'executable_path':os.environ['CHROME_BIN']} if os.environ.get('CHROME_BIN') else {}
    browser=p.chromium.launch(**launch,args=['--no-sandbox'])
    for label,viewport in [('desktop',{'width':1440,'height':810}),('landscape',{'width':844,'height':390})]:
        pg=browser.new_page(viewport=viewport)
        pg.on('pageerror',lambda err:errors.append(str(err)))
        pg.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
        pg.goto((ROOT/'index.html').as_uri())
        pg.locator('#obSkip').wait_for(state='visible')
        pg.locator('#obSkip').click()
        pg.screenshot(path=OUT/f'{label}-home.png')
        pg.get_by_role('button',name='Explorar modos').click()
        assert pg.locator('.mode').count()==15
        pg.screenshot(path=OUT/f'{label}-modes.png')
        pg.locator('[data-mode=evolution]').click()
        pg.wait_for_function('P.app.G && P.app.countdown<=0')
        pg.wait_for_function('P.app.G.orbs.some(o=>P.judge(P.app.G,o)==="ok")')
        xy=pg.evaluate('''()=>{let g=P.app.G,o=g.orbs.find(o=>P.judge(g,o)==='ok');return P.app.toScreen(o.x,o.y)}''')
        pg.mouse.click(xy['x'],xy['y'])
        pg.wait_for_function('P.app.G.score>0')
        assert pg.locator('#hEvolution').is_visible()
        pg.screenshot(path=OUT/f'{label}-game.png')
        pg.locator('#btnPause').click()
        pg.locator('#pFinish').click()
        pg.locator('#rEvolution').wait_for(state='visible')
        pg.screenshot(path=OUT/f'{label}-results.png')
        expected=pg.evaluate('P.app.run.claimedScore')
        pg.locator('#rReplay').click()
        pg.wait_for_function('P.app.rep && P.app.rep.G.tick===P.app.rep.ticks')
        assert pg.evaluate('P.app.rep.G.score')==expected
        pg.screenshot(path=OUT/f'{label}-replay.png')
        pg.locator('#btnReplayExit').click()
        with pg.expect_download() as d:
            pg.locator('#rExport').click()
        d.value.save_as(OUT/f'{label}-replay.json')
        pg.close()
    browser.close()
assert not errors, errors
print('Evolution UI smoke and playback OK')
