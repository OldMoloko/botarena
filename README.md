# BotArena · Deterministic Duel Intelligence

A fully offline browser laboratory for sealed-bid delivery bot strategies.

## Run
Double-click `game/index.html` or serve `game/` with any static web server. No build step, dependencies, network requests or credentials required.

## Gameplay
Exactly 30 seeded orders per leg, each 1–5 capacity units and price ceiling 8–28 points. Each bot has 24 capacity units; an integer bid must be strictly higher than `3*size`, at most the ceiling, with enough capacity remaining. Lowest valid bid wins; seat 1 wins ties. Winner consumes capacity and earns bid minus cost. Run the exact same order sequence twice, swapping seats, then compare aggregate profit. The log hash is an FNV-1a checksum of the canonical generated duel, not a cryptographic signature.

## Bot interface
Register a new entry in `game/engine.js` under `bots`, with `name`, `version`, `description`, `color`, and `bid(state)`. The visible state is immutable and contains seed, order, remaining, size, ceiling, cost and own capacity. Return an integer or `null` to pass. Use `rng(seed + ':your-bot:' + order)` rather than time or Math.random. Five shipped strategies include Sprint, Marge, Taktik v1, Zufall and Taktik v2. Both versions use the same test opponents and same seeds.

## Validation
`node --test tests/engine.test.cjs` runs independent checks including 500 two-leg duels. `python tests/ui_test.py` opens the real offline application in local Playwright Chromium and captures four genuine views. `MAKEFUN_OUTPUT_DIR=out node main.ts` packages the actual game and real screenshots using Make.fun's unmodified dossier helper.

## Competition status
Local work only. This package has not been submitted to Make.fun and no reward is claimed. A qualifying submission additionally needs the platform's required authentic AI build-session evidence.
