// Punto 1: el JS que va en el APK de release sale minificado, sin source maps y se comporta igual que el original.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..');
let hasTerser = true; try { require.resolve('terser'); } catch (e) { hasTerser = false; }
// En CI (CI=true) terser es obligatorio: si falta, la prueba falla en vez de saltarse.
const skip = !hasTerser && !process.env.CI ? 'falta terser: ejecuta npm ci' : false;
const files = (dir) => fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => fs.statSync(path.join(dir, f)).isFile()).sort();

test('release assets: JS minified, parseable, no source maps, reproducible', { skip }, async () => {
  const { build } = require('../tools/build-assets.js');
  const a = fs.mkdtempSync(path.join(os.tmpdir(), 'popli-assets-a-')), b = fs.mkdtempSync(path.join(os.tmpdir(), 'popli-assets-b-'));
  const { report } = await build(a); await build(b);
  const srcJs = files(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js'));
  assert.deepEqual(report.map((r) => r.file), srcJs.map((f) => 'js/' + f.split(path.sep).join('/')));
  const fonts = files(path.join(ROOT, 'fonts')).filter((f) => /\.(woff2|txt)$/.test(f)).map((f) => path.join('fonts', f));
  assert.ok(fonts.some((f) => f.endsWith('.woff2')) && fonts.some((f) => f.endsWith('.txt')), 'fonts ship with their OFL license');
  assert.deepEqual(files(a), ['index.html', 'style.css', ...fonts, ...srcJs.map((f) => path.join('js', f))].sort());
  for (const f of files(a)) {
    const body = fs.readFileSync(path.join(a, f), 'utf8');
    assert.ok(!f.endsWith('.map'), 'no .map files: ' + f);
    assert.doesNotMatch(body, /sourceMappingURL/, f);
    assert.equal(body, fs.readFileSync(path.join(b, f), 'utf8'), 'same bytes on every build: ' + f);
  }
  for (const r of report) {
    const code = fs.readFileSync(path.join(a, r.file), 'utf8');
    assert.ok(r.after < r.before, r.file + ' is smaller');
    assert.doesNotMatch(code, /\/\*|^\s*\/\//m, r.file + ' has no comments');
    new vm.Script(code, { filename: r.file }); // sintaxis válida
  }
  fs.rmSync(b, { recursive: true, force: true });

  // Mismo comportamiento: las pruebas del juego se ejecutan contra el JS minificado.
  fs.cpSync(path.join(ROOT, 'tests'), path.join(a, 'tests'), { recursive: true, filter: (s) => !s.endsWith('build-assets.test.js') });
  const suite = files(path.join(a, 'tests')).filter((f) => f.endsWith('.test.js')).map((f) => path.join(a, 'tests', f));
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT; // ejecución independiente, con su propio informe
  const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...suite], { cwd: a, encoding: 'utf8', env });
  assert.equal(run.status, 0, 'game tests on minified JS:\n' + run.stdout.slice(-3000) + run.stderr.slice(-2000));
  assert.match(run.stdout, /# fail 0/); assert.doesNotMatch(run.stdout, /# pass 0\b/);

  // Y el puente Android en jsdom (Atrás, pausa, exportar), si jsdom está instalado.
  let jsdom = null; try { jsdom = require.resolve('jsdom'); } catch (e) { /* sin jsdom */ }
  if (jsdom || process.env.CI) {
    const smoke = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'android-bridge-smoke.js'), a], { encoding: 'utf8', timeout: 120000, env });
    assert.equal(smoke.status, 0, 'android bridge smoke on minified JS:\n' + smoke.stdout + smoke.stderr);
  }
  fs.rmSync(a, { recursive: true, force: true });
});
