# House Rules

A game night for you and your friends, in the browser. One person hosts, everyone else joins with a link. Cards, pool, darts, D&D, Wordle, sports and party games, all played in a 3D world by your own rules, with shared music, voice and video calls, spectators and chaos twists.

This is the 3D rebuild. It replaces the original version in this repository.

## Before and after

The original had the same rules, but you played it through panels: sliders for aim and power, dropdowns for pockets, a small view of the table above a form. In the rebuild the world is the interface. You pull the cue back yourself, hold your own cards, and stand in front of the board.

| | Original | Now |
| --- | --- | --- |
| **Pool** | ![The original pool game: a small table above sliders for aim and power](docs/images/compare/before-pool.jpg) | ![Pool now: your character leans over a full-screen table with the cue in hand](docs/images/compare/after-pool.jpg) |
| **Darts** | ![The original darts game: a board on a green table with a floating button](docs/images/compare/before-darts.jpg) | ![Darts now: standing at the line in a speakeasy, facing the board](docs/images/compare/after-darts.jpg) |
| **Bullshit** | ![The original card game: cards in a panel under the table](docs/images/compare/before-bluff.jpg) | ![Cards now: your hand fanned out in front of you, friends across the table](docs/images/compare/after-bluff.jpg) |
| **Wordle** | ![The original Wordle: a small grid and keyboard in a panel](docs/images/compare/before-wordle.jpg) | ![Wordle now: a big wooden board in the forest with floating keys](docs/images/compare/after-wordle.jpg) |

| What changed | Original | Now |
| --- | --- | --- |
| Playing a move | Sliders, dropdowns and buttons in a side panel | You grab, pull, throw and drop things in the world |
| Screen | A small 3D view boxed in by panels | The whole window is the table; glass buttons float at the edges |
| People | Simple seated figures | Characters with faces, moods and hand-made animations for every move |
| Places | Seven backdrops | The same seven, each with its own residents, light, weather and sound |
| Games | 19 | 37, with new sports and party games |
| Pictures and sounds | Made in code | Still made in code: no downloaded models, textures or sounds |

The last state of the original is kept in this repository's history at commit [`801d525`](https://github.com/saifalushi1/House-Rules/tree/801d525).

## Run it

You need Node.js 22.12 or newer.

| What | How |
| --- | --- |
| Play with friends anywhere | Double-click **Start House Rules.cmd** (needs `cloudflared`, as before) |
| The same, with the music service | Double-click **Start House Rules + Music.cmd** |
| Local play only | `powershell -ExecutionPolicy Bypass -File .\Start-House-Rules.ps1 -Mode Local` |
| From a terminal | `npm install`, `npm run build`, `npm start`, then open http://localhost:3000 |
| A ZIP to share | `powershell -ExecutionPolicy Bypass -File .\Build-House-Rules.ps1` |

If the port is busy, the start files show which program is using it and ask before stopping it. Answer `n` and nothing is touched. The music start file first checks whether the music service is already running and, if so, uses it as it is.

The music service finds songs, but YouTube sometimes stops it from fetching them. The game then plays the song in YouTube's own small player on every player's screen, in step with the table. Players can drag that player out of the way. Set `MUSIC_YOUTUBE_FALLBACK=off` in `.env` to switch this off.

`.env` works as in the original (see `.env.example`).

## How you play now

You touch the thing itself. There are no sliders and almost no panels.

| Game | What your hands do |
| --- | --- |
| Pool | Point to aim, press, pull the cue back, let go. Drag the white ball after a foul. Click a pocket to call it. Arrow keys nudge the aim. |
| Darts, Shai Pong | Hold to raise your arm, wait for the ring to turn green, let go. *Classic timing* in Settings brings back the two-tap sweep. |
| Bullshit and other card games | Cards are in your hand. Click to pick, or drag them onto the table. |
| D&D tabletop | Click a piece and choose from the ring of actions around it. |
| Wordle | Stand in front of the big wooden board and type on the floating keys, or on your own keyboard. |

Click any player for the ring of things you can do to them: peek, slap, challenge, throw a tomato. Click yourself for emotes.

| Key | Does |
| --- | --- |
| V | Change the view: over the shoulder, whole table, first person |
| T | Chat |
| E | Emotes |
| M | Sound on or off |
| G, L, R | Games, location and rules, in the lobby |

Drag the background to look around and scroll to zoom.

## Where things are

| Folder | Holds |
| --- | --- |
| `server/`, `shared/` | The rules engine and protocol, from the original |
| `src/core/` | Rendering, camera, characters and their moves, cards, effects |
| `src/world/` | The seven places, each with its own residents, light and sound |
| `src/games/` | One file per game |
| `src/ui/` | The frosted glass: status, buttons, rings, rules, music, chat, calls |
| `src/audio/` | Every sound, synthesised |
| `tests/` | The original rule tests plus tests for the new controls and worlds |

`npm run dev` serves the source with live reload. `npm test` runs the tests. `node scripts/bots.mjs CODE 3` seats three simple bots at a table, which is handy for trying things alone.

## What changed on the server

Four small changes. No rule or score changed.

1. **Hold-to-throw.** Darts and Shai Pong accept raise, lower and release. The server works out how much the hand was swaying, so a client cannot claim a perfect throw. The old two-tap messages still work.
2. **Gestures.** Where people look, how they aim and which emote they use is passed to the others at the table. It never touches the game state.
3. **Chat lines carry the speaker's id**, so words appear above the right head.
4. **Faster start.** The Deep Picks word lists are prepared in less than half the time, with the same result.
