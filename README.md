# Emberline Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Humaedi95/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Humaedi95/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Play it on the [make.fun bounty page](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600) — a $100 prize for the best turn-based tactics game.

A turn-based tactics game built for the make.fun bounty **"Make the best turn-based tactics game"**. Command a squad of five heroes — Bara the Vanguard, Raka the Blade, Sela the Ranger, Nyala the Sparkweaver and Tirta the Medic — across a burning 10×8 grid and defeat all five ember foes before your squad falls.

## How to play

- **Your turn:** click one of your blue-ringed heroes to select them. Blue tiles are where they can move; click one to move. Click a red-highlighted enemy in range to attack.
- **Abilities:** press **A** (or the Ability button) to arm a hero's special: Bulwark shield, Dash, Double Shot, Ember Burst (area blast) or Mend (heal nearby allies).
- **End turn:** press **Space** (or the End Turn button). The enemy squad then takes its turn — each foe advances and attacks the weakest hero it can reach.
- **Terrain matters:** forest gives −2 damage taken, rocks block movement, ember tiles burn a unit for 2 damage when it ends a move there.
- **Win** by defeating all five enemies; **lose** if your whole squad falls. Score comes from damage dealt, +50 per enemy defeated, and a bonus for finishing fast.

## Controls

| Input | Action |
|---|---|
| Mouse click | Select unit / move / attack |
| Mouse hover | Preview a unit's move and attack range |
| Arrow keys | Move the cursor |
| Enter | Select / act on the cursor tile |
| Space | End turn |
| A | Arm / use ability |
| Esc | Deselect |
| R | Restart |
| M | Toggle sound |

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no libraries, no network requests — plain static files, and sounds are WebAudio oscillator blips. Screenshots are reproducible: `?shot=start|play|tactics|end&seed=1` stages a deterministic battle from a fixed seed.

## File structure

```
game/
  index.html        entry point (canvas + module script)
  src/
    main.js         bootstrap, input, render loop, AI pacing
    game.js         rules: grid, terrain, units, abilities, AI, autopilot
    render.js       Canvas 2D drawing: board, units, panel, overlays
    stage.js        deterministic ?shot= staging for screenshots
    audio.js        WebAudio oscillator sound effects
    rng.js          seeded RNG (mulberry32)
screenshots/        1-start.jpg, 2-play.jpg, 3-tactics.jpg, 4-end.jpg
```

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 A HUMAEDI.
