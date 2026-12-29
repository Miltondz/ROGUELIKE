# ASHEN KINGDOMS — Master Game Design Document & Arquitectura Técnica

> **Versión:** 2.0 (Especificación maestra + arquitectura real del prototipo jugable)  
> **Disciplinas integradas:** Dirección Creativa, Game Design, Sistemas Roguelike, Generación Procedural, Arquitectura Técnica, Dirección de Arte Pixel Art y UX/UI.  
> **Estado:** Distingue explícitamente entre **[MVP Implementado]** (presente y verificado en este repositorio) y **[Diseño Objetivo v1.0]** (hoja de ruta de expansión sistémica).

---

## 1. Game Design Document — Visión e Identidad

### 1.1 Premisa y Fantasía Central
**ASHEN KINGDOMS** es un roguelite de exploración top-down y estrategia ligera de partidas cortas (10–15 minutos en alcance v1.0). El jugador encarna a un explorador (**The Wanderer**) que parte de un pequeño asentamiento fronterizo hacia una región olvidada cubierta de bosques sombríos, montañas impenetrables y pantanos corrompidos.

Cada expedición permite leer pistas en el terreno, investigar ruinas, recuperar artefactos que alteran las reglas del juego y volver vivo antes de que la región despierte. El principio rector es innegociable:

> **El jugador debe sentir que descubre un mundo vivo y silencioso, no que recorre un generador aleatorio de niveles.**

### 1.2 Referencias Conceptuales (Identidad Propia)
- **Profundidad de exploración y lectura ambiental** inspirada conceptualmente en la tradición de los roguelikes de mundo abierto (siluetas glíficas legibles, pistas antes que texto enciclopédico).
- **Progresión estratégica y mágica contenida** inspirada en el principio de decisiones de alto impacto con pocos elementos (tres edificios, tres ranuras de artefactos, sinergias horizontales).
- **Rejugabilidad de expedición corta** basada en extracción voluntaria, niebla de tres estados y escalada de peligro (**The Awakening**).
- *Prohibición absoluta:* no se copian sprites, mapas, interfaces ni Lore de ningún título existente.

### 1.3 Los Cuatro Pilares de Diseño

| Pilar | Qué hace | Cómo funciona | Decisión que genera | Recompensa | Interacción sistémica | Riesgo potencial y mitigación |
| --- | --- | --- | --- | --- | --- | --- |
| **A. Discovery** | Convierte la lectura del entorno en la fuente principal de diversión. | Niebla de 3 estados (`UNKNOWN`, `REVEALED`, `DISCOVERED`), pistas en casillas de aproximación y archivo persistente de Notas de Campo. | ¿Sigo la carretera segura o investigo el humo fuera de camino? | Información, POIs ocultos, recursos y conocimiento permanente. | Alimenta el riesgo (`Awakening`), las notas de extracción y la brújula (`Blind Compass`). | *Riesgo:* que explorar se sienta como caminar vacío. *Mitigación:* radio de visión de 3+, pistas direccionales y primera señal temprana. |
| **B. Risk & Reward** | Sostiene la tensión constante entre codicia y prudencia. | El botín y el fragmento no están asegurados hasta extraer en el asentamiento; el tiempo y las acciones suben `Awakening` (0–24+). | ¿Vuelvo ahora para asegurar 1 reliquia o arriesgo entrar a la torre en `THE HUNT`? | Más `Ash`, artefactos raros y el fragmento principal. | Conecta combate, POIs, `Awakening` y economía de extracción/muerte. | *Riesgo:* muerte punitiva frustrante. *Mitigación:* el conocimiento, notas y desbloqueos previos siempre persisten + consolación en `Ash`. |
| **C. Emergent Gameplay** | Produce partidas distintas combinando sistemas pequeños. | Semilla determinista, 3 biomas, rutas alternativas, intenciones enemigas, 5→20 artefactos y decisiones en POIs. | ¿Gasto magia para empujar al cultista contra un callejón o lo rodeo por el bosque con `Moss Crown`? | Historias memorables y estrategias no guionadas. | Cada sistema modifica las reglas de otro (ej. `Bone Heart` premia el combate agresivo; `Crown of Ash` convierte cada paso en un riesgo). | *Riesgo:* complejidad excesiva. *Mitigación:* reglas cortas, telegráficas y observables en el mismo mapa. |
| **D. Small Kingdom, Big Consequences** | Conecta expediciones mediante un hub estratégico mínimo. | 3 edificios permanentes (`Cartographer`, `Forge`, `Shrine`), moneda única (`Ash`) y hasta 3 artefactos equipados. | ¿Desbloqueo más visión para leer el mapa, supervivencia para aguantar cargas o magia para control de distancia? | Nuevas posibilidades tácticas horizontales en cada run. | Cierra el bucle de extracción y alimenta el estado inicial de `WorldGen`. | *Riesgo:* deriva hacia simulación económica. *Mitigación:* cero trabajadores, mantenimiento, diplomacia o cadenas de producción. |

---

## 2. Core Gameplay Loop

