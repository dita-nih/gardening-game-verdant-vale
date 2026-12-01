# VERDANT VALE: Grow the Best Garden — Source Outline

A complete original gardening game for the make.fun bounty
`best-gardening-game-20261201-2200`. Plain HTML/CSS/JS, Canvas 2D, zero
libraries, zero external URLs, zero network requests at runtime. All art is
drawn with canvas primitives; all sounds are synthesised with WebAudio
oscillators. The garden is generated from a seeded RNG (mulberry32), so a
given seed always builds the same world.

## How to play

- Move with **WASD / arrows**. Click a bed to use the selected tool on it.
- **1 Hoe** — till untilled soil, pull weeds. **2 Seeds** — plant the
  selected seed (click a seed slot in the inventory or press Q to cycle).
  **3 Watering can** — water crops so they grow; the can refills at the
  pond. **4 Harvest** — pick ripe crops.
- Crops only grow while watered (moisture above 20). Each crop loves one
  season and grows twice as fast in it; nothing grows in winter frost.
- Weeds sprout each dawn on empty tilled beds — pull them with the hoe or
  they choke the garden.
- **B** opens the seed shop at the shed: buy seeds, sell harvests. Coins
  are the score.
- A day lasts 60 seconds; a season is 4 days; Year 1 is 16 days. The game
  ends after Day 16 with a final score (coins earned + harvest bonus).
- **P** pause, **H** help, **M** mute. Title screen, pause screen and
  game-over screen are all in the game.

## Crops

| Crop | Seed | Sell | Grows in | Favourite season |
| --- | --- | --- | --- | --- |
| Carrot 🥕 | 3 | 7 | 26 s | Spring |
| Lettuce 🥬 | 4 | 9 | 34 s | Spring |
| Tomato 🍅 | 6 | 15 | 48 s | Summer |
| Sunflower 🌻 | 5 | 12 | 40 s | Summer |
| Pumpkin 🎃 | 9 | 24 | 64 s | Autumn |

Growth stages: seed → sprout → growing → mature → ready to harvest.
The player starts with 20 coins, 3 carrot seeds and 2 lettuce seeds.

## Files

| Path | What it does |
| --- | --- |
| `game/index.html` | Page shell: canvas, HUD (coins/score, watering-can level, season calendar, inventory, tool bar), shop panel, help panel, title / pause / game-over overlays, script tags in load order |
| `game/style.css` | Layout and styling for HUD, calendar, panels, overlays, inventory slots |
| `game/src/main.js` | Boot, fixed-clamp game loop, camera, full canvas rendering (meadow, pond, fence, beds, trees, shed, gardener with watering can, droplets), mouse tool use, day/season cycle + weed spawning, game-over scoring, deterministic `?shot=` staging (spring / summer / harvest / autumn, fixed seed 2026), `window.GAME` state + `#test-marker` readiness flag |
| `game/src/world.js` | Seeded garden generation: 3×6 beds, pond, shed, fence, trees, wildflowers, stepping stones; `isWater` / `bedAt` / `nearPond` / `nearShed` / `solidAt` queries |
| `game/src/crops.js` | 5 crop definitions (price, growth time, stages, favourite season), season table (4 days each, winter freezes growth), growth/moisture ticking, planting and harvesting |
| `game/src/player.js` | WASD movement, garden bounds, water/pond/shed collision, watering-can refill at the pond, tool use on beds (hoe / plant / water / harvest / weed) |
| `game/src/items.js` | Inventory (seeds + harvests), coins, shop buy/sell rules |
| `game/src/ui.js` | HUD updates (coins, score, calendar, day progress, can level, tool bar, seed chip), inventory rendering/selection, shop rendering with buy/sell buttons, toast messages, overlay show/hide |
| `game/src/audio.js` | WebAudio oscillator synth: dig, plant, water, harvest, coin, weed, error, season jingle, dawn, game over; mute toggle; best-effort (never crashes the game) |
| `main.ts` | Node 22 grader entrypoint: validates game files + 4 screenshots + no external URLs, copies `game/` + `screenshots/` to `$MAKEFUN_OUTPUT_DIR`, writes deterministic `manifest.json` (sorted sha256 + byte sizes) and `OUTLINE.md`; also `serve` (default port 8080) and `build` |
| `vendor/makefun-game.ts` | Official make.fun kit file, copied unchanged (md5 verified) |
| `tools/test.mjs` | 23 headless checks (files, owner wallet, no URLs, grader exit 0, deterministic manifest, PNG size, live Chrome loads with zero console errors, spring/summer/harvest/autumn DOM state) |
| `tools/shoot.mjs` | Serves the game and retakes the 4 screenshots with headless Chrome at 1280×720 |
| `screenshots/` | `01-spring.png` (spring, beds at several growth stages, watering can in hand), `02-summer.png` (summer, ripe tomatoes and sunflowers), `03-harvest.png` (shop open, seed + harvest inventory), `04-autumn.png` (autumn, ripe pumpkins, season calendar on screen) |

## Design decisions

- **Canvas 2D + DOM HUD:** the garden is canvas (full control of soil,
  plants and light), while coins, the season calendar and inventory are DOM
  — crisp, readable, and easy for the judge to see in screenshots.
- **No libraries, no assets:** every pixel is drawn in code and every sound
  is an oscillator, so the game works from a single static folder with no
  network at all.
- **Seeded world:** `?seed=` (or the fixed seed 2026 under `?shot=`) makes
  runs and screenshots reproducible.
- **Water as the core gardening verb:** nothing grows without water, the can
  runs dry and must be refilled at the pond — the whole loop (till, plant,
  water, harvest, sell) turns on it.
