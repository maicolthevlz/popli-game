# Arquitectura

```
index.html  style.css
js/core.js       RNG mulberry32, utilidades, ajustes, persistencia (con respaldo en memoria)
js/sim.js        SIMULACIÓN pura: reglas, orbes, puntuación, entradas, resumen, bot, replay   (sin DOM, sin Math.random)
js/materials.js  12 materiales + overlays por tipo (render 2D)
js/fx.js         partículas, ondas, rayos, textos, sacudida (cosmético, Math.random permitido)
js/audio.js      síntesis ASMR por material
js/ui.js         pantallas, progresión, gráficos de la huella
js/main.js       bucle de 60 Hz fijo + interpolación, render, entrada, HUD
tools/verify-replay.js   validación de puntuación
```

## Determinismo
`P.step(G, inputs)` solo depende del estado, de la semilla y de las entradas (coordenadas redondeadas a entero y estampadas por tick). La presentación nunca escribe en la simulación. Resultado: la misma partida se puede reproducir (repetición), comparar (fantasma) y validar (servidor) sin confiar en el cliente.

## Añadir contenido sin tocar el núcleo
- Modo: una entrada en `P.MODES` (duración, vidas, rampa, reglas permitidas, banderas).
- Tipo de bolita: entrada en `P.TYPES` + comportamiento en `updateOrbs` + overlay en `materials.js`.
- Material: entrada en `P.MATERIALS` (fx) + función en `SHADE` + receta en `audio.js`.

## Backend competitivo (pendiente de infraestructura)
Cliente envía `{mode, seed, cfg, ticks, inputs}`, nunca la puntuación. El servidor re-simula con el mismo `sim.js` (Node), compara, aplica límites humanos (toques/s, duración) y guarda. Semilla diaria y de duelo la emite el servidor. Duelos: ambos clientes reciben la misma semilla; los combos del batalla se envían como eventos validados por tick.

## Evolución: mapa de dependencias (inspección estática)
CodeGraph no estaba instalado ni expuesto como herramienta. Se inspeccionaron todos los archivos del árbol Git antes de modificar. Dependencias reales: core → evolution + sim; simulation emite eventos → main → fx/audio/materials; UI consume summary y store. `evolution.js` no contiene DOM, audio ni RNG global. Sólo entra en partidos cuyo modo está declarado evolution. Las reglas originales mantienen el paso fijo. Gestos d/m/u/c: normalización en core, registro por tick y procesado en simulación. El render no escribe el estado del jefe ni de los gestos.
## Replay v2
`P.makeReplay` único formato versionado para resultados, mejor marca y export. `P.normalizeReplay` lee objetos v1 y tuplas antiguas. Configuración únicamente para training local y acotada. `--ranked` rechaza cfg, training, zen, Evolution experimental y abandono; exige partida completa. No es anti-cheat en producción: servidor futuro emite seed/config/session, comprueba identidad, tasa de eventos y caducidad. No confiar en cliente.
## Persistencia
Fallback en memoria mantiene el valor más reciente y tombstones aunque localStorage rechace escritura o borrado. Notificación visible de degradación. No garantiza persistencia al cerrar si falla storage.

## Evolution 0.2 ruleset routing
core.js normalizes/replays v1–v3 → sim.js dispatches historical evolution-legacy.js or evolution.js; ruleset 2 uses API (spawn/pop/tap/score/judge/end), local field delta, no presentation dependency. evolution-render.js projects fields/boss/gestures; materials.js cached optical base + live appearance; fx.js bounded particles/impact shells; main.js batches pointer samples (max two per tick per pointer), keyboard and event visuals; audio.js bounded original synth; ui.js collections/profile/settings. Replay format 3 preserves exact ruleset; no backend. See EVOLUTION_02.md. CodeGraph absent, this is a manual source dependency map.


## Revisión de reglas arcade (`rev`)
Las partidas nuevas de los modos arcade (todos salvo Evolution) usan `P.ARCADE_REV = 1` y la repetición guarda `rev`. Una grabación sin `rev` se reproduce con las reglas originales (`rev 0`), así que los récords y repeticiones antiguos siguen siendo exactos. Cambios de rev 1, todos en `js/sim.js`:
- Secuencia/Memoria: un orbe aceptado solo por la gracia de la regla anterior no avanza la secuencia.
- Rush: solo los toques directos dan tiempo y el bono se agota hacia los 150 s, así que la partida termina.
- Memoria: no se puede tocar mientras la secuencia está a la vista, ni se pierden vidas en ese tiempo.
- Ritmo: aparecen señuelos aunque el jugador vacíe la pantalla.
- Multitoque: un enlace que caduca con un color ya no válido no castiga; los anillos caben bajo el HUD.
- Tras el fin de partida no se leen más toques en ningún modo y las vidas no bajan de 0.

Rev 2 (`P.ARCADE_REV = 2`): el bono de racha perfecta se queda en 1000 por cada 5 perfectos (antes crecía sin límite) y los orbes vuelven a encajarse en la arena después de los empujones entre ellos. Las grabaciones rev 0 y rev 1 se reproducen con sus propias reglas.
