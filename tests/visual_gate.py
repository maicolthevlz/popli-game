"""Chromium-only gate: real screenshots/screens, video, DOM accessibility, frame timing.
No screenshot can be produced unless a real browser renders the application."""
import os, sys, json, time
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=Path(sys.argv[1] if len(sys.argv)>1 else 'test-results/visual-02')
OUT.mkdir(parents=True,exist_ok=True)
launch={'executable_path':os.environ['CHROME_BIN']} if os.environ.get('CHROME_BIN') else {}
report=[]
errors=[]
with sync_playwright() as p:
    browser=p.chromium.launch(**launch,args=['--no-sandbox'])
    for label,w,h in [('desktop',1440,810),('mobile-horizontal',844,390),('mobile-vertical',390,844)]:
        folder=OUT/label;folder.mkdir(exist_ok=True)
        opts={'viewport':{'width':w,'height':h},'device_scale_factor':1,'reduced_motion':'reduce' if label=='mobile-vertical' else 'no-preference'}
        if label=='desktop': opts.update(record_video_dir=str(folder/'video'),record_video_size={'width':w,'height':h})
        ctx=browser.new_context(**opts);pg=ctx.new_page()
        pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        pg.goto((ROOT/'index.html').as_uri())
        pg.locator('#obNext').wait_for(state='visible')
        for n in range(5):
            pg.screenshot(path=folder/f'00-tutorial-{n+1}.png')
            pg.locator('#obNext').click()
        def snap(name):
            pg.locator('body').wait_for()
            pg.screenshot(path=folder/f'{name}.png')
            info=pg.evaluate("""()=>{const screen=document.body.dataset.screen;const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
                const controls=[...document.querySelectorAll('button,input,select')].filter(e=>visible(e)&&!e.disabled);
                const unnamed=controls.filter(e=>!(e.getAttribute('aria-label')||e.innerText.trim()||e.labels?.length||e.title)).map(e=>e.id||e.outerHTML.slice(0,120));
                const section=document.querySelector('.screen.active');
                return {screen,unnamed,horizontal:section?section.scrollWidth-section.clientWidth:0,controls:controls.length};}""")
            report.append({'viewport':label,'capture':name,**info})
            assert not info['unnamed'],info
            assert info['horizontal']<=3,info
        snap('01-home')
        pg.get_by_role('button',name='Explorar modos').click();snap('02-modes')
        pg.locator('[data-mode=training]').click();snap('03-training')
        pg.locator('#training [data-go=modes]').click()
        pg.locator('[data-mode=evolution]').click()
        pg.wait_for_function('P.app.G && P.app.countdown<=0')
        def hit_valid():
            xy=pg.evaluate("""()=>{const G=P.app.G,o=G.orbs.find(o=>!o.hybrid&&!o.catalyst&&P.judge(G,o)==='ok'&&o.type==='normal');return o?P.app.toScreen(o.x,o.y):null}""")
            if xy:pg.mouse.click(xy['x'],xy['y'])
        deadline=time.monotonic()+8
        while time.monotonic()<deadline and pg.evaluate('P.app.G.score')==0:
            hit_valid();pg.wait_for_timeout(95)
        assert pg.evaluate('P.app.G.score')>0
        snap('04-game')
        if label=='desktop':
            # Collect true rAF intervals while the arena animates, without claiming phone FPS.
            perf=pg.evaluate("""()=>new Promise(resolve=>{const samples=[];let last=performance.now(),n=0;function frame(t){samples.push(t-last);last=t;if(++n<180)requestAnimationFrame(frame);else{samples.sort((a,b)=>a-b);resolve({n:samples.length,p50:samples[Math.floor(samples.length*.5)],p95:samples[Math.floor(samples.length*.95)],p99:samples[Math.floor(samples.length*.99)]});}}requestAnimationFrame(frame);})""")
            report.append({'viewport':label,'frameIntervalMs':perf})
            # Actual pointer drag on live compatible normal orbs, no injected state.
            deadline=time.monotonic()+25
            while time.monotonic()<deadline and pg.evaluate('P.app.G.evo.fusions')==0:
                pair=pg.evaluate("""()=>{const G=P.app.G,os=G.orbs.filter(o=>o.type==='normal'&&!o.dead&&!o.hybrid&&!o.catalyst);
                 for(const a of os)for(const b of os){if(a.id===b.id||!P.evolution.previewRecipe(a,b))continue;
                 const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(l<15000||l>620000)continue;
                 if(G.orbs.some(o=>o.id!==a.id&&o.id!==b.id&&!o.dead&&Math.hypot(o.x-a.x-dx*P.clamp(((o.x-a.x)*dx+(o.y-a.y)*dy)/l,0,1),o.y-a.y-dy*P.clamp(((o.x-a.x)*dx+(o.y-a.y)*dy)/l,0,1))<o.r+14))continue;
                 return [P.app.toScreen(a.x,a.y),P.app.toScreen(b.x,b.y)];}return null;}""")
                if pair:
                    a,b=pair;pg.mouse.move(a['x'],a['y']);pg.mouse.down();pg.mouse.move(b['x'],b['y'],steps=5);pg.mouse.up()
                else:hit_valid()
                pg.wait_for_timeout(100)
            assert pg.evaluate('P.app.G.evo.fusions')>0,'No real pointer fusion recognized'
            snap('05-fusion')
        pg.locator('#btnPause').click();snap('06-pause')
        pg.locator('#pFinish').click();pg.locator('#rEvolution').wait_for(state='visible');snap('07-results')
        score=pg.evaluate('P.app.run.claimedScore')
        pg.locator('#rReplay').click();pg.locator('#btnReplaySpeed').click()
        pg.wait_for_function('P.app.rep && P.app.rep.G.tick===P.app.rep.ticks',timeout=90000)
        assert pg.evaluate('P.app.rep.G.score')==score
        snap('08-replay')
        pg.locator('#btnReplayExit').click()
        with pg.expect_download() as d:pg.locator('#rExport').click()
        d.value.save_as(folder/'run.json')
        pg.locator('#rMenu').click()
        pg.locator('#home [data-go=profile]').click();snap('09-profile')
        pg.locator('#profile [data-go=home]').click()
        pg.locator('#home [data-go=collection]').click();snap('10-collection')
        if label=='desktop':
            hashes=set()
            for button in pg.locator('#matGrid .mat').all():
                mid=button.get_attribute('data-id');button.click();pg.wait_for_timeout(90)
                hashes.add(pg.locator('#materialStage').evaluate('(el)=>el.toDataURL()'))
                pg.locator('#materialStage').screenshot(path=folder/f'material-{mid}.png')
            assert len(hashes)==12
            pg.locator('#materialImpact').click();snap('11-impact')
        pg.locator('#collection [data-go=home]').click()
        pg.locator('#home [data-go=settings]').click();snap('12-settings')
        pg.locator('input[data-k=colorblind]').check();pg.locator('input[data-k=flashes]').uncheck()
        pg.locator('input[data-k=motion]').uncheck();snap('13-accessibility')
        ctx.close()
    browser.close()
(OUT/'report.json').write_text(json.dumps({'screens':report,'errors':errors},ensure_ascii=False,indent=2))
assert not errors,errors
print('Real Chromium visual gate passed; PNG, replay JSON and optional desktop WebM in',OUT)
