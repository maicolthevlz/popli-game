#!/usr/bin/env node
// Prepara los recursos del juego para el APK de release: copia index.html, style.css y fonts/ (tipografías OFL con su licencia) y minifica cada js/**/*.js
// con terser (versión fijada en package-lock.json). Sin source maps: ni archivos .map ni comentarios sourceMappingURL.
// Uso: node tools/build-assets.js <carpeta-de-salida>   (Gradle lo llama desde la tarea minifyPopliAssets).
'use strict';
const fs = require('node:fs'), path = require('node:path');

const ROOT = path.join(__dirname, '..');
const COPY = ['index.html', 'style.css'];
// Opciones fijas: la salida debe ser igual byte a byte entre builds. Los nombres globales (P, $…) se conservan
// porque los archivos se cargan por separado y comparten el objeto global P.
const TERSER = { ecma: 2020, module: false, toplevel: false, compress: { passes: 2 }, mangle: true, sourceMap: false, format: { comments: false } };

function listJs(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listJs(p));
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

function safeOutDir(arg) {
  if (!arg) throw new Error('Falta la carpeta de salida: node tools/build-assets.js <salida>');
  const out = path.resolve(arg), rel = path.relative(ROOT, out);
  // Se vacía antes de escribir: no puede ser la raíz del repositorio, una carpeta superior ni una carpeta de fuentes.
  if (out === ROOT || ROOT.startsWith(out + path.sep)) throw new Error('Carpeta de salida no válida: ' + out);
  const inside = !rel.startsWith('..') && !path.isAbsolute(rel);
  const allowed = ['dist', 'test-results'].includes(rel.split(path.sep)[0]) || rel.startsWith(path.join('android', 'app', 'build') + path.sep);
  if (inside && !allowed) throw new Error('Dentro del repositorio la salida va en dist/, test-results/ o android/app/build/: ' + out);
  return out;
}

async function build(outArg) {
  const { minify } = require('terser');
  const out = safeOutDir(outArg);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const report = [];
  for (const f of COPY) fs.copyFileSync(path.join(ROOT, f), path.join(out, f));
  fs.mkdirSync(path.join(out, 'fonts'));
  for (const f of fs.readdirSync(path.join(ROOT, 'fonts')).sort()) if (/\.(woff2|txt)$/.test(f)) fs.copyFileSync(path.join(ROOT, 'fonts', f), path.join(out, 'fonts', f));
  for (const src of listJs(path.join(ROOT, 'js'))) {
    const rel = path.relative(ROOT, src), code = fs.readFileSync(src, 'utf8');
    const res = await minify({ [rel]: code }, TERSER);
    if (res.map || /sourceMappingURL/.test(res.code)) throw new Error('Se generó un source map para ' + rel);
    const dest = path.join(out, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, res.code + '\n');
    report.push({ file: rel.split(path.sep).join('/'), before: Buffer.byteLength(code), after: Buffer.byteLength(res.code) + 1 });
  }
  return { out, report };
}

module.exports = { build, TERSER };

if (require.main === module) {
  build(process.argv[2]).then(({ out, report }) => {
    const before = report.reduce((s, r) => s + r.before, 0), after = report.reduce((s, r) => s + r.after, 0);
    for (const r of report) console.log(r.file.padEnd(26), String(r.before).padStart(7), '->', String(r.after).padStart(7));
    console.log('JS total', before, '->', after, 'bytes (' + Math.round((1 - after / before) * 100) + '% menos) en', out);
  }).catch((e) => { console.error(e.message || e); process.exit(1); });
}
