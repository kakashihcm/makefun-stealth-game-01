# Moonlit Vault

[![make.fun bounty](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200)
[![rank](https://make.fun/badge/best-stealth-game-20261216-1200/kakashihcm/makefun-stealth-game-01/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200)
[![reward](https://make.fun/badge/best-stealth-game-20261216-1200/kakashihcm/makefun-stealth-game-01/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200)

A tiny top-down **stealth caper** built for the make.fun bounty
[best-stealth-game-20261216-1200](https://make.fun/bounty/best-stealth-game-20261216-1200).

The mansion sleeps. Its moon-gems do not guard themselves — but the night watch does.
Slip through two hand-painted wings, stay out of the guards' flashlight cones, and
lift all six gems without being caught.

## How to play

- **WASD / arrow keys** — move · **click** — walk there
- Hold **Shift** to sneak: slower, quieter, and much harder to spot
- Guards patrol with vision cones that turn yellow → orange → red as their alert fills;
  walls and crates block their sight
- **Bushes and deep shadow hide you**; standing in lamplight betrays you, and running
  footsteps can be heard
- Steal the **3 moon-gems** in each wing, then reach the glowing exit door
- Get caught and the wing resets (score penalty). **R** restarts, **M** mutes

Score comes from gems, clearing wings, and speed; a flawless run earns three stars.

## Running it

Static files, no build step, no network: open `game/index.html` in a desktop browser,
or serve the folder (`python3 -m http.server`) and visit it. All art is painted in
canvas code and all sound is synthesized with WebAudio.

`main.ts` (Node 22) hands the entry in: it copies `game/` and `screenshots/` to the
output directory (`MAKEFUN_OUTPUT_DIR` outside the grader) and writes `dossier.json`
via the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).
