# Presupuesto de rendimiento
## Objetivos (no resultados garantizados)
| Métrica | Presupuesto de aceptación |
|---|---|
| 60 FPS | frame time p95 ≤16.7 ms en gama media |
| Simulación | p95 ≤2 ms por tick; benchmark de 60 s ≤400 ms en runner Node |
| Latencia input→feedback | p95 <50 ms en 60 Hz (medición física pendiente) |
| Memoria | <150 MB residente objetivo Android, sin crecimiento sostenido después de 20 min |
| Partículas | techo 800 activas, anillos 96, arcos 48, textos 60 |
| Resolución | DPR ≤2; reducción de partículas según FPS |
| Red y fuentes | cero dependencias de red para gameplay web |
## Medición disponible
El test original de simulación completa 60 s en milisegundos (ver logs de Node). No equivale a FPS del navegador, GPU o Android. Las tres partidas con Titán reproducen puntuación y estado. No hay medición de temperatura, consumo, latencia física, ni audio escuchado.
## Procedimiento siguiente
Capturar p50/p95/p99 de requestAnimationFrame y memoria tras 20 min en dispositivos de gama media/baja; medir con DevTools/Android Profiler; registrar resolución, ajustes, SoC y temperatura. Comparar partículas alta/baja y background. Pausar al perder visibilidad. Si Capacitor no cumple, documentar el cuello antes de proponer cambio de motor.

## Native 0.2 observation
See [evolution02-benchmark.json](evidence/evolution02-benchmark.json) for real Node v24 CPU ticks over 5 matches. This does not measure browser/GPU/device FPS. Cache cap 8 MiB/96 surfaces, FX 800 particles/48 shells, 96 rings/48 arcs/60 texts, live preview ≤30 Hz, static thumbnails, 72 concurrent synthesized voices. Real Chromium rAF p50/p95/p99 planned in visual_gate.py; no measured mobile frame times.
