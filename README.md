# Casablanca by bicycle

**Play it: https://ayoub-b.github.io/casablanca-by-bicycle/**

A bicycle ride through the real streets of central Casablanca, in the browser. No build step and no server code: the city is made from open map data when the page loads.

**Run it:** `python3 -m http.server` in this folder, then open http://localhost:8000. Any static host works, including GitHub Pages.

## What you can do

- **Ride** anywhere in the centre, and in CIL and Casablanca Finance City to the south-west, or simply follow the coast. Stop for tea, listen to the street or look around.
- **Go to** any street, corner (“Zerktouni Anfa”), café, mosque or district: type it, tap the map, or paste a Google Maps link. Jump there, or follow the painted line. `#@33.59,-7.62` after the page's address starts the ride at that point.
- **Stop somewhere**: mint tea at a café table, a bench in the shade, orange juice or warm bread from a cart (E).
- **Look around**: watch the street cats, knock a football back to the players, ring at people, change the radio, slip past the traffic.
- **Sit back** and let the bike visit the twelve places by itself.
- Any hour of the day, two cameras, photos, English, French and Arabic. Keyboard, touch and gamepad.

| Key | |
|---|---|
| Arrows, WASD or ZQSD | ride |
| Shift / Space | go faster / ring or honk |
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
| `src/drive.js`, `src/vehicles.js`, `src/carrossa.js` | alternate controls, geometry and donkey gait |
| `src/couriers.js`, `src/curbside.js` | delivery traffic and handoffs |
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

## Free riding and optional game mode

**Ride** starts a free ride. The garage is open, with separate bike choices for free riding and the game. Cats, people, cafés, weather and traffic remain in the city. **Menu → Settings → Clear view** hides the instruments, speech bubbles and notices. The riding controls and sound remain available.

Open **Menu** during a ride to switch between bicycle, motorbike and skateboard. The donkey cart is tucked away under **Menu → Settings → Carrossa**. The choice is saved on this device. Switching brings you to a stop in the current street. A timed race temporarily puts you back on the bicycle.

Hold forward to pedal, open the throttle, push off or walk the donkey. Use Shift or the double arrows for more speed. Let go to coast or slow the cart. Brake to a stop, then release and press again to back up. Press C or tap the camera to see the handlebar instruments, watch the skateboarder balance or look down the reins.

For races, collections and rewards, turn on **Menu → Settings → Game mode**. Turning it off returns to free riding and keeps past records and collections. Both preferences are local to the browser.

Open **Menu → Casablanca Cup** while riding. Pick a course and ride through the blue ring before finishing in the gold ring. Each course has three time targets. Earn six stars across the series to unlock the lagoon frame in the garage.

| Event | Start | Split | Finish |
|---|---|---|---|
| Market run | Clock Tower | United Nations Square | Marché Central |
| Harbour sprint | Marina | Casa-Port | Clock Tower |
| Garden crossing | Mohammed V Square | Sacré-Cœur | Twin Center |

The clock follows simulated riding time, starting on the first forward pedal stroke. Stopping along the way counts, opening a menu pauses the run, and a hard impact adds three seconds. The race clock warns you about upcoming turns and wrong-way riding. If blocked, use the road button in the menu to rejoin behind your current position for a three-second penalty. A translucent green cyclist and a matching marker on the minimap replay your personal best for that course. Times, splits and up to 20 minutes of route samples stay in this browser’s local storage.

On touchscreens, slide farther from the middle of the steering arrows for a sharper turn. Touch high on the brake for light pressure and slide down for full braking. Hold to stay stopped, then release and press again to back up. Dirt and setts offer less grip than asphalt.

Enable **Atlantic showers** beside the time controls for rain, reduced visibility and wet-road braking. The setting persists locally and the extra audio only downloads with rain and sound enabled. Weather locks when a race starts. Dry and wet rides have separate records and replays. The Cup counts the higher medal on each route across both conditions.

On supported devices the sound section of the menu offers **Off**, **Light** and **Full** vibration. Light keeps event cues and skips continuous road feedback. Full also gives brief pulses on rough surfaces. Reduced motion defaults to Off. The game uses the browser Vibration API or a connected gamepad’s dual-rumble actuator. iPhone Safari does not expose the Vibration API. The brake gauge and bell animation also work without phone vibration.

## Checking performance