```text
[1] ASENTAMIENTO (Hub breve: mejorar 3 edificios, equipar hasta 3 artefactos, elegir contrato/semilla)
       ↓
[2] EXPEDICIÓN (Salir con rumor/contrato + visión inicial)
       ↓
[3] EXPLORACIÓN Y LECTURA (Niebla 3 estados, pistas ambientales, recursos en desvíos)
       ↓
[4] ENCUENTROS (Investigar POIs con trade-offs | Combatir o evadir enemigos con intent visible)
       ↓
[5] TENSIÓN CRECIENTE (Awakening 0→24+ altera agresividad, corrupción visual y despierta al Warden)
       ↓
[6] DECISIÓN CRÍTICA: ¿Continuar por más botín o volver al asentamiento a EXTRAER?
       ↓
[7] RESOLUCIÓN (Extracción: asegura Ash/botín/artefactos | Muerte: pierde botín no asegurado, conserva saber)
       ↓
[8] VUELTA AL ASENTAMIENTO → Nueva capacidad horizontal → Siguiente expedición
```

- **Distribución objetivo del tiempo:** 75–80% exploración e interpretación táctica en mapa; 15–20% encuentros/combate breve; 5–10% hub del asentamiento.
- **Qué hace:** estructura el ritmo emocional en tres actos (Curiosidad → Descubrimiento/Riesgo → Huida o Dominio).
- **Cómo funciona:** las acciones de exploración, interacción y combate avanzan turnos síncronos; la extracción es libre desde la casilla del asentamiento en cualquier momento.
- **Decisión central:** cada turno fuera del muro pesa la recompensa marginal frente al riesgo de `Awakening` y daño acumulado.
- **Recompensa:** progresión inmediata (recursos, conocimiento, artefacto) y permanente (`Ash`, desbloqueos, archivo).
- **Interacción con otros sistemas:** `Game.ts` coordina el bucle conectando `Movement`, `Exploration`, `Interactions`, `Combat`, `Awakening`, `Extraction` y `Persistence`.
- **Problema potencial:** si el asentamiento retiene demasiado al jugador, rompe el ritmo. *Mitigación:* una sola pantalla modal clara con acción primaria (`Begin Expedition` / `Enter`).

---

## 3. Expedition Design (Contratos y Estructura)

### 3.1 Estructura de una Expedición
- **Mapa:** 20 × 20 casillas determinista (semilla numérica opcional).
- **Composición actual [MVP]:** 3 terrenos de bioma (`FOREST`, `MOUNTAIN`, `SWAMP`) + `ROAD` y `SETTLEMENT`; 7 POIs (1 `AncientTemple` garantizado + 6 secundarios); 7 pistas ambientales en casillas de aproximación; recursos dispersos (`HERB`, `ORE`); 4 enemigos iniciales + `Warden` en Awakening 24.
- **Libertad de agencia:** el jugador puede ignorar el contrato principal, farmear torres/santuarios y extraer antes de encontrar el templo.

### 3.2 Catálogo de Contratos

| Contrato | Estado | Rumor | Objetivo | Recompensa principal | Localización aproximada |
| --- | --- | --- | --- | --- | --- |
| **THE HOLLOW SHRINE** | **[MVP Implementado]** | *"Luces extrañas han aparecido en un antiguo bosque."* | Recuperar el **Ancient Fragment** del templo y extraer vivo. | `+12 Ash` extra, `+1 Fragment`, conocimiento y artefactos. | Pistas de luz, aves y árboles rotos hacia el sector oriental (distancia ≥ 12). |
| **THE BONE STAG** | **[Diseño Objetivo v1.0]** | *"Una criatura está destruyendo asentamientos próximos al pantano."* | Localizar y abatir (o ahuyentar con magia/altar) al Bone Stag élite antes de extraer. | `+14 Ash`, desbloqueo de artefacto de caza (`Stag Antler`) y trofeo. | Rastros de árboles rotos y huellas convergentes hacia el pantano mayor. |
| **THE LOST CARTOGRAPHER** | **[Diseño Objetivo v1.0]** | *"Un explorador desapareció mientras investigaba las montañas."* | Hallar su campamento/cuerpo tras las crestas y recuperar el mapa cifrado. | `+10 Ash`, revelación permanente de pistas y descuento/bonus en `Cartographer`. | Humo tenue y aves circulando junto a pasos de montaña. |

- **Qué hace:** da un propósito comprensible en menos de 30 segundos sin convertir la run en una misión rígida.
- **Cómo funciona:** `WorldGen` coloca el objetivo garantizado conectado por una carretera A* y siembra pistas direccionales en su vecindario.
- **Decisión que genera:** seguir la ruta obvia (rápida, predecible) o desviarse por recompensas laterales.
- **Recompensa:** bonus sustancial en extracción + sensación de cierre narrativo.
- **Interacción:** afecta `Extraction` (`+12 Ash` por fragmento), `Awakening` (`+3` al tomar el fragmento) y el archivo permanente.
- **Problema potencial:** repetición estructural si solo existe un contrato. *Mitigación v1.0:* rotar entre los tres contratos según la semilla o elección breve en el asentamiento.

---

## 4. World Generation Design

### 4.1 Algoritmo Determinista (8 Fases) — `[MVP Implementado]`
Fuente: `src/game/WorldGen.ts` (PRNG determinista `src/core/rng.ts`, cero objetos Three.js en datos).

