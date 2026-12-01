[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/dita-nih/gardening-game-verdant-vale/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/dita-nih/gardening-game-verdant-vale/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)

# VERDANT VALE — Grow the Best Garden

**Sixteen days. Four seasons. One little garden. Till the soil, plant the
seeds, keep them watered — and sell the harvest.**

A complete original gardening game that runs in a desktop browser from static
files — no downloads, no network, no libraries. Everything (art, sound,
world) is generated in code: canvas-drawn garden beds, WebAudio-synthesised
effects, and a seeded procedural garden so runs are reproducible.

## Run it

Requires **Node.js 22+** (Node 24 also works) and a desktop browser such as Chrome.

```bash
node main.ts serve
# open http://localhost:8080
```

Or open `game/index.html` directly. No install step: the game is plain
static files under `game/`.

## Build the entry

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```

This validates the entry, copies `game/` and `screenshots/` into `out/`, and
writes a deterministic `manifest.json` plus `OUTLINE.md`.

## Controls

| Input | Action |
| --- | --- |
| **W A S D / Arrows** | Walk the garden |
| **Mouse click** | Use the selected tool on a bed |
| **1** | Hoe — till soil, pull weeds |
| **2** | Seeds — plant the selected seed |
| **3** | Watering can — water crops (refills at the pond) |
| **4** | Harvest — pick ripe crops |
| **Q** | Next seed |
| **B** | Seed shop — buy seeds, sell harvests |
| **P** | Pause |
| **H** | Help |
| **M** | Mute |

## Goal, world and failure

- **Goal:** earn as many coins as you can in Year 1 (16 days). Selling
  harvests at the shed shop is how coins are made; coins earned are the score.
- **Crops:** carrot (fast, spring), lettuce (spring), tomato (summer),
  sunflower (summer), pumpkin (slow, valuable, autumn). Each grows through
  seed → sprout → growing → mature stages, and only while watered.
- **Seasons:** spring, summer, autumn, winter — 4 days each. A crop grows
  twice as fast in its favourite season; nothing grows in winter frost.
- **Weeds** sprout each dawn on empty tilled beds. Pull them with the hoe
  or they choke the garden.
- **Water:** the watering can holds 100 units and drains as you water. It
  refills automatically when you stand near the pond.
- **Lose:** there is no sudden death — the year simply ends after Day 16,
  and the final screen shows coins, crops harvested and your final score.

The garden is seeded (beds, pond, shed, trees, wildflowers) with a full
season calendar on screen: season name, day count, season progress and the
day's progress, always visible.

## Files

| Path | Role |
| --- | --- |
| `game/index.html` | Page, HUD, title / pause / game-over screens |
| `game/style.css` | All styling |
| `game/src/main.js` | Bootstrap, game loop, rendering, input, tool use, day/season cycle, `?shot=` staging |
| `game/src/world.js` | Seeded garden generation (beds, pond, shed, fence, trees) |
| `game/src/crops.js` | Crop definitions, growth stages, seasons, watering |
| `game/src/player.js` | Movement, collision, watering-can refill, tool use |
| `game/src/items.js` | Inventory, coins, shop buy/sell |
| `game/src/ui.js` | HUD, season calendar, inventory, shop panel, messages |
| `game/src/audio.js` | WebAudio synth sound effects |
| `main.ts` | Node 22 grader entrypoint, static server, deterministic manifest |
| `vendor/makefun-game.ts` | Official make.fun kit file, copied unchanged |
| `tools/test.mjs` | Headless checks (files, manifest, screenshots, live load) |
| `tools/shoot.mjs` | Retakes the four 1280×720 screenshots |
| `screenshots/` | Four real renders: spring, summer, harvest, autumn |
| `OUTLINE.md` | Outline of the game and source |

## Verify

```bash
node tools/shoot.mjs   # retakes screenshots/
node tools/test.mjs     # runs all checks (must pass 23/23)
MAKEFUN_OUTPUT_DIR=/tmp/gardening-out node main.ts
```
