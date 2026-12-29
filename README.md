# ASHEN KINGDOMS

A playable, local-browser **exploration roguelite prototype** built with TypeScript, Vite, Three.js, and vanilla HTML/CSS UI. No React, backend, external images, external audio, or runtime asset URLs are used.

The prototype is a small, complete vertical slice: generate a seeded 20×20 region, read environmental clues, investigate points of interest, fight on the exploration map, collect artifacts, face the Awakening, and extract (or die) before starting another expedition.

## Run locally

```bash
npm install
npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`).

```bash
npm run build      # strict TypeScript check + production build
npm run preview    # serve the production build
npm test           # 15 acceptance tests + 7 system/stress/playthrough tests
npm run typecheck  # TypeScript only
```

## Controls

| Input | Action |
| --- | --- |
| **WASD** / **arrow keys** | Move one grid tile |
| **Mouse click** | Inspect a tile and walk a BFS path toward it |
| **E** | Investigate a nearby POI, review a resolved POI, or extract at the settlement |
| **Space / Enter** | Confirm the current interaction or primary dialog choice |
| **Esc** | Close a window or pause an expedition |
| **Attack / Defend / Magic** buttons | On-map turn-based combat actions |
| **Inventory artifact buttons** | Equip or unequip an owned artifact (three active slots) |
| **Sound button** | Toggle procedural WebAudio tones |

Mountains and enemy-occupied tiles cannot be crossed. Click-to-move stops at a point of interest so a decision is not skipped.

## The expedition loop

1. **Settlement:** spend permanent Ash on Cartographer, Forge, or Shrine upgrades; equip unlocked artifacts; begin a random or reproducible seed.
2. **Explore:** reveal terrain with three-state fog of war and follow smoke, circling birds, strange lights, and broken trees/tracks.
3. **Investigate:** camps, shrines, monster dens, forgotten towers, and the ancient temple offer choices with real consequences.
4. **Survive:** enemies telegraph intents and act on the same map. Attack, defend, cast ash magic, or move away.
5. **Objective:** find the **Ancient Fragment** in **THE HOLLOW SHRINE** temple.
6. **Extract or die:** return to the settlement tile to secure Ash, resources, fragments, and new artifacts. Death loses unsecured loot but keeps field notes and permanent unlocks.
7. Repeat with a new seed.

## Implemented systems

- **Three.js presentation:** orthographic follow camera, fixed 384×216 internal render target, nearest-neighbor filtering, independent terrain/object/character/effect layers, responsive letterboxing, and procedural `CanvasTexture` pixel art.
- **Serializable game state:** plain TypeScript data only; Three.js objects live exclusively in the renderer.
- **Procedural world:** seeded RNG, coherent forest/mountain/swamp regions, carved roads, settlement and guaranteed accessible temple, seven POIs, resources, clues, and enemies.
- **Fog of war:** `UNKNOWN`, `REVEALED`, and `DISCOVERED`, with a readable radius and persistent terrain knowledge.
- **Environmental clues:** four clue types, approximate directions, contextual tile information, and a Field Notes panel.
- **POI interactions:** camps, shrines, dens, towers, and temple; choices modify health, inventory, knowledge, artifacts, and Awakening.
- **Awakening:** 0–24 scale with Silence, Stirring, The Hunt, Eclipse, and The Warden Awakens phases. Phase changes produce notifications and visual corruption; 24 spawns the Warden without an automatic loss.
- **Combat:** adjacent physical attacks, damage reduction through Defend, mana-powered ranged ash bolts with pushback, movement, enemy detection, charges, ranged attacks, life absorption, intents, and death handling.
- **Enemies:** Bone Stalker, Wraith, Cultist, and the late Warden.
- **Artifacts:** Hollow Lantern, Moss Crown, Crown of Ash, Blind Compass, and Bone Heart. Their effects are connected to vision, healing, stats, targeting, and combat rules.
- **Extraction/death:** reward calculation, unsecured-loot loss, consolation Ash, permanent knowledge retention, and result screens.
- **Settlement:** three functional upgrade tracks, Ash currency, artifact unlocking/equipping, and fragment count.
- **Persistence:** validated LocalStorage saves for the last seed, Ash, upgrades, unlocked/equipped artifacts, fragments, completed runs, permanent discoveries, and archived field notes.
- **Feedback:** animated grid movement, floating damage/healing text, toasts, phase changes, field notes, and optional generated audio.

## Project structure

```text
index.html                 Canvas and UI mount points
src/main.ts                Application composition and audio event wiring
src/core/                  Constants, serializable types, RNG, events
src/game/                  Independent logic systems and Game controller
src/gfx/                   Three.js renderer and procedural textures
src/ui/                    Vanilla TypeScript HUD and overlays
src/style.css              Closed-palette interface styling
tests/                     Acceptance and stress tests
GDD.md                     Spanish game design document and roadmap
```

The main logic modules are `WorldGen`, `Fog`, `Exploration`, `Movement`, `Combat`, `Awakening`, `Artifacts`, `Inventory`, `Interactions`, `Extraction`, `Settlement`, and `Persistence`. `Game.ts` coordinates them; it does not own rendering objects.

## Save behavior

Permanent progress is saved after discoveries, purchases, extraction, and death. The active expedition is deliberately **not** persisted: reloading during a run returns to the settlement with permanent progress intact. This keeps save validation small and predictable for the prototype.

## Prototype limits and next steps

- Active expedition resume-after-reload is not implemented.
- The prototype has five artifacts and one main contract; the GDD describes the larger content direction without pretending it is already built.
- Desktop keyboard/mouse is the primary input; touch-specific controls are not included.
- Audio is optional synthesized feedback, not a composed soundtrack.
- Future work: more contracts and POI event variants, additional enemy behaviors, deeper artifact synergies, balance passes, and save migration for future content.

See **[GDD.md](./GDD.md)** for the Spanish design vision, system interactions, balance, UX flows, art direction, technical architecture, roadmap, and MVP scope.
