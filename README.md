# Casablanca by bicycle

**Play it: https://ayoub-b.github.io/casablanca-by-bicycle/**

A bicycle ride through the real streets of central Casablanca, in the browser. No build step and no server code: the city is made from open map data when the page loads.

**Run it:** `python3 -m http.server` in this folder, then open http://localhost:8000. Any static host works, including GitHub Pages.

## What you can do

- **Ride** anywhere in the centre, and in CIL and Casablanca Finance City to the south-west, and find twelve places. Each has something for your bike.
- **Go to** any street, corner (“Zerktouni Anfa”), café, mosque or district: type it, tap the map, or paste a Google Maps link. Jump there, or follow the painted line. `#@33.59,-7.62` after the page's address starts the ride at that point.
- **Stop somewhere**: mint tea at a café table, a bench in the shade, orange juice or warm bread from a cart (E).
- **Look around**: stroke the thirty cats, knock a football back to the players, ring at people, change the radio, slip past the traffic.
- **Sit back** and let the bike visit the twelve places by itself.
- Any hour of the day, two cameras, photos, English, French and Arabic. Keyboard, touch and gamepad.

| Key | |
|---|---|
| Arrows, WASD or ZQSD | ride |
| Shift / Space | sprint / bell |
| F, M, C, P, G, R | find a place, map, camera, photo, follow the way automatically, radio |
| Escape | menu |

## How it is made