1. **Base de bioma:** rellena 20 × 20 con `FOREST`.
2. **Clústeres orgánicos:** realiza 5 caminatas aleatorias de `MOUNTAIN` (9–18 pasos) y 5 de `SWAMP` (8–16 pasos), protegiendo la zona oeste (`x ≤ 3`, `6 ≤ y ≤ 13`) para el asentamiento.
3. **Asentamiento y Templo:** coloca `SETTLEMENT` en `x ∈ [1,2], y ∈ [7,12]` y selecciona el templo a distancia Manhattan `≥ 12` en la mitad oriental (`x ∈ [7,17]`).
4. **Carretera garantizada (A*):** traza un camino desde el asentamiento al templo penalizando montañas (`12`) y pantano (`4`) y favoreciendo caminos existentes (`0.4`), asegurando **100% de conectividad**.
5. **Colocación de POIs:** sitúa 7 POIs (`AbandonedCamp` ×2, `AncientShrine`, `MonsterDen`, `ForgottenTower` ×2, `AncientTemple`) solo en casillas alcanzables, respetando separación mínima (`≥ 4` del inicio, `≥ 3` entre sí) y prefiriendo terreno fuera de carretera.
6. **Pistas ambientales:** genera 1 pista por POI en una casilla alcanzable a distancia Manhattan `1–4`, **nunca sobre el POI mismo**. Calcula la dirección cardinal/intercardinal relativa (`north`, `north-east`, etc.).
7. **Recursos de desvío:** probabilidad `7.5%` en casillas alcanzables vacías (`HERB` en pantano; 25% `ORE` / 75% `HERB` en el resto).
8. **Enemigos y mapa de peligro (`danger` 0–3):**
   - `Bone Stalker` custodiando exactamente el `MonsterDen`.
   - `Wraith` cerca del `AncientTemple`.
   - `Cultist` cerca de la primera `ForgottenTower`.
   - `Bone Stalker` errante en la zona cercana al inicio para garantizar fricción temprana.
   - `danger` se calcula por terreno (`Mountain +2`, `Swamp +1`), proximidad a enemigos (`+2` a distancia ≤ 2) y proximidad al templo (`+1`), acotado en `[0, 3]`.

### 4.2 Biomas

| Bioma | Estado | Rol sistémico | Identidad visual |
| --- | --- | --- | --- |
| **FOREST** | **[MVP]** | Exploración principal, cobertura, sinergia con `Moss Crown`. | Glifos de copas de árboles en `Deep Moss`/`Olive` sobre `Obsidian`. |
| **MOUNTAIN** | **[MVP]** | Obstáculo natural, cuello de botella táctico, riqueza en `ORE` en laderas. | Picos angulares en `Dust`/`Bone` apagado; impide paso físico y LoS. |
| **SWAMP** | **[MVP]** | Rutas peligrosas, alta presencia de `HERB`, terreno costoso en A*. | Ondas y juncos oscuros; mayor peligro base (`+1`). |
| *Ruins / Wasteland / Desert / Frozen Lands* | **[Futuro]** | Variación visual y reglas de bioma (ej. drenaje de agua/frío/maldición) solo cuando sumen decisiones. | Subconjuntos de la misma paleta cerrada de 6 colores. |

### 4.3 Niebla de Guerra de Tres Estados & Pistas Ambientales
- **`UNKNOWN`:** oscuridad profunda; el panel Survey muestra *"Uncharted — Beyond lantern range"* sin filtrar peligro ni recursos.
- **`REVEALED`:** terreno visible por radio de linterna o vistas de torre/campamento; oculta el contenido fino salvo con `Hollow Lantern`.
- **`DISCOVERED`:** casilla visitada/investigada; plena legibilidad de terreno, POI, pista y recursos.

| Pista | Estado | Qué sugiere | Interacción |
| --- | --- | --- | --- |
| **Smoke** | **[MVP]** | Campamento o actividad humana. | Se archiva en Notas de Campo con coordenadas `(x, y)`. |
| **Bird Circles** | **[MVP]** | Criatura grande o restos recientes. | Avisa de peligro antes de revelar el POI. |
| **Strange Light** | **[MVP]** | Magia antigua, santuario o templo. | Guía el objetivo sin desvelar la trampa. |
| **Broken Trees** | **[MVP]** | Bestia o guarida cercana. | Invita a preparar `DEFEND` o desviar la ruta. |
| *Tracks / Strange Flora* | **[v1.0]** | Rutas de enemigos móviles / zonas mágicas de pantano. | Permite emboscar o evitar combates. |

- **Problemas potenciales y mitigación:** (1) mapas desconectados → resuelto con carretera A* y test automatizado de conectividad multi-semilla (`tests/stress.test.ts`); (2) pistas que revelan demasiado → solo dan dirección aproximada y nunca el riesgo exacto ni la recompensa.

---

## 5. Enemy Design

### 5.1 Arquetipos `[MVP Implementado]`

