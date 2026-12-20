# lantern-archipelago-night-mail

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/sandiwahyudi19/lantern-archipelago-night-mail/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/sandiwahyudi19/lantern-archipelago-night-mail/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Lantern Archipelago — Night Mail Run.** You fly the last mail seaplane of a
lantern-lit archipelago, in chase view over moonlit water and palm islands.
Thread the glowing harbour rings, swoop low over lit docks to drop the mail,
crab into crosswind gusts, watch fuel, hull, airspeed, altitude and heading on
lit instruments, and bring her home to the lantern runway before dawn. Three
legs of rising wind and thinner fuel, a score chase with time and fuel
bonuses, stall warnings, island collisions, synthesised engine and chime
audio, and full keyboard, mouse and touch controls. No libraries, no network:
plain canvas and JavaScript under `game/`.

## How to play

- **Steer:** arrow keys or A/D to bank, arrow up/down to pitch. Hold the mouse
  (or drag on touch) and move away from centre to steer.
- **Throttle:** W/S, or drag the on-screen throttle lever.
- **Objectives:** follow the golden arrow. Rings: fly through the hoop.
  Docks: pass low over the green beacon and the mail drops itself.
  Runway: line up with the lantern strip, slow down, and touch down gently.
- **Space** drops a mail sack early for style, **P** pauses, **M** mutes,
  **R** restarts the leg. Climbing bleeds speed, diving buys it back; fly too
  slow and she stalls. Land before the dawn clock runs out.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand the entry in (copies `game/` and `screenshots/` out and writes
`dossier.json` with the vendored make.fun library):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots live in `screenshots/`; deterministic poses for retaking them are
`?shot=title`, `?shot=ring`, `?shot=dock` and `?shot=strip`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
