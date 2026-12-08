# Engine Room

A game maker for the **NEC PC Engine / TurboGrafx-16**, modelled on Clickteam's Multimedia Fusion.

Repository: https://github.com/robertorenz/Engine-Room · Website: https://robertorenz.github.io/Engine-Room/
You draw tiles and sprites, define objects with ready-made movements, lay out scenes, and write the game
logic as **events** (IF conditions THEN actions). Then you press **Build & Run** to get a real HuCard ROM
(`.pce`). It runs in any PC Engine emulator, or on real hardware through a flash cart.

## Try it in your browser

Open **https://robertorenz.github.io/Engine-Room/editor/** (or a sample: `editor/?sample=rotor`). No install needed.
Your work autosaves in the browser, you can export and import project files, and **Download .pce** builds the ROM
right in the page for you to open in any emulator. The local version below adds one-click emulator launch and saving to `projects/`.

The site is deployed by `.github/workflows/pages.yml`: `docs/` becomes the landing page and `app/` plus `engine/engine.bin` become `/editor/`.

## Quick start

Double-click **`run\EngineRoom.exe`**. It starts the editor server, opens http://localhost:8642 in your browser
and puts a **PCE** icon in the system tray. From the tray icon you can reopen the editor, open the projects
and ROM folders, view the server log, or **Quit Engine Room**, which stops the server.

Or from a terminal:

```bash
npm start            # starts the editor at http://localhost:8642
```
 The sample game **Coin Quest**, a two-level platformer, loads on first start.
Press **Build & Run** (Ctrl+B) to play it in your emulator, or **Download .pce** to save the ROM.

Requirements: Node.js 18+ and a PC Engine emulator (Mednafen, Geargrafx, RetroArch with Beetle PCE, Ootake, BizHawk…).
The emulator path is set in **Settings**. Mednafen is detected automatically when it is in a common place.
cc65 is needed **only** if you change the engine's assembly source.

Build a ROM without the editor:

```bash
node tools/build-rom.mjs --sample build/sample.pce          # the built-in sample
node tools/build-rom.mjs projects/MyGame.pcem.json out.pce   # any saved project
```

## Sample games

Three complete games are built in (**Open → Sample games**, or open `http://localhost:8642/?sample=<id>`).
Each one is an ordinary project, so you can study its events and change anything.

| id | Game | What it shows |
|---|---|---|
| `coin` | **Coin Quest**: two-level platformer | platform movement, scrolling, shooting, coins, lives, music |
| `fuse` | **Fuse Runner**: maze game with bombs (title, 3 mazes, victory screen) | grid alignment, breakable background tiles, bomb fuses with object values, four-way flames, chain reactions, randomly wandering enemies |
| `rotor` | **Rotor Rescue**: helicopter rescue (title, 3 missions, ending) | Helicopter movement, prisoners that run to the landed helicopter (an invisible "beacon" object with a big collision box), unloading on the helipad, tanks that turn at marker tiles, homing drones |

Controls: D-pad to move, **I** = fire / drop bomb, **II** = drop bomb (Rotor Rescue), **RUN** = start.
In Rotor Rescue the top bar shows score · passengers on board · prisoners rescued · lives.

```bash
node tools/build-rom.mjs --sample=fuse build/fuse.pce    # build any sample from the command line
```

## The editor

| Page | What it does |
|---|---|
| **Storyboard** | Scenes (levels and screens), start scene, ROM usage meters |
| **Scene Editor** | Paint 8×8 tiles with any background palette (pencil, rectangle, flood fill, picker), place, move and delete object instances, screen-size guides, zoom |
| **Event Editor** | Global and per-scene events: IF conditions THEN actions, comments, enable/disable, reordering, live validation |
| **Objects** | Animation frames, sprite palette, movement type, speed/gravity/jump, collision box, options |
| **Sprites** | 16×16 and 32×32 pixel editor (pencil, eraser, fill, line, rectangle, flip, rotate, shift, copy/paste, PNG import matched to the palette) |
| **Tiles** | 8×8 tile editor with collision flags: solid, platform (jump-through), hazard, goal, 4 user flags |
| **Palettes** | 16 background and 16 sprite palettes, picked from the PC Engine's 512 colours |
| **Music** | Tracker: songs made of patterns (5 channels × up to 128 rows) chained in an order list with a loop point; instruments with a drawn 32-step waveform or noise, volume envelope and pitch sweep; computer-keyboard note entry and in-browser playback that matches the engine |
| **Sounds** | PSG sound effects (square, saw, triangle, noise; pitch slide; fade) with an in-browser preview and presets |
| **Settings** | 8 counters (score, lives…), up to 4 HUD counters, emulator path, engine rebuild |

Projects are saved to `projects/*.pcem.json` (Ctrl+S) and auto-saved in the browser. Undo/redo: Ctrl+Z / Ctrl+Y.

### Movements