| Enemigo | HP | ATK | Rango detección | Comportamiento | Intent visible |
| --- | ---: | ---: | ---: | --- | --- |
| **Bone Stalker** | 8 | 3 | 4 | Embiste hasta 2 casillas cuando está a distancia 2–4 (`+1` daño al impactar). | `CHARGING` |
| **Wraith** | 10 | 3 | 5 | Atraviesa montañas/obstáculos y **absorbe `ceil(daño/2)` HP** al golpear. | `ATTACK` / `MOVING` |
| **Cultist** | 8 | 3 | 6 | Ataca a distancia (2–5 casillas) si tiene línea de visión directa. | `RANGED ATTACK` |
| **Warden (Ancient Guardian)** | 28 | 5 | 99 | Aparece una vez al alcanzar `Awakening 24`; reduce en 1 todo daño recibido. | `ATTACK` / `MOVING` |

### 5.2 Máquina de Estados y Telemetría de Intenciones
- **Estados:** `IDLE` → `HUNTING` (si detecta al jugador o en fases `STIRRING+` con rango `+1`) → `ENGAGED` (distancia ≤ 6 o `Warden`).
- **Previsibilidad justa:** las intenciones se calculan *al final* del turno anterior y se muestran tanto como icono sobre el enemigo como en el panel **Survey** con **daño proyectado real** (`expectedEnemyDamage`), descontando `DEF` y `DEFEND`.
- **Qué hace:** diferencia cada amenaza por *geometría y ritmo*, no solo por barras de vida.
- **Decisión que genera:** ¿me acerco para cancelar el `RANGED` del Cultist?, ¿levanto `DEFEND` ante `CHARGING`?, ¿huyo por pasillos estrechos del `Wraith` sabiendo que los atraviesa?
- **Recompensa:** `+2 Ash` en extracción por enemigo abatido, liberación del `MonsterDen` (si era su guardián) y `+3 HP` si equipas `Bone Heart`.
- **Problema potencial:** enemigos que actúan dos veces o sin avisar. *Mitigación:* una sola acción por turno sobre snapshot de la lista; el renderizado nunca gobierna turnos.

### 5.3 Expansión Futura `[v1.0]`
- **Bone Stag (Boss de contrato):** carga en línea recta dejando estela de `Broken Trees`.
- **Ash Hounds (manada ligera):** flanqueo en `THE HUNT`.

---

## 6. Combat Mechanics (Combate en el Mapa)

El combate ocurre directamente sobre el tablero 20 × 20 sin pantalla separada.

### 6.1 Secuencia Determinista de Turno
1. Input del jugador (teclado, clic directo en enemigo o botón del dock).
2. Resolución síncrona de la acción del jugador y actualización de fog/POIs.
3. Ejecución de las intenciones ya mostradas de cada enemigo vivo (en orden determinista).
4. Comprobación de muerte del jugador o `Awakening` pasivo (`+1` cada 3 turnos fuera del asentamiento).
5. Recálculo de intenciones enemigas para el próximo turno.
6. Emisión de eventos (`STATE_CHANGED`, `DAMAGE`, `HEAL`, `COMBAT_LOG`) hacia `Renderer` y `UIClass`.

### 6.2 Acciones Disponibles `[MVP]`

| Acción | Atajo | Regla exacta | Decisión táctica |
| --- | --- | --- | --- |
| **ATTACK** | `F` / `1` / chocar / clic adyacente | Daño físico = `ATK` (contra `Warden`: `max(1, ATK - 1)`). Cancela `defending`. | Terminar rápido al enemigo antes de que absorba vida o cargue. |
| **DEFEND** | `G` / `2` | Activa `defending` para el próximo golpe: reduce el daño entrante en `4 + (Forge >= 3 ? 1 : 0)`. | Absorber un `CHARGING` o golpe del `Warden` minimizando pérdidas. |
| **MAGIC** | `Q` / `3` / clic enemigo a distancia | Cuesta `2 MAG`, alcance `≤ 4` con LoS. Inflige `MAGIC + 3` y **empuja 1 casilla** si hay espacio. | Control de distancia, remate sin exponerse o cancelar cargas. |
| **MOVEMENT** | `WASD` / Flechas / clic | 1 casilla por turno; el auto-movimiento **se detiene automáticamente** si entra una amenaza a distancia `≤ 2`. | Evadir combates desfavorables, reposicionarse o huir al muro. |

### 6.3 Ergonomía y Retroalimentación
- **Bump-to-attack** y **click-to-attack/magic** directos con cursor contextual (`crosshair` en enemigo, `not-allowed` en montaña, `pointer` en suelo).
- Textos flotantes, arcos de corte, proyectiles de ceniza, ondas de choque, registro de combate compacto y audio procedural opcional (`M`).
- **Duración objetivo:** 3–6 turnos por encuentro normal.
- **Problema potencial:** inputs repetidos que gastan dos turnos por accidente. *Mitigación:* bloqueo breve de enfriamiento (`130 ms`), ignorar `event.repeat` y detener auto-movimiento ante peligro.

---

## 7. The Awakening System

Escala **0–24+** (`AWAKENING_MAX = 24`). Es el reloj orgánico de tensión de toda expedición.

| Rango | Fase | Efecto mecánico | Señal audiovisual |
| --- | --- | --- | --- |
| 0–5 | **SILENCE** | Mundo dormido; detección base. | Paleta fría calmada, HUD `Olive`. |
| 6–11 | **STIRRING** | Los enemigos amplían detección `+1` y empiezan a cazar. | Viñeta ámbar sutil, banner de fase, HUD `Dust`. |
| 12–17 | **THE HUNT** | Mayor presión y seguimiento constante en combate. | Viñeta óxido, HUD `Ember`. |
| 18–23 | **ECLIPSE** | Corrupción ambiental elevada en el mundo. | Corrupción `Rust` intensa, partículas de ceniza aceleradas. |
| 24+ | **THE WARDEN AWAKENS** | Invoca al `Warden` una vez a distancia `≥ 7` del jugador. | Tinte máximo + banner dramático; **no es muerte automática**. |

