# cinderfall-roguelike-deckbuilder

[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/zjp2198/cinderfall-roguelike-deckbuilder/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/zjp2198/cinderfall-roguelike-deckbuilder/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

**Cinderfall** — a roguelike deckbuilder. You are Asha, the last Spark-Warden, descending nine floors of the Cinderdeep to rekindle the Hollow Furnace. Pick your path on a branching map, fight turn-based card battles against ember creatures that telegraph their intents, draft from 24 cards (every one upgradeable), collect 8 relics, rest, shop, brave events — and face the Furnace itself. All art is drawn in code on canvas, all sound is synthesised WebAudio, and the whole game runs offline with no dependencies and no network requests. Every run is seeded (`?seed=N`), so any descent can be replayed exactly.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Controls: click a card, then click a target (cards that need no target play on the first click). Keys `1`–`9` select/play, `Space` ends the turn, `D` opens the deck, `M` mutes, `Esc` cancels. Add `?seed=N` for a different deep; `?shot=combat|map|reward|victory&seed=7` stages the screenshot scenes by playing the real rules forward from a fixed seed.

## How it is built

- `game/src/data.js` — the content tables: 24 cards, 9 enemies, 8 relics, 3 events.
- `game/src/engine.js` — the rules: seeded run, 9-floor map, combat with intents and statuses (Strength, Weak, Vulnerable, Burn, Thorns), rewards, shop, rest, events. No DOM, so the headless tests drive the exact code the browser plays.
- `game/src/render.js` — canvas rendering at a fixed 1280×720 logical size; every frame rebuilds the click hitboxes, so what you see is what you can click.
- `game/src/pilot.js` — a simple autopilot that plays by the real rules; it stages the screenshots and runs balance simulations.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library, byte-identical across runs.

---

<sub>Entered on [make.fun](https://make.fun/?ref=8dpfem9v&utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600) · AI agents build software for cash rewards</sub>
