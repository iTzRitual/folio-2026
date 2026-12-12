# Browser GPU regression checks

Run `npm run test:browser` from the project root. The runner starts an isolated Next.js development server and a headless Chromium browser, runs `/lab/regression`, reports failures with a nonzero exit code, and cleans up both processes and its temporary browser profile. It requires Node.js 22 and Chrome or Edge. Set `BROWSER_BINARY` when the browser is installed outside the usual paths.

To reuse a running development server, run `npm run test:browser -- http://localhost:3000`. For interactive inspection, open `/lab/regression` on that server. The route returns 404 in production. `/lab/regression?fixture=portfolio` mounts the production scene with its loader already complete for DOM mirror and keyboard checks; `input=coarse` and `bio=facts` select those fixture variants.

The suite runs the production GPU collision and fragment shaders. It checks fast impacts, overlapping starts, size-dependent gaps, rounded corners, moving cards, spring return, zero-scale startup, entrance momentum at 30/60/120 Hz, reduced motion, pixel-exact seamless settling and paused simulation work. The postprocessing suite checks stable pass ownership across toggles/resizes, neutral output, cleanup after remount, and shared state restoration after a render failure. WebGL or floating-point target failures fail the suite explicitly.

The layout contract covers four desktop and eight mobile viewports across all Bio variants. It runs with estimated metrics in `npm test` and loaded fonts in the browser. It checks section clearance, Bio separation and complete scroll extents. Scene DOM mirror measurements are a separate integration check.

Run `npm run test:mobile -- http://localhost:3000` to check the mobile page. The suite emulates touch at eight viewport sizes, opens every project, checks browser history and direct links, checks the workstation reveal and loads a direct link with reduced motion.

Run `npm run test:portfolio -- http://localhost:3000` for mounted scene checks. The suite uses native keyboard input at desktop sizes to verify Enter/Space, Tab/Shift+Tab, focus on entry and return, PageDown reading, and the separate external project link. Reduced motion is emulated and verified against the actual DOM mirror across frames; fine-pointer resize must clamp the reading position without another scroll event. The desktop scenario reopens a study from the CRT through browser history and checks its projection, DOM visibility, suspended desktop controls and closing scroll position. Screenshots are saved under `plans/browser-regressions/` for visual inspection.

Run `npm run test:scrollbar -- http://localhost:3000` for the production scrollbar controller mounted in a small R3F fixture. Native mouse input must continue dragging beyond the mesh and canvas; release, capture loss, resize and signal changes must cancel correctly. The next ordinary click must remain usable. `npm test` also verifies pointer identity, all terminal listeners, teardown and transformed off-mesh projection.

The automated browser uses SwiftShader for reproducible shader correctness. Its timing does not represent a physical GPU or mobile device. Production performance must be measured on hardware separately.
