/* POPLI taller (interfaz): formulario del Entrenamiento ampliado, retos guardados, importar y compartir códigos. */
(function () {
  'use strict';
  const P = window.P, UI = P.UI, C = P.creator;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const name = (t) => (P.TYPES[t] ? P.TYPES[t].name : t);
  let editing = null; // id del reto que se edita, o null si es uno nuevo

  // ---------- Formulario ----------
  function formHtml(c) {
    const rng = (k, label, f) => { const b = C.BOUNDS[k]; return '<label class="row"><span>' + label + '</span><input type="range" data-k="' + k + '" min="' + b[0] + '" max="' + b[1] + '" step="' + b[2] + '" value="' + c[k] + '"><output>' + f(c[k]) + '</output></label>'; };
    const pct = (v) => Math.round(v * 100) + '%', x = (v) => '×' + (+v).toFixed(1), id = (v) => String(v), lv = (v) => (+v ? v : 'sin vidas');
    const chks = (list, key, sel) => '<div class="types">' + list.map((t) => '<label class="chk"><input type="checkbox" data-' + key + '="' + t + '"' + (sel.includes(t) ? ' checked' : '') + '><span>' + esc(name(t)) + '</span></label>').join('') + '</div>';
    return rng('fixedD', 'Dificultad fija', pct) + rng('colors', 'Colores', id) + rng('sizeMul', 'Tamaño', x) + rng('speedMul', 'Velocidad', x) + rng('spawnMul', 'Densidad', x) + rng('dur', 'Duración (s)', id) + rng('lives', 'Vidas', lv) +
      '<label class="chk tr-grav"><input type="checkbox" id="trGrav"' + (c.gravity ? ' checked' : '') + '><span>Gravedad: caen, botan y ruedan</span></label>' +
      '<h4>Bolitas</h4>' + chks(C.TYPES, 't', c.types) +
      '<h4>Bolitas desafiantes <small>(hasta ' + C.MAX_BEHAV + ')</small></h4>' + chks(C.BEHAV, 'b', c.behaviors) +
      '<h4>Poderes</h4>' + chks(C.POWERS, 'p', c.powers);
  }
  function readForm() {
    const box = $('#trForm'), c = {};
    $$('input[type=range]', box).forEach((r) => (c[r.dataset.k] = +r.value));
    c.types = $$('input[data-t]', box).filter((i) => i.checked).map((i) => i.dataset.t);
    c.behaviors = $$('input[data-b]', box).filter((i) => i.checked).map((i) => i.dataset.b);
    c.powers = $$('input[data-p]', box).filter((i) => i.checked).map((i) => i.dataset.p);
    c.gravity = !!($('#trGrav') && $('#trGrav').checked);
    return c;
  }
  function checkForm() {
    const c = readForm(), v = C.validate(c), out = $('#trCheck'); if (!out) return v;
    out.innerHTML = v.errors.map((e) => '<span class="bad">' + esc(e) + '</span>').concat(v.warnings.map((w) => '<span>' + esc(w) + '</span>')).join('<br>') || '<span class="dim">' + esc(C.summary(c)) + '</span>';
    $('#trStart').disabled = !v.ok; $('#trSave').disabled = !v.ok;
    return v;
  }
  function fillForm(c, title) {
    $('#trForm').innerHTML = formHtml(c); $('#trFormTitle').textContent = title;
    $$('#trForm input[type=range]').forEach((r) => r.addEventListener('input', () => { const o = r.nextElementSibling, k = r.dataset.k, v = +r.value; o.textContent = k === 'fixedD' ? Math.round(v * 100) + '%' : /Mul/.test(k) ? '×' + v.toFixed(1) : k === 'lives' && !v ? 'sin vidas' : String(v); checkForm(); }));
    $$('#trForm input[type=checkbox]').forEach((i) => i.addEventListener('change', () => {
      if (i.dataset.b && i.checked && $$('#trForm input[data-b]').filter((x) => x.checked).length > C.MAX_BEHAV) { i.checked = false; UI.toast('Como mucho ' + C.MAX_BEHAV + ' bolitas desafiantes a la vez'); }
      checkForm();
    }));
    checkForm();
  }

  // ---------- Retos guardados ----------
  function savedHtml() {
    const list = C.list(P.store);
    let h = '<div class="tr-import"><input id="trCode" type="text" maxlength="96" autocomplete="off" spellcheck="false" placeholder="Pega un código PPLC1-…" aria-label="Código de reto del taller"><button class="btn sm" id="trImport">Importar</button></div>';
    if (!list.length) return h + '<p class="dim small">Aún no has guardado retos. Configura uno abajo y pulsa Guardar.</p>';
    return h + '<ul class="tr-saved">' + list.map((it) => '<li data-id="' + esc(it.id) + '"><div><b>' + esc(it.name) + '</b><span class="dim small">' + esc(C.summary(it.cfg)) + '</span></div>' +
      '<div class="tr-btns"><button class="btn sm primary" data-a="play">Jugar</button><button class="btn sm" data-a="edit">Editar</button><button class="btn sm" data-a="dup">Duplicar</button><button class="btn sm" data-a="share">Compartir</button><button class="btn sm ghost" data-a="del">Borrar</button></div><p class="tr-code" hidden></p></li>').join('') + '</ul>';
  }
  function renderSaved() {
    const box = $('#trSaved'); if (!box) return; box.innerHTML = savedHtml();
    $('#trImport', box).addEventListener('click', () => {
      try { const d = C.decode($('#trCode', box).value); C.save(P.store, { name: 'Reto importado', cfg: d.cfg, seed: d.seed }); UI.toast('Reto importado: aparece en tu lista'); renderSaved(); }
      catch (e) { UI.toast(e.message); }
    });
    $$('.tr-saved li', box).forEach((li) => {
      const id = li.dataset.id, it = () => C.list(P.store).find((x) => x.id === id); let armed = 0;
      $$('[data-a]', li).forEach((b) => b.addEventListener('click', () => {
        P.audio.click(); const item = it(); if (!item) return renderSaved();
        const a = b.dataset.a;
        if (a === 'play') P.app.start('training', { cfg: C.gameCfg(item.cfg), seed: item.seed });
        else if (a === 'edit') { editing = id; $('#trName').value = item.name; fillForm(C.normalize(item.cfg), 'Editar: ' + item.name); $('#trName').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        else if (a === 'dup') { try { C.duplicate(P.store, id); renderSaved(); } catch (e) { UI.toast(e.message); } }
        else if (a === 'share') {
          const code = C.encode(item.cfg, item.seed), p = $('.tr-code', li); p.hidden = false; p.innerHTML = '<code>' + esc(code) + '</code> <span class="dim small">Misma semilla y mismas reglas para quien lo juegue.</span>';
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(() => UI.toast('Código copiado'), () => {});
        } else if (a === 'del') {
          if (Date.now() - armed > 3000) { armed = Date.now(); b.textContent = '¿Seguro?'; return; }
          C.remove(P.store, id); if (editing === id) editing = null; renderSaved();
        }
      }));
    });
  }

  // Sustituye el formulario de Entrenamiento de ui.js (mismo almacén 'training' para recordar la última configuración).
  UI.renderTraining = function () {
    const last = P.store.get('training', null), c = last && last.types ? C.fromGameCfg(last.fixedD != null ? last : { fixedD: last.d, colors: last.colors, sizeMul: last.size, speedMul: last.speed, spawnMul: last.dens, dur: last.dur, types: last.types }) : C.DEFAULT();
    editing = null; $('#trName').value = ''; fillForm(c, 'Nuevo reto'); renderSaved();
  };
  // Devuelve la configuración del formulario para createGame, o null si no es válida.
  UI.readTraining = function () {
    const c = readForm(), v = C.validate(c); if (!v.ok) { UI.toast(v.errors[0]); return null; }
    const g = C.gameCfg(c); P.store.set('training', g); return g;
  };
  function wire() {
    const save = $('#trSave'); if (!save || save.dataset.wired) return; save.dataset.wired = '1';
    save.addEventListener('click', () => {
      P.audio.click(); const v = checkForm(); if (!v.ok) return;
      try { const prev = editing && C.list(P.store).find((x) => x.id === editing), e = C.save(P.store, { id: editing || undefined, name: $('#trName').value, cfg: readForm(), seed: prev ? prev.seed : undefined }); editing = e.id; $('#trFormTitle').textContent = 'Editar: ' + e.name; UI.toast('Reto guardado'); renderSaved(); }
      catch (e) { UI.toast(e.message); }
    });
    $('#trNew').addEventListener('click', () => { P.audio.click(); editing = null; $('#trName').value = ''; fillForm(C.DEFAULT(), 'Nuevo reto'); });
  }
  const show = UI.show;
  UI.show = function (id) { show(id); if (id === 'training') { wire(); UI.renderTraining(); } };
})();
