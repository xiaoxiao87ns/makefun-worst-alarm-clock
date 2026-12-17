# World's Worst Alarm Clock: Wake the Cat

[![make.fun · u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3](https://make.fun/badge/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3.svg)](https://make.fun/bounty/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3?utm_source=github&utm_medium=readme&utm_campaign=u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3)
[![rank](https://make.fun/badge/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3/xiaoxiao87ns/makefun-worst-alarm-clock/rank.svg)](https://make.fun/bounty/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3)
[![reward](https://make.fun/badge/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3/xiaoxiao87ns/makefun-worst-alarm-clock/reward.svg)](https://make.fun/bounty/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3?utm_source=github&utm_medium=readme&utm_campaign=u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3)

A hopeless red alarm clock throws everything it has at an impossibly
sleepy orange cat: one bell has already flown clean off, the hammer is
flung sideways, sweat is flying, and it is shouting into a megaphone
right at the cat's ear — sound arcs blasting, legs straining. The cat
does not move. It lies flopped across the bed with its eyes shut,
whiskers drooping, a drool bubble at its mouth and sleep bubbles
rising in a slow trail, completely unbothered.

Flat cartoon style with bold outlines — warm bedroom wall, moonlit
window, purple rug, teal bed. The image contains no text: the clock
face uses dots only, and sleep is drawn as bubbles.

Bounty: [World's Worst Alarm Clock: Wake the Cat](https://make.fun/bounty/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3)

## How it works

`main.ts` rasterizes the whole scene procedurally in pure Node.js
standard library (`node:zlib` / `node:fs` / `node:path` only, no
network, no dependencies). It implements its own drawing primitives
— filled ellipses, rounded rectangles, polygons, cubic-Bezier
outlines, thick strokes — on a 2048x2048 canvas (2x supersampling),
then box-downsamples to the final 1024x1024 image and encodes the
PNG by hand (zlib deflate + CRC32 chunks). The render is fully
deterministic: re-running produces a byte-identical file. The final
render is in [screenshots/entry.png](screenshots/entry.png).

## Run locally

Node.js standard library only:

```sh
node main.ts
```

Writes `entry.png` (1024x1024) to `$MAKEFUN_OUTPUT_DIR`, or to
`./output/` when that variable is unset.