Static · Eight directions (player) · Platform (player: D-pad + button I jumps, variable jump height) ·
Helicopter (player: 8 directions, sinks and lands when released) · Bouncing ball · Patrol left/right (with optional gravity) ·
Patrol up/down · Chase the player (flies, or runs along the ground with gravity) · Bullet / straight line.

Options per object: collides with solid tiles, stay inside the world, destroy when leaving the world,
player, camera follows, mirror when facing left, priority over the background, always animate.

### Events

**Conditions**: collision between two objects · for each instance · object leaves the world ·
object touches a tile with a flag · on ground · bumped into a wall · compare object value · number of objects ·
button pressed / held / not held · start of scene · every N frames · random chance · compare counter.
Every non-iterating condition can be negated.

**Actions**: destroy · create (relative to an object, mirrored automatically for "same direction" shots) ·
set horizontal/vertical speed · reverse · stop · jump · set direction · set position · move by ·
set/add object value · align object to a grid · break background tiles under an object · add/subtract/set counter ·
play sound · play music · stop music · next scene · restart scene · go to scene.

Each scene can start a song, keep the current music, or go silent (Scene Editor → *Music when the scene starts*).

Instance selection works as in Fusion. In an event that starts with a collision, "for each",
"leaves the world" or "touches a tile" condition, actions on those objects affect only the instances
involved. Actions on any other object affect every instance of it.

## How it works

```
 editor (browser)  ──project JSON──►  ROM builder (app/js/rombuilder.js)  ──►  game.pce
                                              ▲
                     engine/engine.bin  ──────┘   (prebuilt HuC6280 runtime)
```

The **runtime engine** (`engine/engine.s`, HuC6280 assembly for ca65) is fixed and data driven,
like the Fusion runtime. It reads the game from tables that the ROM builder adds to the ROM, so you
need no assembler to make games: the ROM is assembled in JavaScript in milliseconds.

ROM layout (8 KB banks):

| Bank | Mapped at | Contents |
|---|---|---|
| 0 | `$E000` (MPR7) | engine core, interrupt vectors |
| 1 | `$4000` (MPR2) | engine: events, sound, HUD |
| 2–4 | `$6000–$BFFF` | game data: header, palettes, tile flags, object types, events, scenes, sounds |
| 5+ | `$C000` window (MPR6) | tile graphics, sprite graphics, one 64×64 map per scene, songs |

The ROM is padded to a power of two (64 KB – 1 MB). VRAM: BAT 64×64 at `$0000`, tiles at `$1000`,
sprite patterns at `$4000`, SATB at `$7F00`. Display is 256×240 with hardware scrolling. The camera follows
the "camera" object.

### Engine limits (v0.1)

| | |
|---|---|
| Objects on screen | 32 instances, 64 hardware sprites (16 per scanline) |
| Object types | 64 |
| Scenes | 32, each up to 64×64 tiles (512×512 px) |
| Tiles | 256 (8×8, 16 colours) |
| Sprite graphics | 242 cells of 16×16 (a 32×32 image uses 4) |
| Game data | 24 KB (events, instances, object types…) |
| Sounds | 32 effects, one playing at a time (PSG channel 6) |
| Music | 32 songs (each up to 8 KB), 16 instruments, 5 channels (channel 5 can play noise) |
| Counters | 8 × 16 bit, kept between scenes |

### Changing the engine

```bash
set CC65_HOME=C:\path\to\cc65     # or install cc65 to the default location
npm run engine                     # builds engine/engine.bin (and engine-test.bin)
```

`engine-test.bin` replaces the joypad with a scripted input sequence
(`node engine/build.mjs --script my-input.inc` builds one with your own `.byte frames, buttons` list). Use it for automated testing:
`node tools/build-rom.mjs --sample build/test.pce --engine engine/engine-test.bin`.

## Project layout

```
app/                editor (no build step: plain ES modules)
  js/rombuilder.js  project -> .pce   (works in browser and Node)
  js/model.js       project data model / defaults
  js/sample.js      the Coin Quest sample
  js/editors/*.js   one module per editor page
engine/             HuC6280 runtime: engine.s, engine.cfg, build.mjs, engine.bin
tools/build-rom.mjs command-line ROM builder
server.mjs          local server: static files, projects, emulator launch, engine rebuild
run/EngineRoom.exe    Windows launcher (tray icon); source in run/src, rebuild with run/build-launcher.cmd
```

## Roadmap

- Music: vibrato/arpeggio effects, per-row volume, MIDI import
- Larger game data (banked event and instance tables), sprite sizes 16×32 / 32×64
- Text and font objects, title screens with tile text
- Parallax and raster effects, more scrolling modes (horizontal wrap)
- Object "alterable values" with more operators, global flags, subroutines and groups of events
- Built-in browser emulator for instant preview
- CD-ROM² / Super CD-ROM² builds (ADPCM / CD audio)
