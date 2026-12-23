/* POPLI duelo local (interfaz): elegir modo y nombres, pasar el teléfono entre turnos y ver quién gana. */
(function () {
  'use strict';
  const P = window.P, UI = P.UI, D = P.duel;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = UI.fmt, KEY = 'duel';
  const INFO = { rush: '30 s. Cada acierto da un poco de tiempo.', classic: '90 s. La experiencia original.', chaos: '90 s. Las reglas cambian sin parar.' };
  let pick = 'rush';

  function valid(d) { return d && D.MODES.includes(d.mode) && Array.isArray(d.names) && d.names.length === 2 && Array.isArray(d.results) && Number.isInteger(d.turn) && d.turn >= 0 && d.turn <= 2 && Number.isInteger(d.seed); }
  const load = () => { const d = P.store.get(KEY, null); return valid(d) ? d : null; };
  const save = (d) => P.store.set(KEY, d);
  // Un turno que quedó a medias (se salió al menú o se cerró la app) cuenta con 0 puntos.
  function settle(d) {
    if (!d || !d.playing) return d;
    const G = P.app && P.app.G; if (G && G.duel && !G.over) return d;
    D.record(d, null); save(d); return d;
  }

  function setupHtml(d) {
    return '<p class="lead">Dos personas, un teléfono. Jugáis por turnos el mismo modo con la misma semilla: la partida empieza igual para las dos. Gana quien haga más puntos (en empate, más precisión).</p>' +
      '<h3>Modo</h3><div class="boosts du-modes">' + D.MODES.map((m) => '<button class="boost' + (m === pick ? ' on' : '') + '" data-dmode="' + m + '" aria-pressed="' + (m === pick) + '"><b>' + esc(P.MODES[m].name) + '</b><span>' + esc(INFO[m]) + '</span></button>').join('') + '</div>' +
      '<div class="du-names"><label class="row tr-name"><span>Primero</span><input id="duA" maxlength="16" autocomplete="off" value="' + esc(d ? d.names[0] : '') + '" placeholder="Jugador 1"></label>' +
      '<label class="row tr-name"><span>Segundo</span><input id="duB" maxlength="16" autocomplete="off" value="' + esc(d ? d.names[1] : '') + '" placeholder="Jugador 2"></label></div>' +
      '<button class="btn primary xl" id="duStart">Empezar duelo</button><p class="dim small">No da monedas ni cuenta para tus récords.</p>';
  }
  function scoreLine(d, i) { const r = d.results[i]; return r ? '<b>' + fmt(r.score) + '</b> puntos' + (r.abandoned ? ' (turno abandonado)' : ' · ' + Math.round(r.acc * 100) + ' % precisión · combo ' + r.combo) : '<span class="dim">pendiente</span>'; }
  function render() {
    const body = $('#duBody'); if (!body) return;
    const d = settle(load());
    if (!d) { body.innerHTML = setupHtml(null); wireSetup(body); return; }
    const series = d.round > 1 || d.wins[0] || d.wins[1] ? '<p class="dim">Serie: ' + esc(d.names[0]) + ' ' + d.wins[0] + ' – ' + d.wins[1] + ' ' + esc(d.names[1]) + '</p>' : '';
    if (!D.done(d)) {
      const who = D.current(d), other = d.order[0] === who ? null : d.order[0];
      body.innerHTML = '<p class="eyebrow">' + esc(P.MODES[d.mode].name) + ' · duelo ' + d.round + ' · turno ' + (d.turn + 1) + ' de 2</p>' +
        '<div class="du-turn"><span>Turno de</span><b>' + esc(d.names[who]) + '</b></div>' +
        '<p>' + (d.turn === 0 ? 'Pásale el teléfono. Cuando esté lista, que pulse Jugar.' : esc(d.names[other]) + ' hizo ' + fmt(d.results[other].score) + ' puntos. ¿Lo superas?') + '</p>' + series +
        '<button class="btn primary xl" id="duPlay">Jugar</button><button class="btn ghost sm" id="duCancel">Cancelar el duelo</button>';
      $('#duPlay', body).addEventListener('click', () => { const x = load(); if (!x || !D.begin(x)) return render(); save(x); P.app.start(x.mode, { duel: x }); });
      armCancel(body);
      return;
    }
    const w = D.winner(d);
    body.innerHTML = '<p class="eyebrow">' + esc(P.MODES[d.mode].name) + ' · duelo ' + d.round + '</p>' +
      '<div class="du-turn win"><span>' + (w < 0 ? 'Resultado' : 'Gana') + '</span><b>' + (w < 0 ? 'Empate' : esc(d.names[w])) + '</b></div>' +
      '<ul class="du-res">' + [0, 1].map((i) => '<li class="' + (i === w ? 'won' : '') + '"><b>' + esc(d.names[i]) + '</b><span>' + scoreLine(d, i) + '</span></li>').join('') + '</ul>' + series +
      '<div class="tr-actions"><button class="btn primary xl" id="duAgain">Revancha</button><button class="btn" id="duNew">Otro duelo</button></div>' +
      '<p class="dim small">En la revancha empieza ' + esc(d.names[d.order[1]]) + ', con una partida nueva.</p>';
    if (w >= 0) { P.audio.ui('record'); P.feel.haptic('victory'); }
    $('#duAgain', body).addEventListener('click', () => { P.audio.click(); save(D.rematch(d, (Math.random() * 4294967296) >>> 0)); render(); });
    $('#duNew', body).addEventListener('click', () => { P.audio.click(); pick = d.mode; P.store.set(KEY, null); body.innerHTML = setupHtml(d); wireSetup(body); });
  }
  function armCancel(body) {
    const b = $('#duCancel', body); let armed = 0;
    b.addEventListener('click', () => { P.audio.click(); if (Date.now() - armed > 3000) { armed = Date.now(); b.textContent = '¿Seguro? Toca otra vez'; return; } P.store.set(KEY, null); render(); });
  }
  function wireSetup(body) {
    $$('[data-dmode]', body).forEach((b) => b.addEventListener('click', () => { P.audio.click(); pick = b.dataset.dmode; $$('[data-dmode]', body).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); }));
    $('#duStart', body).addEventListener('click', () => { P.audio.click(); save(D.create(pick, [$('#duA', body).value, $('#duB', body).value], (Math.random() * 4294967296) >>> 0)); render(); });
  }
  UI.renderDuel = render;
  // Llamado por main.js al terminar un turno.
  UI.duelTurn = function (G) { const d = load(); if (!d || !d.playing) return; D.record(d, G); save(d); };

  const show = UI.show;
  UI.show = function (id) { show(id); if (id === 'duel') render(); };
})();