Open **Menu → Settings** after riding to see average fps and the 95th and 99th percentile frame times. Samples exclude menus and hidden tabs. The extra rows count uninterrupted riding above 5.4 km/h in daylight, darkness or rain. Use **Save performance report** to download a local JSON summary with frame counts, timings, startup, quality, resolution, decoded audio size and available vibration interfaces. Nothing is transmitted. A detected interface does not verify physical feedback. In a console, `ride.resetPerf()` clears the sample and `ride.perf()` reports startup time, active quality, decoded street audio bytes and frame statistics. Timing is local to the page.

Run `node scripts/check.mjs screenshots systems audio phone challenge` for feature checks. The challenge test positions the bike at each gate to check scoring. Run the separate `course` test for a simulated controller ride through live traffic. The controller can use the same penalised recovery as a player. Its log shows how often it did so. Set `HARBOUR_TRIALS=3` for repeated Harbour Sprint rides with 100 m sector timings. Run `node scripts/check-routes.mjs` to check the divided carriageways, wall clearance and travel direction separately. Browser tests simulate vibration calls and cannot measure the physical vibration motor.

For real-time sampling, run `node scripts/check.mjs screenshots benchmark`. The default harness uses SwiftShader for compatibility. Set `NATIVE_GPU=1` to let Chromium choose the graphics driver and verify the renderer in the output. Use `SCENE_SECONDS=200` for three 200-second scenes. The benchmark includes transitions and reports each scene separately. Software rendering rates do not establish device performance. For phone validation, ride through the market, a busy boulevard and a night street, then check frame times after the device has warmed up.

## A short ride through the centre