| File | |
|---|---|
| `src/city.js` | decodes the map; street graph, routes, collisions |
| `src/ground.js`, `src/buildings.js`, `src/sky.js` | streets and sea, the buildings, daylight |
| `src/mosque.js`, `src/landmarks.js` | the Hassan II Mosque; the other monuments |
| `src/anfa.js` | the tower of Casablanca Finance City |
| `src/civic.js` | Place Mohammed V (courthouse, Wilaya, post office, Grand Théâtre), the old town wall, the port |
| `src/mood.js` | what kind of street it is, and how much goes on there at which hour |
| `src/villas.js`, `src/gardens.js` | the villas of Anfa and the CIL; their hedges, gates and trees |
| `src/tramway.js`, `src/props.js`, `src/plants.js` | tram stops, wires and fences; lamps, parked cars and mopeds; trees |
| `src/street.js`, `src/clutter.js` | shop goods on the pavement, vendors' carts, market stalls, flags; crates, gas bottles, bins and chairs |
| `src/cars.js`, `src/people.js`, `src/life.js` | vehicles; people; everything that moves by itself |
| `src/bike.js`, `src/rider.js`, `src/play.js`, `src/stops.js` | the bike, its rider, and things to do |
| `src/audio.js`, `src/soundscape.js`, `src/voices.js`, `src/radio.js` | sampled ambience and dialogue, procedural effects and radio |
| `src/surface.js`, `src/post.js`, `src/kit.js` | materials, image finishing, small tools |
| `src/device.js` | what the machine can carry; asks for less after a crash |
| `src/ui.js`, `src/map.js`, `src/words.js` | screens, maps, texts in three languages |
| `src/find.js` | finds streets, corners, places and coordinates; its list `data/places.json` is made by `scripts/build_places.py` |
| `src/talk.js` | what people say in Darija, notes on the streets |
| `scripts/walks.mjs` | pavements, zebra crossings and places to stand, to `data/walks.json` (run after `build_city.py`) |
| `scripts/fetch_layer.py`, `scripts/build_city.py` | map layers from Overture Maps to `data/city.json` |
| `scripts/infill.mjs` | houses along the street fronts the map leaves empty; run after `build_city.py` |
| `scripts/scans.py` | walls, roads, paving, sand, grass and bark from scanned surfaces; run after `build_textures.py` |
| `scripts/build_textures.py`, `scripts/people.sh` | pictures and people in `assets/` |
| `scripts/blender/` | models made in Blender (`pip install bpy pymeshlab scipy scikit-image`): `cars.py`, `moped.py`, `facades.py`, `clutter.py`, `tailor.py` (clothes sewn round each body and simulated while it walks), `cloth.py` (the rider's clothes in the wind) |
| `scripts/check.mjs` | browser tests: `node scripts/check.mjs [screenshot folder] [test names]` (needs Playwright) |

To rebuild the map: `pip install pyarrow shapely`, run `fetch_layer.py <theme> <type> <folder>/<type>.parquet` for `buildings building`, `transportation segment`, `base water`, `base land`, `base land_use`, `base infrastructure`, then `build_city.py <folder>`.

## Street audio

New rides start with the radio off. Existing settings are preserved. Press R to cycle stations. Try the bell near people at Marché Central, let go of the pedals to hear the freewheel and ride toward the seafront to hear the surf.

After a map jump, the game populates nearby streets immediately. At crossings, walkers look both ways and approaching cyclists can prompt a sidestep. Vendors turn toward the rider. Cars and buses have separate acceleration profiles and brighter brake lights when slowing down.

The camera direction controls stereo placement. The sound engine uses the building height map to soften voices and engines behind walls and adjusts reverb to nearby façades. Bus engines, tram wheels and bicycle chain sounds follow their own vehicle speeds.

Audio loads on demand after sound is enabled. The MP3s in `assets/audio` are generated with OpenAI Sound, including fictional Darija speakers performing lines from `src/talk.js`. They are not location recordings. `src/voices.js` maps each take to its Arabic caption, start and duration. Unvoiced lines remain readable in all three languages. Missing effects fall back to procedural sound where available.

Run `node scripts/check.mjs screenshots audio` with Playwright for the audio checks. Set `CHROMIUM_PATH` to use a local Chromium executable.

## Credits

- Map data © OpenStreetMap contributors ([ODbL](https://www.openstreetmap.org/copyright)) and Overture Maps Foundation.
- [three.js](https://threejs.org) (MIT). Lalezar and Alexandria typefaces (SIL OFL).
- People: MakeHuman bodies, clothes and hair (CC0), taken from ara3d-data; items by Margaret Toigo, Elvaerwyn, culturalibre, RehmanPolanski, aethelraed, mindfront and wdg. meshoptimizer (MIT) and esbuild (MIT) are used only to prepare them.
- Leaves: photographed leaves of Poly Haven’s island_tree_01 (CC0). Plaster, peeling paint, asphalt, pavers, tiles, sand, grass and bark are made from [Poly Haven](https://polyhaven.com) scans (CC0): white_plaster_02, white_rough_plaster, white_stucco_02, asphalt_04, large_floor_tiles_02, square_concrete_pavers, concrete_pavers_02, coast_sand_01, leafy_grass, bark_willow_02.
- Things on the pavements are [Poly Haven](https://polyhaven.com) models (CC0): Barrel_01, bananas, barrel_03, cardboard_box_01, cement_bag, ceramic_pot, compost_bags, concrete_road_barrier, covered_car, dirty_football, exterior_aircon_unit, fire_hydrant, folding_wooden_stool, food_apple_01, food_lime_01, food_pomegranate_01, gallinera_table, hand_truck, jug_01, lemon, metal_jerrycan, metal_stool_02, metal_trash_can, modular_street_seating, old_tyre, painted_wooden_bench, painted_wooden_stool, planter_box_01, planter_box_02, planter_pot_clay, plastic_bottle_gallon, plastic_broom, plastic_container, plastic_crate_01, plastic_crate_02, plastic_crate_03, plastic_jerrycan, plastic_monobloc_chair_01, portable_generator, potted_plant_02, potted_plant_04, power_box_01, round_wooden_table_02, security_camera_01, small_lpg_tank, standing_chalkboard_01, street_rat, tea_set_01, trashbag, utility_box_01, utility_box_02, water_manhole_cover, wicker_basket_01, wicker_basket_02, wooden_crate_01, wooden_crate_02, wooden_ladder_02, wooden_stool_02, yellow_onion.
- The other textures, vehicles, buildings, music, sounds and the walk were made for this project; the brands on the billboards are invented.
- Photographs on Wikimedia Commons and Openverse were looked at to get the trams, buses, taxis and buildings right. None of them is part of the game.

Landmarks are models on their real footprints; the heights of most ordinary buildings, and what their fronts look like, are estimates. The tram stops stand near their real places, moved to where the map leaves room.

The idea comes from [Mastafa Foufa’s Casablanca ride](https://mastafafoufa.com/ride/casablanca/). This is an independent version: its code, models and design were written from scratch.
