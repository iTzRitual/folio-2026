# NULL_

Play the deckbuilder at [/null](http://localhost:3000/null) after `npm run dev`. To play in the portfolio, scroll to the workstation, choose **Use TV**, then select **Gaming** in the Dock. The terminal and game stay on the curved screen at the current TV framing. On a phone, use **Log in to CRT** first. Sessions opened from the portrait launcher keep their full touch layout. Both launchers use the same local run and settings on the same origin. Returning to the desktop leaves a brief optional status message.

## First run

Choose **New run → Start run**. SIGNAL is the short route. CLASSIC starts with three residents. SIEVE accepts one card of each name per cycle. Spend one CPU on INJECT. Echo repeats it for 24 BASE. Spend two on AMPLIFY to reach 3 MULT with Amp. Confirm OVERLOAD for 72. At the next node, compare the threat, reward and outgoing links before committing.

DEEP adds a second network. Survive QUARANTINE or NETWORK SPLIT, then choose which copy continues. An ordinary fight needs BASE × MULT at or above the target. A migration needs that much **on each host**. DIRECT costs three CPU and closes the cycle. A link costs one CPU to use, or zero with an active relay. BRIDGE spends RAM. TWIN LINK and BROADCAST can put both copies through in one pulse.

### Controls

| Gesture | Result |
| --- | --- |
| Click or tap | Select, then repeat or use the highlighted command. Moving the pointer previews the selection. |
| Arrows or numbers | Select a card, target or route. Left and right change setup values. |
| Enter | Accept the highlighted action. During playback, finish the current animation. |
| Space | Close a cycle. Confirm if the terminal asks. |
| O | Prepare OVERLOAD or review SEND routes. |
| A / B | Choose a branch or host. Mark both hosts for TWIN LINK. |
| I / L | Inspect cards and processes / read the recent reactions. |
| C / S | Switch components / simulate a patch. S in setup opens the seed field. |
| R / W / N | Refresh the shop once / rewire ports / leave a preparation node. |
| Esc | Back or pause. In the embedded game select Return to desktop to exit. |
| V / Tab | Toggle the text view / step through controls. |
| M / ? | Mute / open the in-game guide. |
| R after a run | Try that seed again. |

Returning to a hidden game tab pauses the active run until you choose **Resume**. Confirming the final report with Enter returns to the desktop in Gaming or to the main menu in the standalone player. Use R or N on the report to keep playing.

Settings include CRT strength, contrast, sound, playback speed, reduced motion and desktop feedback. Reset save requires confirmation and only affects the current game slot. The browser may block persistent storage. The terminal then warns that progress is in memory only. If the run changes in a different tab, reload to pick up that checkpoint.

## Lab

Open [/lab/null](http://localhost:3000/lab/null) in development. Expand **LAB** to direct input to the tools. Animations keep playing until you choose **Inspect → Pause**. Close the panel with Escape to resume playing. The route returns 404 in production. Its local save is independent of the public one.

| Panel | Purpose |
| --- | --- |
| Run | Choose a seed, route and strain. Load a preset, start a fight, change build, restart a scenario or reset the lab slot. |
| Edit | Set credits, CPU, cycle, BASE, MULT and threshold. Add functions to the deck or hand and install processes by port. |
| Tests | Play a victory, defeat, two-host transfer, KERNEL overload or 36-activation sequence. |
| A/V | Adjust display and timing. Audition sound effects. |
| Inspect | Review commands, events, pending reactions or state. Replay events for an edited scenario. Replay seed + commands requires an unedited full run. |

**SCANNER FIXED** starts at the first deal. **MIGRATION** lets you play the last WATCHDOG turn. **EXTREME OVERFLOW** requires you to play LOOP. The Tests tab can run the same moves for you. The real campaign also supports six passes in DEEP.

## Module boundaries

- `engine`, `content`, `network`, `market` and `compiler` contain the simulation. The import checks prohibit renderer, storage, framework, clock, browser and ambient randomness dependencies in these folders.
- `newRun` initializes independent random streams from the seed. A command names card instances and targets, independent of screen coordinates. `dispatch` applies it to a transaction, drains the bounded reaction queue and returns a new state plus ordered events. A rejected action has no side effects. `preview` runs the same rules without animation snapshots.
- `replay(seed, mode, history, runOptions(state))` reproduces the run. The rule version belongs to the run. Keep the legacy paths until saved games are migrated. The public store validates both the structure and the outcome of command history. JSON uses decimal strings for BigInt operands and results.
- `session.ts` owns the interactive surface, transport, Web Audio resources, fonts and display. The source is a real 2D canvas. A separate WebGL 2 pass curves the signal and maps input back to the same hit regions. A CSS layer keeps the game playable without WebGL. Portrait uses a dedicated layout. The text view exposes the same controller actions as native buttons.
- `effects/timeline.ts` derives playback from ordered events. Time controls what the player sees and hears. The full command result is committed before the first frame. Skipping and reloading therefore retain the same game state.
- The standalone player, lab and workstation load this module dynamically. The workstation owns the terminal takeover and room suspension. Its optional projection supplies the CRT mesh and inverse pointer map. The game samples that mesh even at zero CRT intensity. Resizing refreshes the projection while the simulation keeps running. All three share the `createNullGame(canvas, options)` lifecycle. Call `start()` once, `pause()` and `resume()` on host suspension changes, then `destroy()` on unmount.
- For a separate host, keep the module, CSS module support and `public/null` font and sample paths. The lab editor and portfolio adapters can stay in this project. The playable game requires neither the lab nor the source materials.

## Verification

Run the deterministic tests and the seed study from the project root.

```sh
npm run test:null
npm run simulate:null
npm run simulate:null -- --verify
```

With a development server on port 3000, the game checks also cover the lab. Browser tests use an isolated Chrome profile. The production variant expects a successful build and starts a temporary server.

```sh
npm run test:null:browser -- --url http://localhost:3000
npm run test:null:dock -- --url http://localhost:3000
npm run build
npm run test:null:browser -- --production
npm run test:null:dock -- --production
npm run profile:null -- --production
```

Use `npm run profile:null -- --url http://localhost:3000` for lab-only stress scenes. The local reports and screenshots live under `plans/null-evidence`. Neither the game nor the build imports them.