Choose [Cinéma Rialto](https://ayoub-b.github.io/casablanca-by-bicycle/?place=rialto), [Marché Central](https://ayoub-b.github.io/casablanca-by-bicycle/?place=market) or [Rick’s Café](https://ayoub-b.github.io/casablanca-by-bicycle/?place=ricks) and start a ride. The landmark links position the bike for a view of the street front. You can also find all three by name in **Go to**. Try the afternoon with headphones and the radio off.

The street fronts in `src/frontages.js` are original 3D interpretations of these Wikimedia Commons photographs.

- [Cinéma Rialto](https://commons.wikimedia.org/wiki/File:Cinéma_Rialto_à_Casablanca_le_19_juillet_2026_-_Photo_Bertrand_SOUBEYRAND.jpg) inspired the drum, stepped roofline and red wraparound lettering.
- [Rick’s Café](https://commons.wikimedia.org/wiki/File:Entrance_to_Rick’s_Café_in_Casablanca.jpg) shows the twin palms, grilled salon windows, white balustrade and wooden doors.
- The [Marché Central clock arch](https://commons.wikimedia.org/wiki/File:Κεντρική_Αγορά_Καζαμπλάνκα_1821.jpg) and [produce displays](https://commons.wikimedia.org/wiki/File:Casa_didier55_004.jpg) informed the market gate and stalls.

Dimensions and street positions are approximate. The café footprint was added near its mapped point of interest. The two sides of the market share a gate design. The interiors are closed. No photographs are bundled.

## Between landmarks

Start a free ride at the [neighbourhood café near the Rialto](https://ayoub-b.github.io/casablanca-by-bicycle/?place=shops) or the [msemen counter](https://ayoub-b.github.io/casablanca-by-bicycle/?place=bakery). Try 16:00 with sound on. Stop by the counter for a little while to hear an order. Shoppers, stock, shutters and lights follow each trade’s hours. An empty wooden counter remains after closing.

The six trades in `src/commerce.js` have 24 invented Arabic and French signs. Five additional café names come from nearby Overture points in `data/places.json` and appear once each on a suitable wall within 17 metres of the point. Their displays and hours are illustrative. Sidewalk width determines whether there is room for wares, a seller and a queue.

Passing walkers can join the queue and continue on foot with their purchases. All 220 staffed shops have an exit. The 94 connectors in `src/approaches.js` cover frontages beyond a direct pavement link. Three include a kerb wait and use the same gap and driver yielding checks as other crossings. Run the `district` browser check after changing the street geometry. It walks the connectors, checks clearance against the loaded scene and verifies each handoff to the pavement network. The counter remains visible beyond the range of its detailed stock on Low.

At unsignalled junctions drivers compare their arrival times and road priority. A queue of stopped cars pulls away in stages. On the bike, the three-speed hub briefly eases pedal force during shifts. A northwesterly breeze changes drag and wind noise, with shelter from nearby buildings.

## Street audio

New rides start with the radio off. Existing settings are preserved. Press R to cycle stations. Try the bell near people at Marché Central, let go of the pedals to hear the freewheel and ride toward the seafront to hear the surf.

After a map jump, the game populates nearby streets immediately. At crossings, walkers look both ways and approaching cyclists can prompt a sidestep. Vendors turn toward the rider. Cars and buses have separate acceleration profiles and brighter brake lights when slowing down.

**Daba** is a fictional local delivery service. Look for its insulated boxes near Marché Central. Couriers filter past queues and sometimes start before a green in dry conditions. At an accessible curb a customer can walk over, take a bag and return to the pavement. If the way stays blocked the pair can abandon the exchange. The courier checks for approaching traffic before pulling out.

Run `node scripts/check-couriers.mjs`, `node scripts/check-drive.mjs`, `node scripts/check-carrossa.mjs` and `node scripts/check-body-language.mjs` to test the simulation without WebGL. In Chromium, `node scripts/check.mjs '' travel handoff courierVisit travelAudio` checks mode switching, a staged curbside transfer on the market map, live courier traffic and the audio lifecycle. Replace the empty quotes with an existing directory to save screenshots and audio.

Drivers choose their outgoing street before reaching the intersection. They ease off for a bend and keep rolling when the street continues straight. Listen for changes in engine load and the air valve as a bus stops. On the bicycle, pressure peaks twice each crank revolution. The chain responds to that pressure, the frame rocks from side to side and the rider shifts weight during braking. Full vibration adds a light tap when you take up the pedals at low speed.

The camera controls where you hear each nearby speaker and passing vehicle. The browser uses headphone spatialisation (HRTF) for up to three foreground sources, or two on devices reporting four or fewer CPU threads. Other sounds use stereo panning. Buildings muffle sounds behind walls. Eight short probes on the height map set the street reverb and estimate the delay, direction and level of the first reflection from a passing vehicle. This approximates the street geometry. Headphones make the change easiest to hear.

Audio loads after sound is enabled. Of the 25 stereo backgrounds across six settings, 23 are excerpts from eight Casablanca field recordings, totalling 10 minutes and 44 seconds before crossfades. The two surf backgrounds, additional effects and six fictional Darija speakers use OpenAI Sound. Engine speed tracks throttle, shifts and closing speed. Close passes line up with the nearest approach of a bus, scooter, car or tram. At cafés, glasses, chairs, coins and the espresso machine stay at the table as you move on. During nearby dialogue, a filter briefly reduces competing frequencies around 2.1 kHz in the background. `src/voices.js` maps each greeting to its Arabic caption, start and duration. Unvoiced lines remain readable in all three languages. Missing effects fall back to procedural sound where available.

Nearby footsteps follow the walk cycle, and cup sounds follow a seated drinker or a café order. The mixer chooses the closest contact of each type, pans it relative to the camera and suppresses sounds behind walls. Brake pressure triggers the lever and controls the friction sound together with wheel speed and wetness.

The motorbike, skateboard and donkey cart use separate effects made with OpenAI Sound. Engine pitch and filter follow speed and throttle. The skateboard sound follows wheel speed and road surface. Hoof sounds use the animated walk and trot phases. The mixer fetches the selected mode’s file on demand, releases it on switching and cancels pending dialogue requests when the rider moves out of earshot.

Each field excerpt lasts 28 seconds, with a high-pass filter, level matching and a crossfade on playback. File suffixes follow the order of the listed start times. The scenes evoke similar settings around Casablanca. Marché Central uses recordings from covered markets elsewhere in the city. In `market3.mp3` the closest counting phrases were separated by time, frequency and stereo correlation. They play from the west stall via `vendor.mp3`, in sync with the remaining stereo crowd. Some background sound remains in the separated voice.

| Audio files in `assets/audio` | Recording and credit | Start times in seconds |
|---|---|---|
| `avenue.mp3` | [Morning traffic, mopeds and horns](https://freesound.org/people/kyles/sounds/451107/) by kyles, [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | 5.9 |
| `avenue2–5` | [Morning traffic](https://freesound.org/people/kyles/sounds/451119/) by kyles, CC0 | 4, 34, 65, 102 |
| `alley`, `alley3`, `alley5` | [Old Medina alley, footsteps and birds](https://freesound.org/people/kyles/sounds/451114/) by kyles, CC0 | 0.6, 50, 93 |
| `alley2`, `alley4` | [Medina alley and birds](https://freesound.org/people/kyles/sounds/451113/) by kyles, CC0 | 13, 70 |
| `market` | [Covered market, butcher stalls and voices](https://freesound.org/people/kyles/sounds/451096/) by kyles, CC0 | 0.4 |
| `market2–5`, `vendor` | [Old Medina covered market](https://freesound.org/people/kyles/sounds/451097/) by kyles, CC0 | 5, 38, 75, 109. The counting is from the excerpt starting at 38. |
| `terrace`, `terrace2–3` | [Street café with mopeds and traffic](https://freesound.org/people/kyles/sounds/451105/) by kyles, CC0 | 0.4, 30.5, 60.9 |
| `balcony`, `balcony2–5` | [Rue el Oraibi Jilali at 22:30](https://archive.org/details/aporee_39524_45177) by speltier, radio aporee, [Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/) | 1.8, 36, 67, 103, 145 |

The scooter in `close.mp3` also uses 12.22–15.46 seconds from the street café recording.

`src/locations.js` shuffles each setting's recordings and prepares the next one five seconds ahead. It keeps at most two decoded backgrounds and reuses a cached buffer if you turn back. Run `node scripts/check.mjs '' audio placesAudio longAudio` to test six environments including the seafront, head turns, stall placement, 155 seconds of transitions at the market, rain and the decoded audio budget.

For the 50-second stereo demonstration, run `mkdir -p listening`, then `node scripts/check.mjs listening listen` and `ffmpeg -f s16le -ar 48000 -ac 2 -i listening/ride.pcm -af "volume=3dB,alimiter=limit=0.84:level=false:attack=4:release=100:latency=true,afade=in:d=0.15,afade=out:st=48.25:d=1.75" listening/ride.wav`. It stages encounters and street widths using the ride mixer with the radio and random events off.

To hear a staged 12-second ride past a taxi to a tea table, create a directory called `listening`, run `node scripts/check.mjs listening soundcheck`, then run `ffmpeg -f s16le -ar 32000 -ac 2 -i listening/street.pcm listening/tea.wav`. This uses the browser audio mixer and a scripted sequence of positions and cues.

The ambient exchanges in `src/conversations.js` use 32 edited takes from the six saved fictional voices. Friends can start a reply over the end of a phrase. Both speakers keep independent mouth motion and positions. A second pair can carry on a quieter conversation independently, with its own position, filtering and timing. Only the foreground conversation gets captions. For example, listen for shoppers by the market gate during the day, a couple outside the Rialto in the afternoon or friends ordering tea. Turning the camera pans the speakers. Moving out of earshot cancels the next reply. Each group has a 90-second cooldown.

There are also 22 two-person conversations in `src/local-talk.js`. They cover everyday matters like lost keys, crowded roads to Aïn Diab, an order waiting downstairs and small change at the market. Each exchange loads as a single short MP3 only when selected. The two lines retain independent lip movement, direction and timing. Run `node scripts/check.mjs '' talkCity` to decode all 44 lines and test a conversation through the mixer.

The shop exchanges in `src/orders.js` add 24 edited takes from the same six fictional voices. Customers can ask about fresh bread, order a noss noss, ask for a phone charger or compare caftans. The rider hears each speaker from their own position, with captions in Darija and optional English or French translations.

Run `node scripts/check-streets.mjs` for traffic, gears, shopper movement and dialogue checks. Run `node scripts/check.mjs screenshots audio shops streetVisit frontages` with Playwright for the audio, phone and street view checks. Set `CHROMIUM_PATH` to use a local Chromium executable.

## Light in the streets

The lighting follows the [Afterlight article](https://developers.openai.com/blog/building-afterlight-with-astra) in separating the view-independent part of diffuse lighting from live shadows and reflections. Casablanca has a moving sun. The offline calculation samples the path of the sun at 08:30, 13:00 and 17:30, then the shader blends the two nearest fields using the sun direction. The direct light, sky visibility and shadow map are independent of this blend.

Run `node scripts/daylight.mjs` with g++ (C++17 and OpenMP) and ImageMagick installed to regenerate `assets/daylight.webp` after changing building footprints, heights or the wall palette. Each 8 m cell has up to four outdoor sample points. At each point the baker casts 16 horizontal rays to find nearby walls, then tests sun visibility along the height of each wall. It stores one diffuse bounce in linear RGB with a square root encoding. This approximates the light at street level. Individual signs, windows, trees and passing cars are absent from the bake. A phone decodes a reduced copy and fades out the extra lighting samples between 42 and 76 metres. Recovery mode retains the sky visibility map alone.

Run `node scripts/check.mjs screenshots daylight` with an existing output folder to render Marché Central and the Medina with the wall light switched off and on. Both captures use the same camera, geometry, exposure, grain and shadow map. The test checks the pixel response and draw counts.

## Traffic contact and rider recovery

Traffic contact uses the swept outlines of both vehicles. A scrape preserves motion along the side of the car. A direct hit brakes the driver and can turn the rider, who braces and takes a recovery step at low speed. The bicycle and motorbike rigs plant the supporting foot in world space. At close range the driver uses the shared portrait texture, flexes both elbows and turns toward the rider without releasing the wheel. Run `node scripts/check.mjs screenshots cabin` to compare the three poses and verify parked cars stay empty. A map jump or a vehicle change resets the reaction.

Run `node scripts/check-impact.mjs` to check vehicle contacts and `node scripts/check-brace.mjs` to check the moving rig at 20, 30, 60 and 120 simulation steps per second. With Playwright installed, run `mkdir -p screenshots` and `node scripts/check.mjs screenshots impacts` to stage thirteen taxi contacts across the four modes. This also reports CPU step time in a touch viewport. Physical phone frame rate and vibration still need device testing.

## People and performance

Pedestrians shift weight in two steps to make space, look for traffic and turn their shoulders during greetings. The voice envelope drives gesture accents. The walk animation corrects drift when a shoe is planted. Run `node scripts/check-body-language.mjs` to exercise these movements.

Yellow and orange delivery riders carry insulated boxes from the fictional Daba fleet. They look for space on both sides of a queue, lean as they weave and merge when space opens. Some take priority at unsignalled junctions and start up to 1.6 seconds before green on dry roads. Predicted conflicts with the rider, other vehicles, pedestrians and trams still slow them down. Run `node scripts/check-couriers.mjs` for traffic scenarios and `node scripts/check.mjs '' courierVisit` to check a market visit.

56 fictional portraits generated with OpenAI's image model share eight 3D MakeHuman bodies. Each body has a second Blender rig with different joint positions, proportions and motion. The two profiles share geometry and a draw call at the same detail level. Lower memory configurations can fall back to the original eight. Swinging bags follow the selected wrist path and stride length follows leg proportions. Two extra texture sheets supply 48 of the faces. Each nearby person uses an individual portrait, cheek and chin adjustments, build and hair tint without a separate draw call. Blender reshapes cheeks and jaws, maps the portrait texture to the face and builds glasses for Khadija and Driss. The game uses expressions, blinking and small nods for nearby people. Every 20 milliseconds, the voice track drives jaw aperture and lip width separately using energy in different frequency bands. These controls approximate articulation and do not recognize phonemes. Eyes track the other speaker, with brief glances away. A nearby walker can turn toward the bell, angle into a sidestep and return to their path. Use `node scripts/check.mjs "" passing` to test 5 m/s passes on both sides at 30 and 60 simulation steps per second, with and without a bell on open and narrow pavements. The original character meshes remain a fallback for browsers without gzip stream decoding.

Rebuild the eight compressed character files from the repository root with `blender -b -t 3 --python-exit-code 1 -P scripts/blender/portraits.py`. Append `-- /path/to/cast.blend` for the editable mesh and projection study. To regenerate the 48 additional fits in `src/faces.js` and an editable 56-person study, run `blender -b -t 3 --python-exit-code 1 -P scripts/blender/neighbours.py -- /tmp/neighbours.blend`. Blender also fits caps on the head bone for selected outfits. Clothing colours, rig playback and lighting run in the browser. The phone uses precompressed 768-pixel copies of the three sheets. Rebuild them with `for f in men women portraits; do convert assets/people/$f.webp -resize 768x -quality 86 assets/people/$f-mobile.webp; done`.

The two closest detail levels include an inner mouth, folded scarf linings and a fitted hair shell. Only the highest level draws individual curls. The face material keeps eyes and lips aligned while the head turns. After changing the portraits or their fits, run `python3 scripts/measure-skin.py` with NumPy and Pillow to match cheek, ear and neck colour in linear light. To inspect the meshes in the browser, create a directory called `screenshots` and run `node scripts/check-faces.mjs screenshots`. Set `MOBILE=1` to use the touch textures.

To rebuild both the base bodies and the eight retargeted animations in `assets/people/strides.bin`, run `blender -b -t 3 --python-exit-code 1 -P scripts/blender/strides.py -- /tmp/strides.blend`. The Blender file contains the eight editable alternate rigs. Run `mkdir -p screenshots` followed by `GAITS=1 node scripts/check.mjs screenshots rigs` to compare each pair over a 32-frame walk cycle.

Use `node scripts/check.mjs screenshots cast` to see the characters through the game's renderer. For a moving touch-viewport smoke test, run `MOVING_STREET=1 node scripts/check.mjs '' district`. It samples completed renders on the way from the shops to Marché Central. Software rendering timings describe the test computer. For sustained performance on a phone, use the riding report from the menu. On Low, carved façade details use distance from eye level and wall orientation to choose their mesh. Adjacent detail ranges update in the same frame. On Low and Medium a fan of rays across the building heights rejects small details hidden behind a block. The fan updates over four frames during ordinary travel and immediately after a long jump. Add `PROFILE=1` to compare the submitted geometry with and without that test at the same camera position.

For a 25 fps animation study, create a directory called `speech` and run `node scripts/check.mjs speech dialogue`. Pair the frames with the first 6.0125 seconds of `assets/audio/neighbours.mp3`.

## Credits

- Map data © OpenStreetMap contributors ([ODbL](https://www.openstreetmap.org/copyright)) and Overture Maps Foundation.
- [three.js](https://threejs.org) (MIT). Lalezar and Alexandria typefaces (SIL OFL).
- People: MakeHuman bodies, clothes and hair (CC0), taken from ara3d-data; items by Margaret Toigo, Elvaerwyn, culturalibre, RehmanPolanski, aethelraed, mindfront and wdg. meshoptimizer (MIT) and esbuild (MIT) are used only to prepare them.
- Leaves: photographed leaves of Poly Haven’s island_tree_01 (CC0). Plaster, peeling paint, asphalt, pavers, tiles, sand, grass and bark are made from [Poly Haven](https://polyhaven.com) scans (CC0): white_plaster_02, white_rough_plaster, white_stucco_02, asphalt_04, large_floor_tiles_02, square_concrete_pavers, concrete_pavers_02, coast_sand_01, leafy_grass, bark_willow_02.
- Things on the pavements are [Poly Haven](https://polyhaven.com) models (CC0): Barrel_01, bananas, barrel_03, cardboard_box_01, cement_bag, ceramic_pot, compost_bags, concrete_road_barrier, covered_car, dirty_football, exterior_aircon_unit, fire_hydrant, folding_wooden_stool, food_apple_01, food_lime_01, food_pomegranate_01, gallinera_table, hand_truck, jug_01, lemon, metal_jerrycan, metal_stool_02, metal_trash_can, modular_street_seating, old_tyre, painted_wooden_bench, painted_wooden_stool, planter_box_01, planter_box_02, planter_pot_clay, plastic_bottle_gallon, plastic_broom, plastic_container, plastic_crate_01, plastic_crate_02, plastic_crate_03, plastic_jerrycan, plastic_monobloc_chair_01, portable_generator, potted_plant_02, potted_plant_04, power_box_01, round_wooden_table_02, security_camera_01, small_lpg_tank, standing_chalkboard_01, street_rat, tea_set_01, trashbag, utility_box_01, utility_box_02, water_manhole_cover, wicker_basket_01, wicker_basket_02, wooden_crate_01, wooden_crate_02, wooden_ladder_02, wooden_stool_02, yellow_onion.
- The other textures, vehicles, buildings, music, sound effects and the walk were made for this project; the brands on the billboards are invented.
- Photographs on Wikimedia Commons and Openverse were looked at to get the trams, buses, taxis and buildings right. None of them is part of the game.

Most landmarks follow their mapped footprints; the heights of most ordinary buildings, and what their fronts look like, are estimates. The tram stops stand near their real places, moved to where the map leaves room.

The idea comes from [Mastafa Foufa’s Casablanca ride](https://mastafafoufa.com/ride/casablanca/). This is an independent version: its code, models and design were written from scratch.
