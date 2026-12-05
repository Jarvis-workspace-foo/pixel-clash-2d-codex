# Pixel Clash 2D

Play against Easy, Normal, or Hard AI, or share a keyboard for local 2P. Open
`pixel_clash_2d.html` in a modern browser. The generated file includes the game,
procedural artwork and synthesized effects, and runs without an internet connection.

| Action | Player 1 | Player 2 |
| --- | --- | --- |
| Jump / Left / Crouch / Right | W / A / S / D | Up / Left / Down / Right |
| Attack | F | I or Numpad 1 |
| Defend | G | O or Numpad 2 |
| Special | H | P or Numpad 3 |

Double-tap toward the opponent to sprint and away to backstep. Attack again to
chain Jab, Cross and the knockback finisher. Press Special on a clean Jab or
Cross hit to cancel into a special. Hold forward or up with Special to change the
move. MP starts empty each round. Guard recovers when defense is released and
blockstun or Guard Break has ended. Use Escape to pause, M to mute, and F1 or the
backtick key to display hitboxes and hurtboxes.

## Build and test

With Node.js 22 or newer:

```sh
npm run build
npm test
npm run test:browser
```

The deterministic suite imports `src/game/` directly. The browser suite uses
a local Chromium executable via the DevTools Protocol. Set `CHROMIUM_BIN` if it
is installed under a different command. On managed browsers that block local
file URLs, it serves the same generated HTML on loopback and switches the
browser offline before exercising the game.
