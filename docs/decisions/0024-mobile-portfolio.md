# ADR 0024 — Mobile portfolio

The mobile composition described here replaces the earlier mobile layouts in ADRs 0001–0022. The desktop and mobile layouts share one scene graph, renderer, scroll timeline and workstation.

## Hero and reading

`mobileComposition` selects the compact layout at widths up to 900 CSS pixels and on taller tablets. The name frames the project orbit in portrait and sits to its left in landscape. The two words travel independently into the signature above the CV. They use the desktop typeface and the same block reveals, theme sweep, WebGL text and HTML mirrors.

A horizontal drag turns the project orbit. Vertical drags scroll the page. The details layout uses measured lines, two skill columns, the shared curl shaders and a separate space for the returning model. Both the scene and the page height calculation read the same offsets.

## Projects

The project section stays in view for one scroll interval per title change. The closest row selects the texture for the desktop preview shader, including its initial reveal and glitch on each swap. The preview and each project row open the same case study. The camera moves from the current preview to a reading view. A native scroll surface drives the WebGL copy, while the page stays locked until the return flight ends.

## Workstation

In portrait, the final scroll first reveals a handheld phone. Its display reads the live portfolio texture independently of the CRT power and app state. The camera stays square to the CRT as the hand lowers and focus shifts to the glass. Scroll position controls the pose in both directions. Landscape and desktop keep the original CRT pullback. Reduced motion skips the handheld sequence.

The wide shot groups the skateboard, prints, lamp, speaker and peripherals around the monitor. The camera drifts slightly until sign-in. Separate wake and sleep thresholds prevent flicker when scrolling back a short distance. The date, clock and account portrait are painted inside the CRT display. The login is a local visual transition with no credentials or account state.

Tapping the monitor moves the camera to a fixed close-up, fades out the login and lifts the Dock into view. Controls respond after the transition. Reduced motion skips the camera movement. Tapping Desk, tapping above or below the monitor, pressing Escape or leaving the scene restores the login view.

The mobile Dock opens the PlayStation video input and VS Code. Tapping a clip returns to the desktop. Files and code share the full monitor width with separate views. A drag inside the editor scrolls the active view. A vertical gesture outside the editor returns to the portfolio. Desktop keeps Safari and the original camera.

## Verification

In development, open `/lab/mobile#phone` to replay the handoff or `/lab/mobile#desk` to start at the desk. Touch, mouse and keyboard input stop playback inside the preview.

Run `npm test` for the layout calculations and `npm run test:mobile` for the mounted page. The browser test checks both orientations, all eight project previews, direct entry, history and the workstation reveal. Use `-- --native-gpu` to run with the browser's default graphics backend. Check frame pacing, memory use and heat on physical devices separately.
