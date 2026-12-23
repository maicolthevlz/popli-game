# Popli

Juego arcade para web y Android: revientas bolitas del color que pide la ronda y encadenas combos.
Está escrito en **JavaScript sin frameworks ni dependencias en tiempo de ejecución**, dibujado en
Canvas 2D y con todo el sonido sintetizado en el navegador.

**[Descargar el APK beta](../../releases/latest)** · Funciona sin internet.

![Partida contra el jefe Solaris](docs/screenshots/partida.png)

| Portada | Modo historia | Colección de materiales |
|---|---|---|
| ![Portada](docs/screenshots/portada.png) | ![Historia](docs/screenshots/historia.png) | ![Colección](docs/screenshots/coleccion.png) |

## Qué tiene

- **17 modos de juego**, entre ellos contrarreloj, supervivencia, zen y un modo libre con gravedad
  que se controla inclinando el teléfono.
- **Modo historia de 30 niveles** en 5 capítulos, con estrellas, potenciadores y cuatro jefes con
  fases (Solaris, Prisma, Void y Leviatán).
- **Odyssey**: expedición roguelite de 7 rondas en la que eliges una mejora tras cada ronda.
- **Duelo local** por turnos para dos personas en el mismo teléfono.
- **Taller**: creas retos propios y los compartes con un código.
- **13 materiales** con su propio dibujo, partículas y sonido, y una economía de monedas con
  tienda. No hay compras con dinero real.

## Decisiones técnicas

- **Simulación determinista.** Toda la partida avanza a paso fijo (1/60 s) con un generador
  aleatorio con semilla. Una repetición guarda solo la semilla y los toques, y al reproducirla se
  obtiene exactamente la misma puntuación. Esto permite retos compartibles y detecta repeticiones
  alteradas.
- **Repeticiones versionadas.** Cada cambio de reglas sube un número de versión, y una repetición
  de una versión anterior se rechaza con un aviso en vez de reproducirse mal.
- **Audio procedural.** Los efectos y la música salen de Web Audio API (osciladores, ruido y
  filtros), sin archivos de audio: no hay licencias de terceros que cuidar.
- **Separación de capas.** `sim.js` no toca el DOM; la interfaz, el render y el audio solo
  escuchan eventos de la simulación. Por eso las pruebas corren en Node sin navegador.
- **Accesibilidad.** Modo daltónico con símbolos, opción de reducir movimiento y efectos
  configurables.

## Estructura

```
index.html, style.css   interfaz (identidad visual "imprenta" de risografía)
js/core.js              estado global, almacenamiento, validación de repeticiones
js/sim.js               simulación determinista: modos, bolitas, poderes, puntuación
js/boss.js              jefes del modo historia
js/story.js             niveles, estrellas y recompensas
js/odyssey.js           reglas de la expedición roguelite
js/materials.js, fx.js  dibujo de las bolitas y partículas en Canvas 2D
js/audio.js             síntesis de sonido y música con Web Audio API
tests/                  pruebas con node:test (también sobre el JS minificado)
tools/                  smoke tests con jsdom y calibración con bots
```

## Ejecutar

No necesita compilación. Sirve la carpeta con cualquier servidor estático:

```bash
python -m http.server 8000
# abre http://localhost:8000
```

## Pruebas

```bash
npm ci
npm test        # 114 pruebas con node:test
npm run smoke   # recorridos de interfaz con jsdom
```

Las pruebas cubren las reglas de cada modo, que las repeticiones den la misma puntuación, que los
30 niveles se puedan terminar con bots, la economía (sin monedas duplicadas) y el código de los
retos compartidos.

## Créditos y licencia

Fuentes Big Shoulders Display y Fraunces bajo SIL Open Font License (texto en `fonts/`).

© 2026 Michael Velásquez. Código publicado como portafolio; todos los derechos reservados.