- **Fuentes de subida:** `+1` pasivo cada **3 turnos** fuera del asentamiento + `+1` a `+4` por decisiones ruidosas en POIs.
- **Decisión que genera:** ¿saqueo el altar (`+4 Awakening`) y acelero el despertar, o me limito a reconocer el terreno (`+1`)?
- **Interacción:** afecta rango de detección de IA, ambiente visual, apariciones de jefe y urgencia de extracción.
- **Problema potencial:** sentir el reloj como arbitrario. *Mitigación:* barra segmentada en 4 cuartos, contador exacto en el HUD (`Next +1 in Nt`), banners en cada cambio de fase y costes de Awakening visibles *antes* de elegir en cada POI.

---

## 8. Artifact Definitions

El jugador equipa **hasta 3 artefactos activos**. Los artefactos nuevos se desbloquean permanentemente al **extraer** con ellos; los duplicados se convierten en una `RELIC` (`+3 Ash`).

### 8.1 Set Inicial `[MVP Implementado — 5 Artefactos]`

| Artefacto | Rareza | Regla modificadora | Sinergia / Trade-off |
| --- | --- | --- | --- |
| **Hollow Lantern** | Common | `+1` radio de visión; revela POIs en estado `REVEALED` sin pisarlos. | Maximiza información segura y reduce encuentros sorpresa. |
| **Moss Crown** | Common | Restaura `+1 HP` cada vez que entras en una casilla de `FOREST`. | Compensa el riesgo de rutas largas y de `Crown of Ash`. |
| **Crown of Ash** | Rare | `+3 ATK`, `-6 HP` máximo. | Alta letalidad (mata enemigos en 2 golpes) a costa de fragilidad extrema. |
| **Blind Compass** | Rare | Muestra dirección y distancia Manhattan del POI no resuelto más cercano (sin revelar peligro). | Guía directa en expediciones rápidas; obliga a evaluar el riesgo al llegar. |
| **Bone Heart** | Legendary | Restaura `+3 HP` cada vez que derrotas un enemigo. | Convierte los combates en fuente de sustento; sinergia letal con `Crown of Ash`. |

### 8.2 Catálogo de Expansión `[Diseño Objetivo v1.0 — +15 Artefactos hasta 20]`

| # | Artefacto | Rareza | Efecto de regla (horizontal) |
| --- | --- | --- | --- |
| 6 | **Cartographer's Lens** | Common | Revela un radio `+1` adicional al entrar en cualquier `ROAD`. |
| 7 | **Ashen Bell** | Common | Permite cancelar el `CHARGING` de enemigos adyacentes al usar `DEFEND`. |
| 8 | **Mire Boots** | Common | Evita el incremento pasivo de `danger` en pantano y cura `+1 MAG` cada 6 pasos en `SWAMP`. |
| 9 | **Tattered Map** | Common | Al inicio de cada expedición, revela 1 pista aleatoria del contrato. |
| 10 | **Iron Rosary** | Common | Reduce en `1` el coste de `Awakening` de la primera interacción de cada run. |
| 11 | **Ember Flint** | Rare | `MAGIC` aplica `Burn` (`1` daño extra al inicio del turno enemigo siguiente). |
| 12 | **Warden's Eye** | Rare | Revela la intención exacta incluso de enemigos fuera del rango de visión normal. |
| 13 | **Glass Dagger** | Rare | El primer `ATTACK` desde una casilla donde no te vio el enemigo inflige `+4` daño. |
| 14 | **Salt Vial** | Rare | Convierte el empuje de `MAGIC` en aturdimiento si el enemigo choca con una `MOUNTAIN`. |
| 15 | **Hearth Ember** | Rare | A distancia `≤ 4` del asentamiento, la extracción se realiza automáticamente con `+15% Ash`. |
| 16 | **Stag Antler** | Rare | Permite cargar 2 casillas en línea recta hacia un enemigo (cuesta 1 turno y `+1 Awakening`). |
| 17 | **Quiet Cloak** | Legendary | El `Awakening` pasivo sube cada `4` turnos en lugar de `3`. |
| 18 | **Mirror of Dust** | Legendary | Al recibir daño en estado `DEFEND`, devuelve la mitad al atacante. |
| 19 | **Shrine Vessel** | Legendary | Permite activar **una vez por run** la opción contraria de un `Ancient Shrine` sin penalización. |
| 20 | **Crown of Silence** | Legendary | Al llegar a `Awakening 24`, retrasa la invocación del `Warden` durante `6` turnos. |

- **Problema potencial:** escalada de poder ("power creep") que vuelva triviales las expediciones. *Mitigación:* máximo 3 ranuras activas y priorización de trade-offs y reglas condicionales sobre aumentos planos.

---

## 9. Point of Interest (POI) Definitions

