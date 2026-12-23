# POPLI Evolution — Game Design Document
**Voran Studio · v0.2 · vertical slice experimental**
## Vision
Arcade elemental de reflejos y estrategia táctil. Una frase: reconoce, conecta, transforma. La lectura del tablero precede a la acción; el control del riesgo produce jugadas que el usuario puede repetir.
## Pilares
- Mecánica inmediata: tocar el color objetivo. Profundidad: decidir entre un toque, fusionar, o construir una ruta.
- Satisfacción multisensorial: el material cosmético cambia la rotura y el sonido, nunca las reglas.
- Honestidad: progreso local, semillas, replay; ningún ranking global inventado.
- Legibilidad: señales anticipadas, formas de accesibilidad, destellos y movimiento configurables.
## Loop vertical slice (implementado)
1. Reactor vivo en inicio; entrar a Evolution o seleccionar los doce modos originales.
2. Partida limitada a 90 s, seis elementos. Color Shift conserva la arena.
3. Toques precisos cargan energía. Arrastrar dos elementos compatibles produce una reacción; trazar tres a ocho conecta orbes y cerrar el circuito captura objetivos internos.
4. A los 10 s aviso; a los 12–18 s gravedad lateral. Reaparece en ciclos de 24 s.
5. A los 18 s se anuncia el Leviatán; aparece a los 20 s. Fases: seis golpes a la coraza; tres fusiones/traces; cinco aciertos al punto débil cambiante. Cada pulso se anticipa 2 s y desplaza orbes cercanos.
6. Overdrive se activa cada 100 de energía y dura 8 s de simulación; bonificación ×1.5 a puntos positivos e intensidad sonora. Nada de ralentizar el reloj por un efecto visual.
7. Victoria contra el Titán o fin de tiempo; resumen de fusiones, traces, descubrimientos, momentos y replay exportable; XP/logros y mejor marca local.
## Balance inicial (hipótesis, no prueba humana)
Una fusión tiene bonificación fija de 350–450 y remueve dos orbes. Los circuitos dan más que una ruta abierta, con bono monocromo. Pulsos no destruyen orbes ni ocasionan daño sin aviso. Se puede jugar sin audio. Evitar recompensas permanentes con impacto competitivo.
## Hoja de producto posterior
Odyssey: rutas alternativas, salas, elecciones de mejoras, titanes y semillas. Atlas: Jardín Cinético, Océano de Cristal, Reactor Magnético, Colmena Resonante, Fractura Temporal, Núcleo Estelar, Vacío Cuántico. Laboratory: escenarios controlados y recetas. DNA: datos de juego, no evaluación cognitiva. Warfare/Cooperative/Creator: backend auténtico y moderación; no disponibles hoy.
## Release gates
Primero comprobar comprensión humana de fusión/trace y legibilidad de boss. No introducir sistemas sociales, economía, Android nativo o más contenido antes de validar la experiencia central. Ver QA_MATRIX y EVOLUTION_ROADMAP.

## Evolution 0.2
New sessions use 120 seconds and persistent Fusion + skill-gated Trace synergy; timeline now cycles six distinct physical effects. The elemental Leviathan expects three precision openings, containment plus resonant circuits, and a deliberate level II Overdrive discharge before the finale. [Design & validation](EVOLUTION_02.md). No expansion until observed human play and visual gate.
