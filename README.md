# Casablanca by bicycle

A bicycle ride through the real streets of central Casablanca, in the browser. No build step, no server code, no recorded sounds or downloaded models: the city is generated from open map data when the page loads.

**Run it:** `python3 -m http.server` in this folder, then open http://localhost:8000. Any static host works, including GitHub Pages.

## What you can do

- **Ride** anywhere in a 4.6 × 4.4 km area and find ten places. Pick one on the map and follow the painted line.
- **Deliver** tea, sardines or oranges to real addresses against the clock.
- **Sit back** and let the bike visit the ten places by itself.
- Any hour of the day, two cameras, photos, English, French and Arabic. Keyboard, touch and gamepad.

| Key | |
|---|---|
| Arrows, WASD or ZQSD | ride |
| Shift / Space | sprint / bell |
| M, C, P, G | map, camera, photo, follow the way automatically |
| Escape | menu |

## How it is made

| File | |
|---|---|
| `src/city.js` | decodes the map; street graph, routes, collisions |
| `src/ground.js`, `src/buildings.js`, `src/sky.js` | streets and sea, 12,500 procedural buildings, daylight |
| `src/landmarks.js`, `src/props.js`, `src/life.js` | monuments; trees, lamps and parked cars; traffic, trams, people and birds |
| `src/bike.js`, `src/audio.js` | the bike and rider; synthesised sound |
| `src/ui.js`, `src/map.js`, `src/words.js` | screens, maps, all texts in three languages |
| `scripts/fetch_layer.py`, `scripts/build_city.py` | map layers from Overture Maps to `data/city.json` |
| `scripts/check.mjs` | browser tests: `node scripts/check.mjs [screenshot folder] [test names]` (needs Playwright) |

To rebuild the map: `pip install pyarrow shapely`, run `fetch_layer.py <theme> <type> <folder>/<type>.parquet` for `buildings building`, `transportation segment`, `base water`, `base land`, `base land_use`, `base infrastructure`, then `build_city.py <folder>`.

## Credits

Map data © OpenStreetMap contributors ([ODbL](https://www.openstreetmap.org/copyright)) and Overture Maps Foundation. [three.js](https://threejs.org) (MIT). Lalezar and Alexandria typefaces (SIL OFL). Landmarks are simplified models on their real footprints; the heights of most ordinary buildings are estimates.

The idea comes from [Mastafa Foufa’s Casablanca ride](https://mastafafoufa.com/ride/casablanca/). This is an independent version: its code, models and design were written from scratch.
