/* POPLI registro local de errores: guarda en este dispositivo los últimos fallos de JavaScript para poder revisarlos
   (P.errors.list()). No sale del teléfono y no guarda datos del jugador: solo el mensaje recortado, sin textos entre
   comillas (pueden venir de una repetición importada), el nombre del archivo y la línea. Se carga antes que el resto. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  const KEY = 'popli.errors', MAX = 20, MAX_MSG = 160, MAX_FRAMES = 3;
  let list = null, busy = false, timer = null;

  // Una URL queda en su nombre de archivo (sin ruta, consulta ni fragmento); lo entrecomillado y los correos se tapan.
  function clean(s, max) {
    return String(s == null ? '' : s)
      .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s)'"]*/gi, (u) => {
        const pos = (u.match(/(?::\d+){1,2}$/) || [''])[0]; // conserva :línea:columna
        return (u.slice(0, u.length - pos.length).split(/[?#]/)[0].split('/').pop() || '?') + pos;
      })
      .replace(/(^|[\s(])(?:[A-Za-z]:)?(?:[\\/][^\s\\/():]+)+[\\/]([^\s\\/():]+)/g, '$1$2') // ruta sin esquema: solo el archivo
      .replace(/"[^"]*"|'[^']*'|`[^`]*`/g, '"…"')
      .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '…@…')
      .replace(/\s+/g, ' ').trim().slice(0, max);
  }
  const file = (u) => clean(u, 60).split(/[\\/]/).pop();
  function frames(stack) {
    return String(stack || '').split('\n').slice(1).map((l) => clean(l.replace(/^\s*at\s+/, ''), 80)).filter(Boolean).slice(0, MAX_FRAMES);
  }
  function load() {
    if (list) return list;
    try { const v = JSON.parse(root.localStorage.getItem(KEY)); list = Array.isArray(v) ? v.slice(-MAX) : []; } catch (e) { list = []; }
    return list;
  }
  function save() {
    timer = null;
    // Sin almacenamiento el registro sigue en memoria; nunca lanza ni marca el guardado del juego como roto.
    try { root.localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* solo memoria */ }
  }

  function record(err, kind, where) {
    if (busy) return null; // un fallo al registrar no vuelve a registrarse
    busy = true;
    try {
      const e = err && typeof err === 'object' ? err : { message: err == null ? '' : err };
      const entry = {
        at: new Date().toISOString(), kind: kind || 'error',
        msg: clean((e.name && e.name !== 'Error' ? e.name + ': ' : '') + (e.message != null ? e.message : ''), MAX_MSG) || 'Error sin mensaje',
        src: where && where.src ? file(where.src) : '', line: (where && where.line) | 0, col: (where && where.col) | 0,
        stack: frames(e.stack), screen: clean(root.document && root.document.body && root.document.body.dataset.screen || '', 20), n: 1,
      };
      if (!timer) list = null; // relee: "Borrar progreso y datos" también borra este registro
      const all = load(), last = all[all.length - 1];
      // El mismo fallo repetido (p. ej. en cada fotograma) suma al contador y se guarda como mucho una vez por segundo.
      if (last && last.kind === entry.kind && last.msg === entry.msg && last.src === entry.src && last.line === entry.line) {
        last.n = Math.min(1e9, (last.n | 0) + 1); last.at = entry.at;
        if (!timer && typeof root.setTimeout === 'function') timer = root.setTimeout(save, 1000);
        return last;
      }
      all.push(entry); if (all.length > MAX) all.splice(0, all.length - MAX);
      save(); return entry;
    } catch (x) { return null; } finally { busy = false; }
  }

  P.errors = {
    record,
    list: () => load().map((x) => Object.assign({}, x)),
    clear() { list = []; if (timer && typeof root.clearTimeout === 'function') root.clearTimeout(timer); timer = null; try { root.localStorage.removeItem(KEY); } catch (e) { /* solo memoria */ } },
    MAX,
  };

  if (typeof root.addEventListener === 'function') {
    root.addEventListener('error', (ev) => {
      if (!ev || ev.target && ev.target !== root && ev.target.tagName) return; // recursos que no cargan: no son fallos de JS
      record(ev.error || ev.message, 'error', { src: ev.filename, line: ev.lineno, col: ev.colno });
    });
    root.addEventListener('unhandledrejection', (ev) => record(ev && ev.reason, 'promesa'));
  }
})(typeof window !== 'undefined' ? window : globalThis);
