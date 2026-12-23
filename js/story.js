/* POPLI historia: 30 niveles con estrellas, monedas, tienda y desbloqueables. Sin DOM: se prueba en node.
   Un nivel es una configuración de la simulación (sim.js) más tres metas de puntos para 1, 2 y 3 estrellas. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});

  // Cinco capítulos de seis niveles. Cada capítulo tiene su ambiente musical (audio.js, MOODS) y su premio.
  const CHAPTERS = [
    { n: 1, name: 'Papel', mood: 0, desc: 'Lo básico: colores, bombas y tus primeras monedas.', reward: { coins: 100, mood: 1 } },
    { n: 2, name: 'Lluvia', mood: 1, desc: 'Escudos, divisibles, doradas y el primer rayo.', reward: { coins: 120, mood: 2, mat: 'water' } },
    { n: 3, name: 'Jardín', mood: 2, desc: 'Fantasmas, secuencias, hielo y el reloj.', reward: { coins: 150, mood: 3, mat: 'galaxy' } },
    { n: 4, name: 'Noche', mood: 3, desc: 'Mutantes, prismas, arcoíris y diamantes.', reward: { coins: 180, mood: 4, mat: 'energy' } },
    { n: 5, name: 'Marea', mood: 4, desc: 'Vidas, enlaces, anclas y la gran tirada final.', reward: { coins: 300, mat: 'diamond' } },
  ];
  const N = ['normal'], NF = ['normal', 'fast'], NFB = ['normal', 'fast', 'bomb'], ALL = ['single', 'double', 'forbidden', 'sequence'];
  // stars: puntos para 1, 2 y 3 estrellas, calibrados con bots que se equivocan como una persona (cinco perfiles,
  // de principiante a experto): node tools/story-calibrate.js vuelve a calcularlos. No sustituye a jugadores reales.
  const LEVELS = [
    // Capítulo 1 · Papel
    { name: 'Primera tinta', tip: 'Toca solo el color que se indica arriba. Las demás son trampa.', cfg: { dur: 45, colors: 4, types: N, rules: ['single'], dMax: 0.2 } },
    { name: 'Doble tirada', tip: 'A veces valen dos colores a la vez.', cfg: { dur: 50, colors: 4, types: N, rules: ['single', 'double'], gate: { double: 0 }, dMax: 0.3 } },
    { name: 'Veloces', tip: 'Las veloces cruzan rebotando: apunta un poco por delante.', cfg: { dur: 50, colors: 4, types: NF, rules: ['single', 'double'], gate: { double: 0 }, dMax: 0.35 } },
    { name: 'Monedas', tip: 'Las monedas siempre son válidas. Guárdalas para la tienda.', cfg: { dur: 50, types: NF, rules: ['single', 'double'], gate: { double: 0 }, dMax: 0.35, powers: ['coin'], powerEvery: 5 } },
    { name: 'Cuidado, bomba', tip: 'Nunca toques una bomba: resta puntos y rompe el combo.', cfg: { dur: 55, types: NFB, rules: ['single', 'double'], gate: { double: 0 }, dMax: 0.4, powers: ['coin'], powerEvery: 7 } },
    { name: 'Prensa llena', tip: 'Más bolitas a la vez. Respira y elige.', cfg: { dur: 60, types: NFB.concat('splitter'), rules: ['single', 'double'], gate: { double: 0 }, dMax: 0.45, spawnMul: 1.15, powers: ['coin', 'shield'] } },
    // Capítulo 2 · Lluvia
    { name: 'Escudo', tip: 'El escudo perdona tu próximo error. Puedes guardar dos.', cfg: { dur: 55, types: NFB, rules: ['single', 'double'], dMax: 0.45, powers: ['shield', 'coin'], powerEvery: 6 } },
    { name: 'Divisibles', tip: 'Al romperla suelta tres mini-bolitas: atrápalas.', cfg: { dur: 55, types: ['normal', 'splitter', 'bomb'], rules: ['single', 'double'], dMax: 0.45, powers: ['coin'] } },
    { name: 'Doradas', tip: 'La dorada duplica tus puntos durante 6 segundos.', cfg: { dur: 60, types: NFB.concat('golden'), rules: ['single', 'double'], dMax: 0.5, powers: ['coin', 'shield'], behaviors: ['pulse'] }, news: ['pulse'] },
    { name: 'Prohibido', tip: 'Hay un color que no debes tocar nunca mientras dure la regla.', cfg: { dur: 60, types: NFB, rules: ['single', 'double', 'forbidden'], gate: { forbidden: 0 }, dMax: 0.5, powers: ['shield', 'coin'] } },
    { name: 'Rayo', tip: 'El rayo revienta de golpe todas las bolitas válidas de su color.', cfg: { dur: 60, types: NFB.concat('splitter'), rules: ['single', 'double'], dMax: 0.5, powers: ['bolt', 'coin'], powerEvery: 6 } },
    { name: 'Tormenta', tip: 'Jefe: Solaris. Rompe sus guardianes y golpéalo mientras su aro naranja se vacía. Sus ondas empujan a todas.', boss: 'solaris', cfg: { boss: 'solaris', spawnMul: 0.8, dur: 70, types: NFB.concat('splitter', 'golden'), rules: ['single', 'double', 'forbidden'], gate: { forbidden: 0.3 }, dMax: 0.55, powers: ['bolt', 'shield', 'coin'], behaviors: ['pulse'] } },
    // Capítulo 3 · Jardín
    { name: 'Fantasmas', tip: 'Los fantasmas parpadean: solo se pueden tocar cuando se ven. Los ecos vuelven una vez tras reventarlos.', cfg: { dur: 60, types: ['normal', 'ghost', 'bomb'], rules: ['single', 'double'], dMax: 0.5, powers: ['coin'], behaviors: ['echo'] }, news: ['echo'] },
    { name: 'En orden', tip: 'Secuencia: toca los colores en el orden que se indica.', cfg: { dur: 60, types: NF, rules: ['single', 'sequence'], gate: { sequence: 0 }, dMax: 0.5, powers: ['shield', 'coin'] } },
    { name: 'Congeladas', tip: 'El hielo necesita tres toques. El rayo lo rompe de una vez.', cfg: { dur: 60, types: ['normal', 'frozen', 'bomb'], rules: ['single', 'double'], dMax: 0.55, powers: ['bolt', 'coin'], behaviors: ['echo'] } },
    { name: 'Reloj', tip: 'El reloj pone todo a media velocidad y te da 4 segundos más.', cfg: { dur: 60, types: NFB.concat('splitter'), rules: ['single', 'double'], dMax: 0.6, spawnMul: 1.25, powers: ['clock', 'coin'], powerEvery: 7, behaviors: ['magnet'] }, news: ['magnet'] },
    { name: 'Gravedad', tip: 'Aquí las bolitas caen, botan y ruedan.', cfg: { dur: 60, types: ['normal', 'bomb', 'splitter'], rules: ['single', 'double'], dMax: 0.5, gravity: true, powers: ['coin'] } },
    { name: 'Jardín en flor', tip: 'Jefe: Prisma. Solo valen sus guardianes de trazo lleno; las copias punteadas con × son trampa.', boss: 'prisma', cfg: { boss: 'prisma', spawnMul: 0.8, dur: 70, types: ['normal', 'fast', 'ghost', 'frozen', 'bomb', 'splitter'], rules: ['single', 'double', 'sequence'], gate: { sequence: 0.35 }, dMax: 0.62, powers: ['clock', 'bolt', 'shield', 'coin'], behaviors: ['magnet'] } },
    // Capítulo 4 · Noche
    { name: 'Mutantes', tip: 'La mutante cambia de color una vez. Un aro avisa antes.', cfg: { dur: 60, types: ['normal', 'mutant', 'bomb'], rules: ['single', 'double'], dMax: 0.6, powers: ['coin', 'shield'], behaviors: ['evasive'] }, news: ['evasive'] },
    { name: 'Prismas', tip: 'El prisma recorre colores: tócalo cuando muestre el tuyo. La ninja suelta humo y reaparece lejos.', cfg: { dur: 60, types: ['normal', 'prism', 'bomb'], rules: ['single', 'double'], dMax: 0.6, powers: ['rainbow', 'coin'], behaviors: ['ninja'] }, news: ['ninja'] },
    { name: 'Arcoíris', tip: 'El arcoíris siempre vale y sube el combo 4 de golpe.', cfg: { dur: 60, types: NFB.concat('prism'), rules: ['single', 'double', 'forbidden'], gate: { forbidden: 0.2 }, dMax: 0.6, powers: ['rainbow', 'coin'], powerEvery: 6 } },
    { name: 'Al compás', tip: 'Toca cuando el aro se cierre, al ritmo de la música.', cfg: { dur: 60, rhythm: true, bpm: 100, rules: ['single', 'double'], dMax: 0.5 } },
    { name: 'Diamantes', tip: 'Pequeños, rapidísimos y valen 500. Atento a la marea lenta: es tu momento.', cfg: { dur: 60, types: ['normal', 'fast', 'diamond', 'bomb'], rules: ['single', 'double'], dMax: 0.65, powers: ['clock', 'coin'], behaviors: ['ninja'], shifts: ['slow'], shiftFirst: 14, shiftEvery: 16 }, news: ['shift'] },
    { name: 'Medianoche', tip: 'Jefe: Void. Atrae a las bolitas y se traga las que tocan su núcleo. Rompe sus guardianes rápido.', boss: 'void', cfg: { boss: 'void', spawnMul: 0.8, dur: 75, types: ['normal', 'fast', 'mutant', 'prism', 'diamond', 'bomb', 'golden'], rules: ['single', 'double', 'forbidden'], dMax: 0.68, powers: ['rainbow', 'clock', 'bolt', 'shield', 'coin'], behaviors: ['evasive', 'pulse'] } },
    // Capítulo 5 · Marea
    { name: 'Tres vidas', tip: 'Tienes 3 vidas: cada error o bolita válida que se escapa cuesta una. Empiezas con un escudo.', cfg: { dur: 50, lives: 3, types: NFB, rules: ['single', 'double'], dMax: 0.38, spawnMul: 0.85, shield: 1, powers: ['shield', 'coin'], powerEvery: 5 } },
    { name: 'Enlaces', tip: 'Grupo enlazado: tócalas todas en menos de medio segundo. La marea cambia de ritmo: lee el aviso.', cfg: { dur: 60, link: true, types: NF, rules: ['single', 'double'], dMax: 0.55, powers: ['coin'], shifts: ['slow', 'fast'], shiftFirst: 12 } },
    { name: 'Anclas', tip: 'Mantén pulsada el ancla hasta que se cierre su aro. La tragona engorda con las pequeñas: revienta y suelta todo.', cfg: { dur: 60, hold: true, types: NFB, rules: ['single', 'double'], dMax: 0.55, powers: ['coin', 'shield'], behaviors: ['glutton'] }, news: ['glutton'] },
    { name: 'Palabras', tip: 'La palabra dice un color y la tinta es otro. Lee la instrucción. Viento y lupa a ratos.', cfg: { dur: 60, types: NF, rules: ['word', 'single'], gate: { word: 0 }, dMax: 0.55, powers: ['shield', 'coin'], behaviors: ['glutton'], shifts: ['wind', 'big'], shiftFirst: 14 } },
    { name: 'Marejada', tip: 'Cinco vidas, un escudo de salida, ritmo alto y todos los poderes.', cfg: { dur: 70, lives: 5, types: ['normal', 'fast', 'ghost', 'mutant', 'splitter', 'bomb', 'golden'], rules: ALL, dMax: 0.5, spawnMul: 0.85, shield: 1, powers: ['shield', 'rainbow', 'clock', 'bolt', 'coin'], powerEvery: 6, behaviors: ['magnet', 'evasive'] } },
    { name: 'Gran tirada', tip: 'Jefe final: Leviatán. Rompe sus guardianes en orden (1, 2, 3…) y golpéalo. Todo lo aprendido, 90 segundos.', boss: 'leviathan', cfg: { boss: 'leviathan', spawnMul: 0.8, dur: 90, link: true, hold: true, types: ['normal', 'fast', 'ghost', 'mutant', 'splitter', 'prism', 'frozen', 'diamond', 'bomb', 'golden'], rules: ALL, dMax: 0.8, powers: ['rainbow', 'clock', 'bolt', 'shield', 'coin'], behaviors: ['ninja', 'echo', 'pulse'] } },
  ];
  const STARS = [[6100,55600,86300],[6600,56700,108800],[7200,56600,119700],[6700,69800,116500],[4300,22500,38600],[5500,29300,89500],[4800,39800,80700],[3800,21200,47500],[8700,56900,141300],[5400,29200,61600],[6600,27300,59900],[14400,30300,41500],[6300,29400,52500],[12400,55800,153300],[6000,24900,58200],[5800,33900,80800],[6000,25000,51800],[16300,25900,36500],[6000,32200,84500],[6800,28200,61700],[5600,29000,48500],[5700,7400,10000],[7200,40400,73500],[22500,35700,52600],[14900,73700,83100],[7900,21100,30400],[5900,23400,42300],[9400,49500,169500],[20400,176400,285000],[23500,31300,36100]];
  LEVELS.forEach((L, i) => { L.n = i + 1; L.chapter = Math.floor(i / 6) + 1; L.stars = STARS[i]; L.cfg.ramp = L.cfg.ramp || Math.max(20, (L.cfg.dur || 60) * 0.75); });

  P.STORY = { chapters: CHAPTERS, levels: LEVELS };
  // Versión de las reglas de las láminas: sube cada vez que cambia una lámina, y las repeticiones de otra versión se rechazan
  // en vez de reproducirse con reglas distintas. 1: primeras 30 láminas. 2: bolitas desafiantes. 3: ninja, eco, tragona, jefes y alteraciones.
  P.STORY_REV = 3;
  // Potenciadores que se compran en la tienda y se gastan al empezar un nivel. Van en la configuración de la
  // partida, así la repetición los reproduce igual.
  const BOOSTS = {
    shield: { name: 'Escudo inicial', desc: 'Empiezas con un escudo que perdona un error.', price: 60 },
    time: { name: '+10 segundos', desc: 'El nivel dura 10 segundos más.', price: 50 },
    slow: { name: 'Arranque lento', desc: 'Los primeros 8 segundos van a media velocidad.', price: 40 },
    power: { name: 'Más poderes', desc: 'Las bolitas con poder salen antes y más a menudo.', price: 70 },
  };
  P.STORY.boosts = BOOSTS;

  // Configuración de la simulación para {level, boosts}. Devuelve null si no es un nivel válido.
  P.storyCfg = function (user) {
    const L = user && LEVELS[(user.level | 0) - 1]; if (!L) return null;
    const c = JSON.parse(JSON.stringify(L.cfg)), b = Array.isArray(user.boosts) ? user.boosts : [];
    if (!c.powers && (b.includes('shield') || b.includes('power'))) c.powers = ['coin'];
    if (b.includes('shield')) c.shield = 1;
    if (b.includes('time')) c.dur = (c.dur || 60) + 10;
    if (b.includes('slow')) c.slowStart = 8;
    if (b.includes('power')) { c.powerEvery = Math.max(3, (c.powerEvery || 8) * 0.6); c.powerFirst = 2; }
    // Modo asistido (opcional, se ofrece tras 3 intentos fallidos): más lento, más tiempo y una vida más si hay vidas.
    // La lámina cuenta como superada para avanzar, pero da 1 estrella como mucho (S.finish).
    if (user.assist === true) { c.speedMul = Math.round((c.speedMul || 1) * 0.85 * 1000) / 1000; c.dur = (c.dur || 60) + 10; if (c.lives) c.lives += 1; c.assist = true; }
    c.storyLevel = L.n; return c;
  };
  P.validStoryUser = function (u) {
    if (!u || typeof u !== 'object' || Array.isArray(u)) return false;
    if (!Number.isInteger(u.level) || u.level < 1 || u.level > LEVELS.length) return false;
    if (u.boosts != null && (!Array.isArray(u.boosts) || u.boosts.length > 4 || u.boosts.some((k) => !Object.hasOwn(BOOSTS, k)) || new Set(u.boosts).size !== u.boosts.length)) return false;
    if (u.assist != null && u.assist !== true) return false;
    return Object.keys(u).every((k) => k === 'level' || k === 'boosts' || k === 'assist');
  };

  const S = (P.story = {});
  S.starsFor = (L, score) => (score >= L.stars[2] ? 3 : score >= L.stars[1] ? 2 : score >= L.stars[0] ? 1 : 0);
  // Texto de la meta en la partida: la siguiente estrella que falta.
  S.progress = function (G) {
    const L = LEVELS[G.story - 1], st = S.starsFor(L, G.score);
    return { stars: st, text: st >= 3 ? '★★★ ¡LÁMINA PERFECTA!' : '★'.repeat(st) + '☆'.repeat(3 - st) + '  META ' + Math.round(L.stars[st]).toLocaleString('es-ES').replace(/\./g, ' ') };
  };

  // ---------- Banco: monedas, potenciadores, compras y avance de la historia ----------
  const blank = () => ({ coins: 0, boosts: { shield: 0, time: 0, slow: 0, power: 0 }, owned: { mat: {}, mood: { 0: 1 } }, levels: {}, chapters: {}, earned: 0 });
  const B = (P.bank = {});
  B.load = function () {
    const raw = P.store ? P.store.obj('bank') : {}, b = blank();
    if (Number.isSafeInteger(raw.coins) && raw.coins >= 0) b.coins = raw.coins;
    if (Number.isSafeInteger(raw.earned) && raw.earned >= 0) b.earned = raw.earned;
    if (raw.boosts && typeof raw.boosts === 'object') for (const k in b.boosts) if (Number.isInteger(raw.boosts[k]) && raw.boosts[k] >= 0) b.boosts[k] = Math.min(99, raw.boosts[k]);
    if (raw.owned && typeof raw.owned === 'object') for (const g of ['mat', 'mood']) if (raw.owned[g] && typeof raw.owned[g] === 'object') for (const k in raw.owned[g]) if (raw.owned[g][k]) b.owned[g][k] = 1;
    if (raw.levels && typeof raw.levels === 'object') for (const k in raw.levels) { const v = raw.levels[k], n = +k; if (Number.isInteger(n) && n >= 1 && n <= LEVELS.length && v && Number.isInteger(v.stars) && v.stars >= 0 && v.stars <= 3) b.levels[n] = { stars: v.stars, best: Number.isSafeInteger(v.best) ? v.best : 0 }; }
    if (raw.chapters && typeof raw.chapters === 'object') for (const k in raw.chapters) if (raw.chapters[k]) b.chapters[k] = 1;
    return b;
  };
  B.save = (b) => P.store && P.store.set('bank', b);
  B.coins = () => B.load().coins;
  B.owns = (group, id) => { const b = B.load(); return !!b.owned[group][id]; };
  B.add = function (n) { const b = B.load(); b.coins += n; b.earned += Math.max(0, n); B.save(b); return b.coins; };
  B.unlocked = (n) => n === 1 || !!(B.load().levels[n - 1] || {}).stars;
  B.totalStars = () => { const b = B.load(); let s = 0; for (const k in b.levels) s += b.levels[k].stars; return s; };

  // Catálogo de la tienda.
  S.catalog = function () {
    const out = [];
    for (const k in BOOSTS) out.push({ group: 'boost', id: k, name: BOOSTS[k].name, desc: BOOSTS[k].desc, price: BOOSTS[k].price });
    const moods = (P.audio && P.audio.MOODS) || [];
    for (const m of moods) if (m.i > 0) out.push({ group: 'mood', id: String(m.i), name: 'Música · ' + m.name, desc: 'Ambiente ' + m.name.toLowerCase() + ' para tus partidas.', price: [0, 120, 150, 180, 220][m.i] || 200 });
    for (const m of P.MATERIALS || []) if (m.unlock > 1) out.push({ group: 'mat', id: m.id, name: 'Material · ' + m.name, desc: m.desc, price: 60 + m.unlock * 20, unlock: m.unlock });
    return out;
  };
  // Compra: devuelve {ok, msg}. Lo que ya se tiene (o se desbloqueó por nivel) no se vuelve a cobrar.
  S.buy = function (group, id, level) {
    const item = S.catalog().find((x) => x.group === group && x.id === String(id)); if (!item) return { ok: false, msg: 'Ese artículo no existe' };
    const b = B.load();
    if (group === 'boost' && b.boosts[id] >= 9) return { ok: false, msg: 'Ya tienes 9: úsalos antes de comprar más' };
    if (group === 'mood' && b.owned.mood[id]) return { ok: false, msg: 'Ya es tuyo' };
    if (group === 'mat' && (b.owned.mat[id] || (level || 1) >= item.unlock)) return { ok: false, msg: 'Ya es tuyo' };
    if (b.coins < item.price) return { ok: false, msg: 'Te faltan ' + (item.price - b.coins) + ' monedas' };
    b.coins -= item.price;
    if (group === 'boost') b.boosts[id]++; else b.owned[group][id] = 1;
    B.save(b); return { ok: true, msg: item.name + ': ¡comprado!' };
  };
  // Gasta los potenciadores elegidos al empezar; devuelve solo los que de verdad había.
  S.takeBoosts = function (want) { const b = B.load(), got = []; for (const k of want || []) if (b.boosts[k] > 0) { b.boosts[k]--; got.push(k); } B.save(b); return got; };

  // Resultado de un nivel: estrellas, monedas y desbloqueos. Solo se guarda lo que mejora.
  S.finish = function (G, s) {
    const L = LEVELS[G.story - 1], b = B.load(), prev = b.levels[L.n] || { stars: 0, best: 0 };
    const out = { level: L.n, stars: 0, prevStars: prev.stars, coins: 0, parts: [], passed: false, chapterDone: null, next: null, quit: s.why === 'quit' };
    const lost = s.why === 'lives' && G.lives <= 0;
    const assist = !!(G.cfg && G.cfg.assist); out.assisted = assist;
    out.stars = lost || out.quit ? 0 : assist ? Math.min(1, S.starsFor(L, s.score)) : S.starsFor(L, s.score); out.passed = out.stars > 0;
    if (G.coins) { out.coins += G.coins; out.parts.push(['Monedas recogidas', G.coins]); }
    if (out.passed) {
      if (!prev.stars) { const c = assist ? 10 : 30; out.coins += c; out.parts.push([assist ? 'Primera vez (con ayuda)' : 'Primera vez', c]); }
      else { out.coins += 5; out.parts.push(['Nivel superado', 5]); }
      const ns = out.stars - prev.stars; if (ns > 0) { out.coins += ns * 15; out.parts.push(['Estrellas nuevas ×' + ns, ns * 15]); }
    }
    b.levels[L.n] = { stars: Math.max(prev.stars, out.stars), best: Math.max(prev.best, s.score) };
    const ch = CHAPTERS[L.chapter - 1];
    if (out.passed && !b.chapters[ch.n] && LEVELS.filter((x) => x.chapter === ch.n).every((x) => (b.levels[x.n] || {}).stars)) {
      b.chapters[ch.n] = 1; const r = ch.reward; out.chapterDone = { name: ch.name, reward: r };
      out.coins += r.coins; out.parts.push(['Capítulo ' + ch.name + ' completo', r.coins]);
      if (r.mood != null) b.owned.mood[r.mood] = 1; if (r.mat) b.owned.mat[r.mat] = 1;
    }
    b.coins += out.coins; b.earned += out.coins; B.save(b);
    // Intentos fallidos seguidos (para ofrecer la ayuda) y láminas superadas solo con ayuda.
    const fails = P.store.obj('story.fails'), helped = P.store.obj('story.assisted');
    if (out.passed) { delete fails[L.n]; if (assist && !prev.stars) helped[L.n] = 1; else if (!assist) delete helped[L.n]; } else if (!out.quit) fails[L.n] = Math.min(99, (fails[L.n] | 0) + 1);
    P.store.set('story.fails', fails); P.store.set('story.assisted', helped);
    if (out.passed && L.n < LEVELS.length) out.next = L.n + 1;
    return out;
  };
  S.ASSIST_AFTER = 3;
  S.assistOffered = (n) => (P.store.obj('story.fails')[n] | 0) >= S.ASSIST_AFTER && !((B.load().levels[n] || {}).stars);
  S.assisted = (n) => !!P.store.obj('story.assisted')[n];
  // Las demás partidas también dan alguna moneda: 1 por cada 2500 puntos, hasta 20.
  S.arcadeCoins = function (G, s) { if (G.mode === 'training' || G.mode === 'story' || G.mode === 'odyssey' || G.challenge || s.why === 'quit') return 0; const n = Math.min(20, Math.floor(s.score / 2500)); if (n) B.add(n); return n; };
})(typeof window !== 'undefined' ? window : globalThis);
