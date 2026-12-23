# Skylinks

3D mini golf across floating islands at golden hour. It runs entirely in the browser, and every island, tree, windmill and snail is sculpted in Blender.

![Windmill Meadow](public/og.jpg)

| Hole | Par | What gets in your way |
| --- | --- | --- |
| Windmill Meadow | 3 | Turning windmill sails, a banked corner, a bridge over the stream |
| Cascade Gorge | 5 | A swinging log, a ramp jump over the gorge, a spinner, a cannon up to the green |
| Sunset Point | 2 | A downhill lane and a giant snail in no hurry |
| Airmail Bay | 3 | A biplane that flies the ball to another island and parachutes it down somewhere on the green |
| Runaway Mine | 4 | A swinging log, then a mine cart over the gorge and through a loop |

## How to play

Pull back on the ball and let go. The further you pull, the harder it goes. Drag anywhere else to look around, and pinch or scroll to zoom.

With a keyboard: left and right aim, up and down set the power, space putts. Hold shift for fine control.

Landing in the water or off the course costs one extra stroke, and you play again from where you were.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # physics and leaderboard checks, plus a simulated golfer on every hole
npm run build    # static site in dist/
```

The game itself is a static site, so any static host works. The leaderboard also needs the function in `api/`, which runs on Vercel. Without it you can still play, and the leaderboard says it is not answering.

## Leaderboard

Every finished round is saved with the player's name and strokes per hole. The board shows each player's best round, and rounds with a different number of holes go on a separate board.

Scores live in a [Vercel Blob](https://vercel.com/docs/vercel-blob) store, one file per round. Connect a private store to the project and redeploy. A public store also works if you set `BLOB_ACCESS=public`. `npm run dev` keeps scores in memory until you stop it, unless `.env.local` holds the store's credentials (`vercel env pull`). Local scores never mix with the live board.

The server checks names and scores, but the game runs in the player's browser, so a determined cheater can still send a believable fake score.

## How it is made

`blender/courses.py` describes each hole once: lanes, slopes, streams, obstacles and scenery. Blender builds the islands from it, and exports the same height field and walls to the game's physics, so what you see is what the ball rolls on.

| Path | What it does |
| --- | --- |
| `blender/courses.py` | Hole layouts and obstacle timing |
| `blender/courses_magic.py`, `blender/props_magic.py` | Layouts and models for holes 5, 7 and 8 |
| `blender/props.py`, `build_kit.py` | Windmill, cottage, lighthouse, trees, flowers, obstacles |
| `blender/build_island.py` | Terrain, cliffs, curbs, planting, and light baked in Cycles |
| `blender/build_sky.py` | Volumetric clouds |
| `blender/pack.sh`, `simplify.mjs`, `split_kit.mjs` | Shrinks the exports into `src/assets` |
| `src/holes.ts` | Hole order, pars and where each island floats; the leaderboard server reads it too |
| `blender/rides.py`, `props_rides.py` | Timed paths, vehicles and scenery for the biplane and mine cart |
| `src/gadgets.ts`, `src/gadgets-view.ts` | Geysers, flippers, castle gate and magic doors: rules and looks |
| `src/physics.ts` | Ball physics |
| `src/ride.ts`, `rideview.ts` | Vehicles that carry the ball, and the camera that follows them |
| `src/world.ts`, `shaders.ts` | Three.js scene, water, grass, sky |
| `src/share.ts` | Scorecard picture and sharing |
| `src/main.ts` | Controls, camera, game flow |
| `src/leaderboard.ts` | Saving a round, placing, and the leaderboard window |
| `server/`, `api/` | Leaderboard checks, ranking and storage |
| `src/sound/` | Instruments, the ten tunes, the player and the sound effects, all generated in the browser |
| `src/audio.ts`, `soundmenu.ts` | Volume, saved choices, and the sound menu |
| `src/vfx.ts` | Ball trail, splashes, sparks and confetti, each with its sound |
| `tools/render-soundtrack.mjs` | Records the tunes to WAV and prints their levels |

To rebuild the assets, install [Blender 4.5](https://www.blender.org/download/lts/4-5/), add `scipy`, `shapely` and `pillow` to its bundled Python, and run:

```bash
BLENDER=/path/to/blender BLENDER_PYTHON=/path/to/blender/4.5/python/bin/python3.11 blender/build_all.sh
```

## License

[MIT](LICENSE), code and models. Fonts are Caprasimo and Figtree, both under the SIL Open Font License.
