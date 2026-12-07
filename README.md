# Merpati FC vs Elang FC — Liga Nusantara

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Flowjack94/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Flowjack94/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

A complete 2D arcade soccer game, played with keyboard and mouse, built
for the make.fun bounty **"Make the best soccer game"**. Two original
Indonesian clubs — **Merpati FC** (sky blue, Jakarta) vs **Elang FC**
(amber, Bandung) — play a full 90-minute match (sped up to 3 real
minutes) at Stadion Gelora Merpati.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/` is plain static files and
every sound is synthesised with WebAudio.

## Controls

- **WASD / arrow keys** — move the highlighted player (auto-switches to
  the Merpati player nearest the ball)
- **Space / X** — pass to the best teammate ahead
- **C** — shoot at the far post (the ball rises as it flies)
- **Shift** — sprint while moving; standing still, a tap is the power shot
- **Mouse click** — pass toward the teammate nearest the click, or a move
  order when you don't have the ball
- **P** — pause · **R** — restart · **M** — mute · **Enter** — kick-off

## What is in the game

- Full match flow: title screen, kick-off, goals with celebration and
  crowd roar, full-time screen with match stats, restart
- Mechanics: passing (straight and bent), pressing, shooting with lift
  and curve, stamina (sprint drains it, tired players slow down),
  goalkeeper AI, throw-in restarts
- A crowd that jumps and cheers when a goal goes in, a synthesised
  referee whistle, kick thumps and a goal horn
- Original names, kits and art — everything is drawn on the canvas

## Layout

- `game/index.html` — the page and canvas
- `game/src/config.js` — pitch, teams, timing, physics, stamina, AI tuning
- `game/src/world.js` — players, ball physics, possession, AI, goals
- `game/src/shots.js` — picking where a pass or a shot goes
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesised sounds (WebAudio, no audio files)
- `game/src/render.js` — pitch, goals, players, ball, crowd, scoreboard
- `game/src/main.js` — game loop and match states
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`, writes
  `dossier.json` with the vendored make.fun library)

## License

MIT — see [LICENSE](LICENSE).