| POI | Estado | Opciones | Trade-off real (decisión) | Consecuencia |
| --- | --- | --- | --- | --- |
| **Abandoned Camp** | **[MVP]** | `1` Buscar suministros / `2` Ayudar al explorador | Botín directo vs. información segura. | `(HERB + ORE, +2 Awakening)` vs. `(-3 HP mín. 1, HERB, revela radio 6 + POIs, +1 Awakening)`. |
| **Ancient Shrine** | **[MVP]** | `1` Aceptar bendición / `2` Desacralizar el altar | Artefacto vs. chatarra inmediata con castigo. | `(Artefacto, +3 Awakening)` vs. `(RELIC + ORE, -2 HP, +4 Awakening)`. |
| **Monster Den** | **[MVP]** | `1` Enfrentarse / `2` Retirarse | Riesgo de combate inmediato vs. explorar otra ruta. | `(+1 Awakening, engage al Bone Stalker)` vs. `(sin cambio, permanece sin resolver)`. |
| **Forgotten Tower** | **[MVP]** | `1` Buscar artefacto / `2` Escalar para vista | Poder a largo plazo vs. mapa abierto ahora. | `(Artefacto, +2 Awakening)` vs. `(revela radio 7 + POIs, +1 Awakening)`. |
| **Ancient Temple** | **[MVP]** | `1` Tomar fragmento / `2` Dejar intacto | Iniciar la fase de retorno vs. seguir explorando antes de subir tensión. | `(Fragmento, +3 Awakening, resuelve POI)` vs. `(sin cambio)`. |
| **Broken Caravan** | **[v1.0]** | `1` Recuperar materiales / `2` Reparar equipo | Economía de extracción vs. ventaja táctica de la run. | `(ORE + RELIC, +1 Awakening)` vs. `(restaura +6 HP y +2 MAG o +1 DEF temporal, +1 Awakening)`. |
| **Strange Portal** | **[v1.0]** | `1` Cerrar el portal / `2` Atravesarlo | Seguridad y control de Awakening vs. salto de riesgo extremo. | `(-3 Awakening, +RELIC)` vs. `(teletransporte a POI raro no visitado + artefacto raro, +4 Awakening)`. |

- **Reglas de diseño:** máximo 2–3 opciones, consecuencias numéricas o de riesgo visibles antes de confirmar, atajos `1`/`2`, y cero elecciones puramente cosméticas.

---

## 10. Settlement Progression

Hub único, minimalista y horizontal. Moneda única: **ASH**.

| Edificio | Coste Nv 1 / 2 / 3 | Efecto real `[MVP]` | Rol estratégico |
| --- | --- | --- | --- |
| **Cartographer** | `6 / 12 / 20` Ash | Visión `+1 / +2 / +3` casillas (de 3 hasta 6). | Información, evasión y lectura temprana de rutas. |
| **Forge** | `6 / 12 / 20` Ash | `+2 / +4 / +6` HP máx.; `+1 / +2` ATK en Nv 2–3; **`DEFEND +1`** en Nv 3. | Combate cuerpo a cuerpo y aguante contra cargas. |
| **Shrine** | `6 / 12 / 20` Ash | `+2 / +4 / +6` MAG máx.; `+1 / +2` poder `MAGIC` en Nv 2–3. | Control de distancia y supervivencia frente a élites. |

- **Descubrimientos permanentes guardados:** tipos de POI (`0/5`), enemigos (`0/4`), pistas (`0/4`), biomas (`0/3`), artefactos desbloqueados (`0/5`), `fieldNotes` (límite 100 entradas) y contador de expediciones y fragmentos.
- **Límites explícitos:** sin trabajadores, sin mantenimiento, sin árboles tecnológicos ramificados ni diplomacia.
- **Problema potencial:** inflación de `Ash` que agote los desbloqueos demasiado rápido. *Mitigación v1.0:* añadir variantes/aspectos de inicio y desbloqueos de contratos/reliquias horizontales antes que subir los costes de estadísticas.

---

## 11. Balance Inicial

### 11.1 Estadísticas Base (`src/game/Settlement.ts`)
- **The Wanderer (nivel 0):** `HP 20`, `ATK 4`, `DEF 1`, `MAGIC 2`, `MAG máx. 6`, `Visión 3`.
- **Daño físico de jugador:** `4` (mata `Bone Stalker` / `Cultist` de 8 HP en **2 turnos**, `Wraith` de 10 HP en **3 turnos**).
- **Daño mágico (`MAGIC`, coste 2 MAG):** `MAGIC + 3 = 5` (con empuje de 1 casilla).
- **Daño enemigo entrante:** `max(0, ATK_enemigo - DEF + (charge ? 1 : 0))` → menos `4 + defendBonus` si está en `DEFEND`.
  - Ejemplo: `Bone Stalker` en `CHARGING` golpea por `3 - 1 + 1 = 3` (totalmente bloqueado con `DEFEND`).
  - Ejemplo: `Warden` golpea por `5 - 1 = 4` (bloqueado a `0` con `DEFEND`, permitiendo retiradas tácticas tensas pero justas).

