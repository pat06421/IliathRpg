# Iliath — Procedural Text Adventure

A Daggerfall-inspired text adventure in a Phaser 3 game window. Tiered settlements, multi-room buildings, peoples, NPCs, a feature-gated quest catalog (including multi-town jobs), skills, shops, roads with choices, branching dungeons, factions, a main-quest **Chronicle**, and save/load — all driven by a world seed.

Gameplay is typed in the left terminal. The right panel shows a local map, gear, and context-aware commands. Click map exits to travel; scroll the gear pack and command list with the mouse wheel.

## Play in your browser

**▶ [Play Iliath](https://pat06421.github.io/IliathRpg/)**

Nothing to install — the whole world is generated in your browser and saves live in `localStorage`. Use a desktop browser; the game is keyboard-driven. Click the game window once so it receives input. First load pulls in the soundtrack, so give it a moment on a slow connection.

## Run locally

```bash
npm install
npm run dev
```

Open the local Vite URL (default http://localhost:5173). Click the game window so it receives keyboard input.

Note: you cannot open a built `index.html` directly from disk — browsers block ES modules over `file://`. Use `npm run dev`, or `npm run build && npm run preview` to serve the production build.

## Play

1. Type `new` (or `new 12345` for a fixed seed), then follow character creation: **name → people → calling**
2. `help` lists context-aware commands
3. `look`, `go inn`, `search`, `talk <name>`, `say 1`
4. At shops: `list`, `buy <item>`, `sell <item>` (guile adjusts prices)
5. Locked doors/chests: `unlock <name>` (keys or guile)
6. Travel from the **outskirts** (towns/cities) or the **square** (hamlets) — `travel <town>`
7. Dungeons: themed layouts (crypt, mine, barrow, vault, temple) with traps, chests, bosses (towns and cities)
8. `status`, `quests`, `map`, `factions`, `save` / `load`

## Settlements

The world mixes **cities**, **towns**, and **hamlets**:

- Every place has a square, an inn, and a temple.
- Hamlets are satellite communities (no outskirts); travel from the square toward their parent town/city.
- Towns and cities keep outskirts for roads and dungeon mouths; cities add markets, smiths, guilds, residential lanes, castles, and graveyards.
- Inns, temples, and houses roll from **building blueprints** (multi-room graphs with keys, chests, and traps).

## Quests

Side quests come from a weighted catalog filtered by settlement features and road distance: local jobs, neighbor deliveries (1 hop), and remote recoveries (2 hops). Hamlets get simpler work; cities get denser boards.

## Peoples

You begin by choosing one of the four peoples of Iliath — the **Ashborn**, **Stonekin**, **Veilfolk**, and **Hearthsmall** — each with a small skill lean and its own name pool. Towns have a majority people and minorities, so NPCs vary by region.

## The Chronicle

Beyond the seeded side quests, a hand-authored main quest — the **Chronicle** — runs through the world. Your current chapter and next step show up in `status` and `journal`; it starts in the capital where your character begins. (No spoilers here — follow the thread.)

## Skills

Classes roll baselines in **might**, **guile**, **lore**, and **survival**, adjusted by your people. They affect combat, prices, dialogue topics, locks/traps, and road encounters.

## Levels and danger

Kills and completed quests grant XP toward a level cap of **50**. Level-ups add max HP and automatically improve a skill favored by your class. Settlements and dungeons become more dangerous with road distance from the capital; Chronicle bosses rise toward a level-30 final confrontation.

## Stack

- Phaser 3 + TypeScript + Vite
- Seeded procedural world (client-side)
- Save data v10 in `localStorage`

## Development

```bash
npm run smoke   # content validators + seeded world sweeps
npm run build   # typecheck, then production build into dist/
```

`npm run smoke` is the main safety net: it validates the content catalogs, asserts pool-size floors, and sweeps many seeds to confirm every world is completable (story anchors reachable, dungeons populated, guild boards distributed).

## Deploying

Pushing to `main` triggers `.github/workflows/deploy.yml`, which runs the smoke tests, builds, and publishes `dist/` to GitHub Pages. A failing smoke run blocks the deploy.

One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.
