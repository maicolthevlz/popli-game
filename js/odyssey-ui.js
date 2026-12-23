/* POPLI Odyssey (interfaz): pantalla de la expedición, elección de mejoras y bloque de resultados.
   La expedición se guarda en el dispositivo (odyssey.run). Una ronda empezada y no terminada cuenta como perdida,
   para que no se pueda repetir una ronda hasta que salga bien. */
(function () {
  'use strict';
  const P = window.P, UI = P.UI, O = P.odyssey;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = UI.fmt;
  const KEY = 'odyssey.run', BEST = 'odyssey.best';

  // ---------- Persistencia ----------
  function valid(r) {
    return r && typeof r === 'object' && r.v === O.REV && Number.isInteger(r.seed) && Number.isInteger(r.round) && Array.isArray(r.log) && r.log.length <= O.ROUNDS &&
      O.validUser(O.userCfg(r)) && (r.offer == null || (Array.isArray(r.offer) && r.offer.every((k) => Object.hasOwn(O.PERKS, k)))) && Number.isFinite(r.total);
  }
  const load = () => { const r = P.store.get(KEY, null); return valid(r) ? r : null; };
  const save = (r) => P.store.set(KEY, r);
  function finishRun(run) {
    const coins = O.payout(run); save(run);
    const best = P.store.get(BEST, null), cleared = O.cleared(run);
    if (!best || cleared > best.cleared || (cleared === best.cleared && run.total > best.total)) P.store.set(BEST, { cleared, total: run.total, won: run.won, t: Date.now() });
    return coins;
  }
  // Una ronda que quedó a medias (se salió al menú o se cerró la app) termina la expedición.
  function settleAbandoned(run) {
    if (!run || run.over || !run.playing) return run;
    const G = P.app && P.app.G; if (G && G.mode === 'odyssey' && !G.over) return run; // sigue en juego (pausa)
    run.playing = false; run.log.push({ round: run.round, score: 0, target: O.TARGET[run.round] || 0, passed: false, boss: null, abandoned: true });
    run.over = true; run.lastCoins = finishRun(run); return run;
  }

  // ---------- Pantalla ----------
  const typeName = (t) => (P.TYPES[t] ? P.TYPES[t].name : t);
  function perkCard(id, lvl, pickable) {
    const D = O.PERKS[id], next = (lvl || 0) + (pickable ? 1 : 0);
    return '<button class="boost od-perk" data-perk="' + id + '"' + (pickable ? '' : ' disabled') + '><span class="bi od-perk-ico" data-k="' + id + '" aria-hidden="true"></span><b>' + esc(D.name) + (D.max > 1 ? ' ' + 'I'.repeat(Math.max(1, next)) : '') + '</b><span>' + esc(D.desc(Math.max(1, next))) + '</span>' + (pickable && lvl ? '<em>Sube de nivel</em>' : '') + '</button>';
  }
  function track(run) {
    let h = '<ol class="od-track" aria-label="Ronda ' + (run.round + 1) + ' de ' + O.ROUNDS + '">';
    for (let i = 0; i < O.ROUNDS; i++) { const l = run.log.find((x) => x.round === i), cls = l ? (l.passed ? 'done' : 'lost') : i === run.round && !run.over ? 'now' : ''; h += '<li class="' + cls + (O.isBoss(i) ? ' boss' : '') + '"><span>' + (O.isBoss(i) ? 'J' : i + 1) + '</span></li>'; }
    return h + '</ol>';
  }
  function roundPreview(run) {
    const c = O.cfg(O.userCfg(run)), items = [];
    if (c.boss) { const D = P.BOSSES[c.boss]; items.push('<li class="lv-new boss"><b>Jefe · ' + esc(D.name) + '</b><span>' + esc(D.intro) + '</span></li>'); }
    else items.push('<li class="lv-new"><b>Meta</b><span>' + fmt(c.target) + ' puntos en ' + c.dur + ' s. Si no llegas, la expedición termina.</span></li>');
    (c.behaviors || []).forEach((t) => items.push('<li class="lv-new"><b>' + esc(typeName(t)) + '</b><span>' + esc(P.TYPES[t].desc) + '</span></li>'));
    if (c.shifts) items.push('<li class="lv-new"><b>Alteraciones</b><span>' + c.shifts.map((k) => esc(P.SHIFTS[k].name.toLowerCase())).join(' y ') + ', con aviso antes.</span></li>');
    const bolitas = c.types.filter((t) => t !== 'normal').map(typeName).join(', ');
    return '<ul class="lv-news">' + items.join('') + '</ul><p class="dim small">Bolitas: ' + esc(bolitas) + ' · poderes: ' + c.powers.map(typeName).join(', ') + '.</p>';
  }
  function perksOwned(run) {
    const ks = Object.keys(run.perks); if (!ks.length) return '<p class="dim small">Aún no tienes mejoras: ganas una al superar cada ronda.</p>';
    return '<div class="chips od-owned">' + ks.map((k) => '<span class="chip"><span>' + esc(O.PERKS[k].name) + '</span><b>' + 'I'.repeat(run.perks[k]) + '</b></span>').join('') + '</div>';
  }
  function render() {
    const body = $('#odBody'); if (!body) return;
    const cn = $('#odCoins'); if (cn) cn.textContent = fmt(P.bank.coins());
    const run = settleAbandoned(load()), best = P.store.get(BEST, null);
    let h = '';
    if (!run || run.over) {
      if (run && run.over) {
        const cleared = O.cleared(run);
        h += '<p class="eyebrow">' + (run.won ? 'Expedición completada' : 'Expedición terminada') + '</p>' + track(run) +
          '<p class="od-sum"><b>' + cleared + '</b> de ' + O.ROUNDS + ' rondas · <b>' + fmt(run.total) + '</b> puntos</p>' + perksOwned(run) +
          (run.log.some((l) => l.abandoned) ? '<p class="dim small">La última ronda quedó a medias, así que cuenta como no superada.</p>' : '') +
          (run.lastCoins ? '<p class="gain coin-line"><span class="coin-ico" aria-hidden="true"></span><b>+' + run.lastCoins + '</b> monedas</p>' : '');
      } else h += '<p class="lv-tip">Seis rondas cortas y un jefe. Cada ronda tiene una meta de puntos: si no llegas, la expedición termina. Al superar una ronda eliges 1 de 3 mejoras.</p>';
      h += (best ? '<p class="dim">Tu mejor expedición: <b>' + best.cleared + '</b> rondas' + (best.won ? ' (jefe vencido)' : '') + ' · ' + fmt(best.total) + ' puntos</p>' : '') +
        '<p class="dim small">Hasta ' + O.COIN_CAP + ' monedas por expedición, al terminarla.</p>' +
        '<div class="od-actions"><button class="btn primary xl" id="odNew">Nueva expedición</button><button class="btn" id="odDaily">Expedición del día <small>La misma ruta para todos hoy</small></button></div>';
    } else if (run.offer && run.offer.length) {
      h += '<p class="eyebrow">Ronda ' + run.round + ' superada</p>' + track(run) + '<h3>Elige una mejora</h3><div class="boosts od-offer">' + run.offer.map((k) => perkCard(k, run.perks[k], true)).join('') + '</div>' + perksOwned(run);
    } else {
      h += '<p class="eyebrow">' + (O.isBoss(run.round) ? 'Ronda final' : 'Ronda ' + (run.round + 1) + ' de ' + O.ROUNDS) + ' · ' + fmt(run.total) + ' puntos</p>' + track(run) + roundPreview(run) + '<h3>Tus mejoras</h3>' + perksOwned(run) +
        '<div class="od-actions"><button class="btn primary xl" id="odPlay">' + (O.isBoss(run.round) ? 'Enfrentar al jefe' : 'Jugar la ronda ' + (run.round + 1)) + '</button><button class="btn ghost sm" id="odGiveUp">Terminar la expedición</button></div>';
    }
    body.innerHTML = h;
    const on = (id, fn) => { const b = $(id, body); if (b) b.addEventListener('click', () => { P.audio.resume(); P.audio.click(); fn(); }); };
    on('#odNew', () => { save(O.newRun((Math.random() * 4294967296) >>> 0)); render(); });
    on('#odDaily', () => { save(O.newRun(P.hashStr('odyssey-day-' + UI.dayKey()) >>> 0)); render(); });
    on('#odPlay', () => { const r = load(); if (!r || r.over) return render(); r.playing = true; save(r); P.app.start('odyssey', { run: r }); });
    // Terminar pide un segundo toque (como las compras): evita perder la expedición por accidente.
    const gu = $('#odGiveUp', body); let armed = 0;
    if (gu) gu.addEventListener('click', () => { P.audio.click(); if (Date.now() - armed > 3000) { armed = Date.now(); gu.textContent = '¿Seguro? Toca otra vez'; return; } const r = load(); if (!r || r.over) return render(); r.over = true; r.lastCoins = finishRun(r); render(); });
    $$('[data-perk]', body).forEach((b) => b.addEventListener('click', () => { const r = load(); if (r && O.pick(r, b.dataset.perk)) { P.audio.ui('unlock'); P.feel.haptic('power'); save(r); } render(); }));
  }
  UI.renderOdyssey = render;

  // Llamado por main.js al terminar una ronda. Devuelve el estado de la expedición tras apuntarla.
  UI.odysseyRound = function (G) {
    const run = load(); if (!run || run.over) return null;
    run.playing = false; const status = O.record(run, G); if (status === 'won' || status === 'lost') run.lastCoins = finishRun(run); else save(run);
    return { run, status };
  };
  UI.odysseyResults = function (G, r) {
    const last = r.run.log[r.run.log.length - 1], boss = G.cfg.boss && P.BOSSES[G.cfg.boss];
    $('#rMode').textContent = 'ODYSSEY · ' + (boss ? 'JEFE · ' + boss.name.toUpperCase() : 'RONDA ' + (last.round + 1)) + (last.passed ? ' · SUPERADA' : ' · NO SUPERADA');
    const msg = r.status === 'won' ? '¡Expedición completada! Venciste a ' + esc(boss ? boss.name : 'el jefe') + '.' :
      r.status === 'lost' ? (boss ? 'El jefe resistió.' : 'Te faltaron ' + fmt(Math.max(0, last.target - last.score)) + ' puntos para la meta de ' + fmt(last.target) + '.') + ' La expedición termina.' :
      'Meta de ' + fmt(last.target) + ' superada. Ahora elige una mejora.';
    $('#rStory').innerHTML = '<div class="story-res od-res' + (last.passed ? ' won' : '') + '">' + track(r.run) + '<p>' + msg + '</p>' +
      (r.run.lastCoins ? '<div class="coin-gain"><span class="coin-ico" aria-hidden="true"></span><b>+' + r.run.lastCoins + '</b> monedas</div>' : '') + '</div>';
    $('#rNext').hidden = true; $('#rMap').hidden = true; $('#rAgain').textContent = r.run.over ? 'Ver la expedición' : 'Seguir la expedición';
  };

  const show = UI.show;
  UI.show = function (id) { show(id); if (id === 'odyssey') render(); };
})();
