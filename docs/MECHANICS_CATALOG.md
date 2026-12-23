# Catálogo de mecánicas
## Implementadas en Evolution v1
| Sistema | Entrada / regla | Consecuencia real |
|---|---|---|
| Color Shift | toque breve al objetivo | conserva scoring, combo y generación previa |
| Fusion | arrastre de dos orbes vivos compatibles, máximo 150 ticks | consume ambos, suma puntos, aplica efecto de área |
| Trace | arrastre por 3–8 orbes aptos | conecta y rompe; bono por monocromo |
| Circuito | regresa a 65 unidades del inicio tras 3+ orbes | doble bono de ruta, captura orbes válidos dentro del polígono |
| Reality Shift | aviso 120 ticks antes | campo lateral durante 360 ticks, velocidad acotada |
| Overdrive | 100 energía de aciertos y gestos | 480 ticks, ×1.5 puntuación positiva; filtro de audio/intensidad |
| Leviatán | coraza → escudo de gestos → punto débil | tres fases, pulsos anticipados; victoria y +2500 puntos base |
| Perfect Moment | circuito, 5+ trace o jefe | registro tick/tipo, disponible al finalizar el replay |
## Elementos y recetas
Rojo fuego + azul hielo = Vapor (radio 230, +350; ralentiza y prolonga vida).
Amarillo electricidad + naranja metal = Conductor (330, +450; encadena objetivos).
Amarillo electricidad + violeta gravedad = Singularidad (390, +450; atrae orbes).
Verde cristal + amarillo electricidad = Resonancia (290, +400; rompe válidos y repele otros).
Las recetas son de color elemental, no de acabado cosmético equipado. Bombas, congeladas, enlaces y anclas no se consumen como ingredientes. No hay fusion si un ingrediente expira. Se conserva el tap en los modos clásicos; Evolution normaliza d/m/u/c al tick fijo.
## Próximos prototipos, no disponibles
Chrono Break (coste temporal), Chain Architect (conectores), Symbiotes (replicación/protección), Polarity (campos limitados), Echo Pop (eventos diferidos), Synesthesia (capas musicales), Living Arena (regiones), Risk Contracts (elección), Last Pulse (recuperación), fusiones inestables, Titan adicionales. Valida cada sistema individualmente y define serialización antes de modificar scoring.
## Entidades originales
Normal, veloz, fantasma, mutante, dorada, divisible, bomba, prisma, congelada, diamante, enlace, ancla y mini conservan su comportamiento. El nuevo catálogo cuántico/simbiótico/etc. queda en fase de especificación.

## Evolution 0.2 ruleset supersedes v1 for new games
Full specification and acceptance cases in [EVOLUTION_02.md](EVOLUTION_02.md). Four persistent base hybrids plus Nova/Vortex/Lattice/Unstable, inherited properties, catalyst and bounded chain discharge; four trace types; six Reality Shift phenomena; elemental phased boss (not HP inflation). 0.1 replays stay on their historical ruleset.
