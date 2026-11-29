[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/trtglhdry-commits/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/trtglhdry-commits/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# Timberworks — Build, Break, Rebuild

An original 2D physics sandbox game for the [make.fun bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300). Build structures from timber beams, steel balls, crates, wheels, ropes, bombs and gravity zones with your own small verlet physics engine — then watch them stand, sag, snap and collapse.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

- **Toolbar (keys 1–9):** Beam, Ball, Crate, Wheel, Rope, Bomb, Gravity zone, Grab, Erase
- **Build:** drag to lay beams and ropes; beams weld to nearby joints so structures hold together. Placement snaps to a 20 px grid (G toggles it).
- **4 challenge levels:** Bridge the Gap, Tower to the Flag, Knock It Down, Roll It Home — each with a parts budget and a 3-star par.
- **Free Play Sandbox:** no budget, no timer. A demo scene (bridge, tower, rolling cart, swinging rope, low-g zone) is already built when you load.
- **Feel:** breakable joints that glow red under strain, particles, screen shake, explosion flashes, and fully synthesized WebAudio SFX + a quiet music loop (M mutes, Space pauses, R resets).

## How it is built

- `game/src/physics.js` — deterministic verlet engine: particles, distance constraints, collisions, breakable joints, bombs, gravity zones
- `game/src/parts.js` — every buildable part and preset structure (beam, ball, crate, wheel, rope, bomb, tower, bridge, cart)
- `game/src/levels.js` — the four challenge levels: setup, win/fail rules, star par
- `game/src/render.js` — canvas scene, textured materials, particles, screen shake
- `game/src/audio.js` — synthesized WebAudio SFX and music, no audio files
- `game/src/input.js` — mouse tools, grid snap, grab and erase
- `game/src/main.js` — fixed-timestep loop, HUD, level flow, scripted screenshot scenes
- `main.ts` — copies `game/` + `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts`

Everything runs offline from static files; no network requests, no libraries, no audio files.

## License

MIT — see [LICENSE](LICENSE).