### 11.2 Economía de Extracción y Muerte (`src/game/Extraction.ts`)
- **Extracción voluntaria (en casilla `SETTLEMENT`):**
  ```text
  Ash = 4 (base)
      + 2 × POIs descubiertos
      + 1 × pistas encontradas
      + 2 × enemigos derrotados
      + 12 (si lleva Ancient Fragment)
      + valor de recursos (HERB=1, ORE=2, RELIC=3)
  ```
  *Rango típico de una run exitosa:* ~`24–40 Ash` (desbloquea 1–2 mejoras iniciales inmediatamente y sostiene el ritmo "una expedición más").
- **Muerte:**
  - Pierde `Fragment`, recursos y artefactos **nuevos** no asegurados previamente.
  - Conserva conocimiento (`fieldNotes`, `discoveries`), mejoras y artefactos desbloqueados antes.
  - **Consolación:** `min(3, floor((pistas + POIs descubiertos) / 2))` Ash.

### 11.3 Ritmo de Awakening
- Pasivo: `+1` cada 3 turnos fuera (72 turnos puros para despertar al Warden si no se interactúa con nada).
- En juego real (~25–40 turnos + 4–6 POIs de `+1` a `+4`), el jugador alcanza `THE HUNT` o `ECLIPSE` justo al recuperar el fragmento y regresar, haciendo dramática la vuelta.

---

## 12. User Experience (UX) Flows

### 12.1 Primeros 30 Segundos
1. Pantalla del asentamiento sobre el tablero vivo (oscurecido suavemente), título, resumen de `Ash`/`Fragmentos`/`Runs` y línea de descubrimientos (`Bestiary / Sites / Clues`).
2. Objetivo claro en una línea: *"Contract: The Hollow Shrine — recover the ancient fragment and return alive."*
3. Clic en **Begin Expedition** (o `Enter`/`Space`) → entrada inmediata sin cargas, con el mapa 20 × 20 visible y primeras pistas a distancia corta.

### 12.2 Flujos Principales
- **Exploración:** `WASD`/Flechas o clic en mapa/minimapa → camino punteado en vista previa → movimiento rápido con auto-parada ante amenaza (`≤ 2`) → panel **Survey** sigue al jugador.
- **Interacción en POI:** Al acercarse aparece un **botón clicable `[E] Investigate ...`** → modal con opciones claras, etiquetas de riesgo y atajos `1`/`2` → consecuencia inmediata y actualización del HUD.
- **Combate:** Cursor `crosshair` sobre enemigos → intención visible sobre el sprite + retrato 64×64 en Survey con daño estimado (`~3 dmg` o `Blocked`) → `F`/`1`, `G`/`2`, `Q`/`3` o clic directo.
- **Extracción / Muerte:** Casilla del asentamiento → botón `Extract` o `X` → modal con vista previa exacta → `Secure & Return` → resumen y vuelta al asentamiento (preservando el campo numérico de semilla).

### 12.3 Calidad de Vida y Accesibilidad
- Atajos consistentes con etiquetas visuales (`.btn-key`), `H` guía, `M` sonido, `Esc` pausa.
- `prefers-reduced-motion` respetado; `focus-visible` nítido; paneles laterales con altura dinámica (`calc(100vh - 300px)`) para evitar solapamientos en `1280 × 720`.
- Brújula (`Blind Compass`) anclada en esquina inferior izquierda para no tapar jamás el centro del mapa.

---

## 13. Art Direction Guide

### 13.1 Paleta Oficial Cerrada (6 Colores Principales)

| Color | Hex | Uso semántico |
| --- | --- | --- |
| **Obsidian** | `#171C19` | Vacío, niebla `UNKNOWN`, fondo de contraste de siluetas (`#0A0D0C` en recorte extremo). |
| **Deep Moss** | `#34483A` | Bosques en sombra, paneles secundarios, atmósfera base. |
| **Olive** | `#687C54` | Vegetación legible, energía/magia, estados calmados. |
| **Dust** | `#B1A477` | Caminos, montañas medias, tipografía secundaria, marcos tácticos. |
| **Bone** | `#D8CBA6` | Silueta del jugador, texto principal, luces de santuario y magia. |
| **Rust** | `#A65C43` | Amenazas, enemigos, daño, corrupción de `Awakening` y botones primarios. |

### 13.2 Principios Visuales `[MVP Evolucionado]`
- **Estética duo-tone de alto contraste y lectura glífica:** terreno simplificado y oscuro (inspirado en claridad simbólica tipo *Caves of Qud*) para que **personajes, enemigos y POIs destaquen instantáneamente**.
- **Siluetas procedurales 64 × 64 (`src/gfx/ActorSprites.ts`):** personajes y enemigos dibujados como siluetas icónicas con contornos limpios, recortes en espacio negativo, animación idle de 2 frames y `flipX` según dirección de movimiento (`THREE.DoubleSide`).
- **Retratos en HUD:** la tarjeta de enemigo en Survey reutiliza directamente el sprite 64×64 pixel-art sin assets externos.
- **Sin ruido gráfico:** `NearestFilter`, sin bloom realista, sin texturas fotográficas, sin gradientes complejos en sprites; corrupción representada por viñeta progresiva y partículas de ceniza.
- **Resolución interna de presentación:** `960 × 540` escalada manteniendo aspecto con render ortográfico estable (`image-rendering: pixelated`).

---

## 14. Technical Architecture

