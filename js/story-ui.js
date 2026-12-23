/* POPLI historia (interfaz): mapa de láminas, ficha del nivel con potenciadores, tienda y bloque de resultados. */
(function () {
  'use strict';
  const P = window.P, UI = P.UI, S = P.story, B = P.bank, ST = P.STORY;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = UI.fmt, stars = (n) => '<span class="stars" aria-label="' + n + ' de 3 estrellas">' + [0, 1, 2].map((i) => '<i class="' + (i < n ? 'on' : '') + '"></i>').join('') + '</span>';
  const want = new Set(); let current = 1, assistOn = false;
  // Lo que pone a prueba cada capítulo (portada que se ve una vez, al empezar su primera lámina).
  const THEME = {
    1: 'Aprende a mirar antes de tocar: un color, luego dos, y las primeras bombas.',
    2: 'Todo se mueve. Adáptate a las trayectorias: veloces, divisibles y la primera tormenta.',
    3: 'Las bolitas se relacionan: fantasmas, ecos, imanes y el reloj. Piensa la jugada.',
    4: 'Concentración: mutantes, prismas y una ninja que no se deja ver.',
    5: 'Todo lo aprendido, a la vez: vidas, tragonas, mareas y el Leviatán.',
  };

  // Los ambientes de música comprados (o ganados en un capítulo) se pueden elegir; Papel es gratis.
  P.audio.moodAllowed = (i) => i === 0 || B.owns('mood', i);
  const coins = () => { const n = fmt(B.coins()); ['#hCoins', '#sCoins', '#lvCoins', '#shCoins'].forEach((id) => { const el = $(id); if (el) el.textContent = n; }); };
  UI.refreshCoins = coins;

  // ---------- Mapa ----------
  UI.renderStory = function () {
    coins(); const b = B.load(), total = B.totalStars(), box = $('#storyMap'); box.innerHTML = '';
    $('#sLead').textContent = total + ' de ' + ST.levels.length * 3 + ' estrellas · completa un capítulo para ganar su música y un material';
    for (const ch of ST.chapters) {
      const lv = ST.levels.filter((L) => L.chapter === ch.n), got = lv.reduce((a, L) => a + ((b.levels[L.n] || {}).stars || 0), 0), open = B.unlocked(lv[0].n);
      const sec = document.createElement('section'); sec.className = 'chapter' + (open ? '' : ' locked') + (b.chapters[ch.n] ? ' done' : ''); sec.style.setProperty('--c', ['var(--red)', 'var(--blue)', 'var(--green)', 'var(--violet)', 'var(--orange)'][ch.n - 1]);
      const r = ch.reward, prize = [r.coins + ' monedas', r.mood != null ? 'música ' + P.audio.MOODS[r.mood].name : '', r.mat ? 'material ' + P.MATERIALS.find((m) => m.id === r.mat).name : ''].filter(Boolean).join(' · ');
      sec.innerHTML = '<header><span class="ch-n">' + ch.n + '</span><div><h3>' + esc(ch.name) + '</h3><p>' + esc(ch.desc) + '</p></div><b class="ch-stars">' + got + '/18 ★</b></header><p class="ch-prize">' + (b.chapters[ch.n] ? 'Premio ganado: ' : 'Premio: ') + esc(prize) + '</p><div class="levels"></div>';
      const grid = $('.levels', sec);
      for (const L of lv) {
        const st = (b.levels[L.n] || {}).stars || 0, un = B.unlocked(L.n), btn = document.createElement('button');
        btn.className = 'lv' + (un ? '' : ' locked') + (st ? ' cleared' : '') + (un && !st ? ' next' : ''); btn.disabled = !un;
        btn.setAttribute('aria-label', 'Lámina ' + L.n + ', ' + L.name + (un ? ', ' + st + ' estrellas' : ', bloqueada'));
        btn.innerHTML = '<b>' + L.n + '</b><span>' + esc(L.name) + '</span>' + (un ? stars(st) : '<em>Supera la ' + (L.n - 1) + '</em>');
        btn.addEventListener('click', () => { P.audio.resume(); P.audio.click(); UI.openLevel(L.n); });
        grid.appendChild(btn);
      }
      box.appendChild(sec);
    }
    const nx = $('.lv.next', box); if (nx) setTimeout(() => nx.scrollIntoView({ block: 'nearest' }), 0);
  };

  // ---------- Ficha del nivel ----------
  UI.openLevel = function (n) { current = n; want.clear(); assistOn = false; UI.show('level'); };
  UI.renderLevel = function () {
    coins(); const L = ST.levels[current - 1], ch = ST.chapters[L.chapter - 1], b = B.load(), mine = b.levels[L.n] || { stars: 0, best: 0 };
    $('#lvTitle').textContent = L.n + ' · ' + L.name; $('#lvChapter').textContent = 'Capítulo ' + ch.n + ' · ' + ch.name + (L.cfg.lives ? ' · ' + L.cfg.lives + ' vidas' : '') + ' · ' + (L.cfg.dur || 60) + ' s';
    $('#lvTip').textContent = L.tip;
    // Novedades de la lámina: bolitas que se estrenan, jefe y alteraciones del entorno.
    const news = $('#lvNews'); if (news) { const items = [];
      if (L.boss) { const D = P.BOSSES[L.boss]; items.push('<li class="lv-new boss"><b>Jefe · ' + esc(D.name) + '</b><span>' + esc(D.intro) + '</span></li>'); }
      for (const k of L.news || []) { if (k === 'shift') { items.push('<li class="lv-new"><b>Alteraciones</b><span>A ratos el entorno cambia 6 s: se anuncia antes y vuelve solo.</span></li>'); continue; } const T = P.TYPES[k]; if (T) items.push('<li class="lv-new"><canvas width="64" height="64" data-t="' + k + '" aria-hidden="true"></canvas><b>Nueva · ' + esc(T.name) + '</b><span>' + esc(T.desc) + '</span></li>'); }
      news.innerHTML = items.join(''); news.hidden = !items.length;
      $$('canvas[data-t]', news).forEach((cv) => { const c = cv.getContext('2d'); P.drawOrb(c, { id: 5, type: cv.dataset.t, age: 2, life: 9, color: 1, vis: 1, vx: 30, vy: 0, eaten: [], jumps: 9, tpAt: 99, hideT: 0, gen: 0, pol: 1, phase: 0.2 }, 32, 32, 20, 1, P.settings.material, { preview: true }); }); }
    $('#lvGoals').innerHTML = [0, 1, 2].map((i) => '<div class="goal-row' + (mine.stars > i ? ' got' : '') + '">' + stars(i + 1) + '<b>' + fmt(L.stars[i]) + '</b><span>puntos</span></div>').join('');
    $('#lvBest').textContent = mine.best ? 'Tu mejor marca: ' + fmt(mine.best) + ' puntos' + (S.assisted(L.n) ? ' · superada con ayuda: sin ayuda puedes ganar las tres estrellas' : '') : 'Aún no la has jugado.';
    // Ayuda opcional tras varios intentos fallidos: se ve claramente y limita las estrellas.
    const as = $('#lvAssist'); if (as) { const offer = S.assistOffered(L.n); if (!offer) assistOn = false; as.hidden = !offer;
      as.innerHTML = offer ? '<label class="chk assist"><input type="checkbox" id="lvAssistOn"' + (assistOn ? ' checked' : '') + '><span><b>Jugar con ayuda</b> Bolitas un 15 % más lentas, 10 s más' + (L.cfg.lives ? ' y una vida extra' : '') + '. La lámina cuenta como superada, pero da 1 estrella como mucho.</span></label>' : '';
      const cb = $('#lvAssistOn'); if (cb) cb.addEventListener('change', () => { assistOn = cb.checked; P.audio.click(); }); }
    const box = $('#lvBoosts'); box.innerHTML = '';
    for (const k in ST.boosts) {
      const it = ST.boosts[k], have = b.boosts[k], btn = document.createElement('button');
      btn.className = 'boost' + (want.has(k) ? ' on' : ''); btn.disabled = !have; btn.setAttribute('aria-pressed', String(want.has(k)));
      btn.innerHTML = '<i class="bi bi-' + k + '" aria-hidden="true"></i><b>' + esc(it.name) + '</b><span>' + esc(it.desc) + '</span><em>' + (have ? 'Tienes ' + have : 'En la tienda · ' + it.price) + '</em>';
      btn.addEventListener('click', () => { P.audio.click(); want.has(k) ? want.delete(k) : want.add(k); UI.renderLevel(); });
      box.appendChild(btn);
    }
  };
  const play = () => P.app.start('story', { level: current, boosts: [...want], assist: assistOn && S.assistOffered(current) });
  $('#lvPlay').addEventListener('click', () => { const L = ST.levels[current - 1], first = ST.levels.find((x) => x.chapter === L.chapter); if (first.n === L.n && !P.store.get('story.seen.' + L.chapter, false)) chapterIntro(L.chapter, play); else play(); });

  // ---------- Portada de capítulo ----------
  function chapterIntro(n, then) {
    const ch = ST.chapters[n - 1], lv = ST.levels.filter((x) => x.chapter === n), boss = lv.find((x) => x.boss), box = $('#chIntro');
    box.innerHTML = '<p class="eyebrow">Capítulo ' + n + ' de ' + ST.chapters.length + '</p><h2 class="ch-name">' + esc(ch.name) + '</h2><p class="ch-theme">' + esc(THEME[n] || ch.desc) + '</p>' +
      '<p class="dim">' + lv.length + ' láminas' + (boss ? ' · al final te espera <b>' + esc(P.BOSSES[boss.boss].name) + '</b>' : '') + (P.audio.MOODS && P.audio.MOODS[ch.mood] ? ' · música: ' + esc(P.audio.MOODS[ch.mood].name) : '') + '</p>' +
      '<button class="btn primary xl" id="chGo">Empezar</button>';
    UI.show('chapter'); P.audio.ui('unlock');
    $('#chGo').addEventListener('click', () => { P.store.set('story.seen.' + n, true); then(); }, { once: true });
  }

  // ---------- Tienda ----------
  let shopTab = 'boost';
  UI.renderShop = function () {
    coins(); const b = B.load(), lvl = UI.level(), items = S.catalog(), box = $('#shopBody');
    const tabs = [['boost', 'Potenciadores'], ['mood', 'Música'], ['mat', 'Materiales']];
    box.innerHTML = '<div class="seg shop-tabs" role="tablist">' + tabs.map(([k, l]) => '<button role="tab" aria-selected="' + (k === shopTab) + '" data-tab="' + k + '" class="' + (k === shopTab ? 'on' : '') + '">' + l + '</button>').join('') + '</div><div class="shop-grid"></div>';
    $$('[data-tab]', box).forEach((t) => t.addEventListener('click', () => { P.audio.click(); shopTab = t.dataset.tab; UI.renderShop(); }));
    const grid = $('.shop-grid', box);
    for (const it of items.filter((x) => x.group === shopTab)) {
      const owned = it.group === 'mood' ? !!b.owned.mood[it.id] : it.group === 'mat' ? !!b.owned.mat[it.id] || lvl >= it.unlock : false;
      const card = document.createElement('article'); card.className = 'item' + (owned ? ' owned' : '');
      const art = it.group === 'mat' ? '<canvas width="120" height="120" aria-hidden="true"></canvas>' : it.group === 'boost' ? '<i class="bi big bi-' + it.id + '" aria-hidden="true"></i>' : '<i class="bi big bi-mood" aria-hidden="true"></i>';
      card.innerHTML = art + '<div><b>' + esc(it.name) + '</b><p>' + esc(it.desc) + '</p>' + (it.group === 'boost' ? '<small>Tienes ' + b.boosts[it.id] + '</small>' : '') + '</div>' +
        '<div class="item-acts">' +
        (owned ? (it.group === 'mat' ? (P.settings.material === it.id ? '<em class="own">Equipado</em>' : '<button class="btn sm equip">Equipar</button>') : '<em class="own">' + (it.group === 'mood' ? 'Tuya' : 'Tuyo') + '</em>')
          : '<button class="btn sm buy" aria-label="Comprar ' + esc(it.name) + ' por ' + it.price + ' monedas"><span class="coin-ico" aria-hidden="true"></span>' + it.price + '</button>') +
        (it.group === 'mood' ? '<button class="btn ghost sm listen">Escuchar</button>' : '') +
        (it.group === 'mat' ? '<button class="btn ghost sm try">Probar</button>' : '') + '</div>' +
        (!owned && b.coins < it.price ? '<small class="short">Te faltan ' + (it.price - b.coins) + ' monedas</small>' : '');
      // Dos pasos para comprar: el primer toque pide confirmación durante 3 s, así no se compra sin querer.
      const buy = $('.buy', card); if (buy) { buy.disabled = b.coins < it.price; let armed = 0; buy.addEventListener('click', () => {
        if (!armed) { armed = setTimeout(() => { armed = 0; buy.classList.remove('armed'); buy.innerHTML = '<span class="coin-ico" aria-hidden="true"></span>' + it.price; }, 3000); buy.classList.add('armed'); buy.textContent = '¿Comprar? Toca otra vez'; return; }
        clearTimeout(armed); armed = 0; const r = S.buy(it.group, it.id, lvl); UI.toast(r.msg); P.audio.ui(r.ok ? 'buy' : 'deny'); if (r.ok) UI.renderShop(); }); }
      const eq = $('.equip', card); if (eq) eq.addEventListener('click', () => { P.settings.material = it.id; P.saveSettings(); P.audio.ui('unlock'); UI.toast(it.name.replace('Material · ', '') + ' equipado'); UI.renderShop(); });
      const tr = $('.try', card); if (tr) tr.addEventListener('click', () => { P.audio.musicStop(); P.sandboxUI.open({ preview: true, mat: it.id, back: 'shop' }); });
      const lis = $('.listen', card); if (lis) lis.addEventListener('click', () => { P.audio.resume(); P.audio.musicStop(); setTimeout(() => { P.audio.musicStart(+it.id); UI.toast('Sonando: ' + it.name.replace('Música · ', '') + '. Sal de la tienda para pararla.'); }, 50); });
      grid.appendChild(card);
      const cv = $('canvas', card); if (cv) { const c = cv.getContext('2d'); P.drawOrb(c, { id: 3, type: 'normal', age: 2, life: 9, color: it.id.length % 6, vis: 1, vx: 0, vy: 0 }, 60, 60, 44, 1, it.id, { preview: true }); }
    }
  };

  // ---------- Ajustes: ambiente musical ----------
  function moodOptions() {
    const sel = $('#setMood'); if (!sel) return;
    sel.innerHTML = '<option value="-1">Automático (cambia en cada partida)</option>' + P.audio.MOODS.map((m) => '<option value="' + m.i + '"' + (P.audio.moodAllowed(m.i) ? '' : ' disabled') + '>' + m.name + (P.audio.moodAllowed(m.i) ? '' : ' · en la tienda') + '</option>').join('');
    sel.value = String(P.settings.musicMood);
  }

  // ---------- Resultados ----------
  UI.storyResults = function (G, r) {
    const L = ST.levels[G.story - 1];
    $('#rMode').textContent = 'HISTORIA · LÁMINA ' + L.n + ' · ' + L.name.toUpperCase() + (r.quit ? '' : r.passed ? ' · SUPERADA' : G.overWhy === 'lives' ? ' · SIN VIDAS' : ' · NO SUPERADA') + (r.assisted ? ' · CON AYUDA' : '');
    const parts = r.parts.map(([l, v]) => '<span>' + esc(l) + ' <b>+' + v + '</b></span>').join('');
    let html = '<div class="story-res' + (r.passed ? ' won' : '') + '">' + stars(r.stars) +
      '<p>' + (r.quit ? 'Partida abandonada: no cuenta.' : r.passed && r.assisted ? 'Lámina superada con ayuda. Sin ayuda puedes ganar las tres estrellas.' : r.passed ? (r.stars > r.prevStars && r.prevStars ? '¡Mejoraste tu marca de estrellas!' : r.stars === 3 ? '¡Lámina perfecta!' : 'Lámina superada. Siguiente estrella: ' + fmt(L.stars[r.stars]) + ' puntos.') : 'Necesitas ' + fmt(L.stars[0]) + ' puntos para la primera estrella.') + '</p>' +
      (r.coins ? '<div class="coin-gain"><span class="coin-ico" aria-hidden="true"></span><b>+' + r.coins + '</b> monedas' + parts + '</div>' : '') + '</div>';
    if (r.chapterDone) { const w = r.chapterDone.reward; html += '<p class="gain">Capítulo <b>' + esc(r.chapterDone.name) + '</b> completo' + (w.mood != null ? ' · música <b>' + P.audio.MOODS[w.mood].name + '</b>' : '') + (w.mat ? ' · material <b>' + P.MATERIALS.find((m) => m.id === w.mat).name + '</b>' : '') + '</p>'; }
    $('#rStory').innerHTML = html;
    // Celebración: cada estrella ganada se estampa con su nota; los botones ya responden desde el primer momento.
    if (!r.quit && r.stars) {
      $$('#rStory .stars i.on').forEach((el, i) => { el.style.setProperty('--d', (0.25 + i * 0.28) + 's'); el.classList.add('stamp'); setTimeout(() => { if (document.body.dataset.screen === 'results') P.audio.ui('star', i); }, 250 + i * 280); });
      setTimeout(() => { if (document.body.dataset.screen === 'results') P.feel.haptic(r.stars === 3 ? 'record' : 'victory'); }, 250 + r.stars * 280);
    }
    $('#rNext').hidden = !r.next; $('#rMap').hidden = false; $('#rAgain').textContent = 'Reintentar';
    $('#rNext').onclick = () => { UI.openLevel(r.next); }; $('#rMap').onclick = () => UI.show('story');
  };
  UI.arcadeCoins = function (n) { $('#rStory').innerHTML = ''; $('#rNext').hidden = true; $('#rMap').hidden = true; $('#rAgain').textContent = 'Jugar otra vez'; if (n) $('#rUnlocks').insertAdjacentHTML('afterbegin', '<p class="gain coin-line"><span class="coin-ico" aria-hidden="true"></span><b>+' + n + '</b> monedas para la tienda</p>'); };

  // Cada pantalla nueva se dibuja al mostrarse; la tienda deja de sonar la música de prueba al salir.
  const show = UI.show;
  UI.show = function (id) {
    const was = document.body.dataset.screen; show(id);
    if (was === 'shop' && id !== 'shop' && id !== 'game') P.audio.musicStop();
    if (id === 'story') UI.renderStory(); else if (id === 'level') UI.renderLevel(); else if (id === 'shop') UI.renderShop(); else if (id === 'settings') moodOptions(); else if (id === 'home') { coins(); const t = B.totalStars(); $('#hStory').textContent = t ? t + ' / 90 estrellas' : '30 láminas con estrellas'; }
  };
  moodOptions();
})();
