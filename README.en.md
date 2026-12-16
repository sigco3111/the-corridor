# The Corridor

[![CI](https://github.com/joeychilson/the-corridor/actions/workflows/ci.yml/badge.svg)](https://github.com/joeychilson/the-corridor/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

An endless beat 'em up for the browser, inspired by the hallway fight in *Oldboy*. Play it at
[corridorfight.com](https://corridorfight.com).

<img src=".github/screenshots/midnight-club.jpg" width="800" alt="The fighter in the red jacket lands the fourteenth hit of a combo in the neon-lit Midnight Club while three more men in suits wait their turn">

The hallway never ends; you just see how far you can get. Button mashing won't take you far. Every attack shows its
color first: parry red, dash through violet, step out of a gold lane. Every fifth wave belongs to a boss with one trick
of his own.

It works with a keyboard and mouse, a gamepad or touch, in any browser with WebGL 2. There are no accounts, and your
best run is saved only in your browser. The site counts visits with Cloudflare Web Analytics.

## Controls

|                                | Keyboard and mouse | Gamepad |
| ------------------------------ | ------------------ | ------- |
| Move                           | WASD or arrows     | Stick   |
| Punch (hold to combo)          | J or click         | X       |
| Kick                           | K or Shift         | Y       |
| Parry (hold to guard)          | L or right click   | RB      |
| Dash                           | Space              | A       |
| Grab, or take an item          | E                  | B       |
| Tiger rush (when heat is full) | F                  | RT      |
| Use a pocket                   | 1, 2               | LB, LT  |
| Pause                          | Esc                | Start   |

The Controls screen lists the moves you can chain from these.

## Building

Needs [mise](https://mise.jdx.dev).

```
mise run dev        # play it locally, with live reload
mise run verify     # type check, tests and build
mise run preview    # the built game on Cloudflare's local server
mise run balance    # bots play seeded runs, to check difficulty
mise run bench      # frame time and texture memory (CHROMIUM=path to a Chromium binary)
mise run release    # build and deploy to corridorfight.com
```

The music and recorded effects aren't in this repository, because their license doesn't allow sharing them as files. A
build from here plays fine without them, with simpler sounds.

It's plain TypeScript and WebGL 2, with no game engine or framework. The fight runs at a fixed 120 steps a
second and is fully deterministic, which is how replays work: they're just the recorded inputs, played again.

## Credits

The art is painted with Google's Nano Banana 3, and [the prompts are here](art/prompts.md). Music and sound effects
were created in collaboration with [ElevenLabs](https://elevenlabs.io). [THIRD_PARTY.md](THIRD_PARTY.md) covers the
audio and the font.

## License

[MIT](LICENSE), except the files listed in [THIRD_PARTY.md](THIRD_PARTY.md).