```text
src/
├── core/               Tipos serializables (types.ts), constantes, RNG determinista y Emitter (events.ts)
├── game/               Lógica pura (sin Three.js ni DOM)
│   ├── WorldGen.ts         Generación 20×20 por semilla + A* + conectividad
│   ├── Fog.ts              Visibilidad y niebla de 3 estados
│   ├── Exploration.ts      Descubrimiento de casillas, pistas, recursos y POIs
│   ├── Movement.ts         Movimiento manual, auto-move A*, bump-attack y parada por amenaza
│   ├── Combat.ts           Combate por turnos, intenciones, expectedEnemyDamage y empuje mágico
│   ├── Awakening.ts        Fases 0–24+ e invocación del Warden
│   ├── Artifacts.ts        Catálogo y hooks (onEnterTile, onEnemyDefeated, compassTarget)
│   ├── Inventory.ts        Mochila, reliquias duplicadas y equipamiento
│   ├── Interactions.ts     Resolución pura de elecciones en POIs
│   ├── Extraction.ts       Cálculo de Ash, extracción voluntaria y muerte
│   ├── Settlement.ts       Edificios, costes y stats base
│   ├── Persistence.ts      Lectura/validación segura en LocalStorage
│   ├── Audio.ts            Síntesis procedural Web Audio con mute
│   └── Game.ts             Orquestador que muta estado y emite eventos
├── gfx/                Capa Three.js observadora
│   ├── ActorSprites.ts     Sprites 64×64 duo-tone (2 frames), retratos y marcos tácticos
│   ├── Textures.ts         Tiles glíficos, niebla, retículas y efectos procedurales
│   └── Renderer.ts         Escena ortográfica 960×540, cursor contextual, VFX y partículas
├── ui/
│   └── UIClass.ts          HUD vanilla TypeScript (sin React), modales, minimapa y atajos
├── style.css           Estilos con tokens de la paleta cerrada y layout responsivo
└── main.tsx / main.ts  Punto de arranque
```

### 14.1 Reglas Arquitectónicas No Negociables
- **Cero dependencias circulares** entre `game/` y `gfx/` o `ui/`.
- **Cero objetos Three.js** dentro de `GameState`.
- **Fuente única de verdad:** `Game.ts` ejecuta reglas síncronas; `Renderer` y `UIClass` reaccionan a eventos.
- **Validación en carga:** `Persistence.ts` sanitiza y migra cualquier payload de `LocalStorage`.
- **Pruebas automatizadas:** suite Vitest (`tests/game.test.ts`, `tests/systems.test.ts`, `tests/playthrough.test.ts`, `tests/stress.test.ts` — **22/22 pasando**).

---

## 15. Development Roadmap & MVP Scope

### 15.1 Estado Actual `[MVP Implementado]`
| Hito | Alcance | Estado |
| --- | --- | --- |
| **M1** | Escena Three.js ortográfica, cámara, cuadrícula y movimiento | ✅ Completado |
| **M2** | Generación procedural 20×20 por semilla, A* y fog de 3 estados | ✅ Completado |
| **M3** | Pistas ambientales, Notas de Campo y POIs | ✅ Completado |
| **M4** | Interacciones con consecuencias y contrato *The Hollow Shrine* | ✅ Completado |
| **M5** | Awakening 0–24 (5 fases) e invocación del *Warden* | ✅ Completado |
| **M6** | Combate en mapa, intenciones, magia con empuje y 5 artefactos | ✅ Completado |
| **M7** | Extracción, muerte con consolación, 3 edificios y LocalStorage | ✅ Completado |
| **M8** | Siluetas 64×64 duo-tone, HUD responsivo, retratos, atajos y UX | ✅ Completado |

### 15.2 Hoja de Ruta hacia v1.0
1. **Persistencia de expedición activa:** guardar y reanudar `GameState` al recargar el navegador.
2. **Contratos adicionales:** implementar *The Bone Stag* y *The Lost Cartographer* con selección ligera en el asentamiento.
3. **Nuevos POIs sistémicos:** *Broken Caravan* y *Strange Portal* con reglas reales sobre `Awakening` y teletransporte.
4. **Expansión a 20 artefactos:** priorizando sinergias horizontales y reglas de estado (`Burn`, emboscada, empuje contra muro).
5. **Controles táctiles / móvil:** D-pad discreto y pulsación larga para inspeccionar sin perder claridad.
6. **Telemetría local de playtest:** ajustes de curva de `Ash`, tasa de aparición de recursos y daño de `Warden` basados en partidas reales.
7. **Biomas futuros (opcional post-v1.0):** *Ruins* o *Frozen Lands* únicamente si introducen decisiones tácticas nuevas.

### 15.3 Criterio de Alcance (In / Out MVP)
- **Dentro del MVP:** todo el bucle jugable completo de principio a fin, reproducible por semilla, con arte procedural 100% original, audio opcional, persistencia de progreso y 22 pruebas verdes.
- **Fuera del MVP:** economía compleja, trabajadores, diplomacia, múltiples ciudades, multijugador, cinemáticas y música/assets externos.

> **Regla de oro de ASHEN KINGDOMS:** antes de añadir un bioma, un enemigo o un edificio nuevo, debe responder afirmativamente a una sola pregunta: *¿crea una decisión más interesante por minuto de exploración?*
