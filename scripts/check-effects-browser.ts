import { Color, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, Texture, Vector2, Vector3, WebGLRenderer, type WebGLRenderTarget } from "three";
import { PortfolioEffectPipeline, selectAntialiasingSamples } from "@/components/Effects/PortfolioEffectPipeline";
import { createPassage, type Transition } from "@/components/FolioStudies/Passage/passage";
import { prism } from "@/components/FolioStudies/Passage/prism";
import { sync } from "@/components/FolioStudies/Passage/sync";
import { fracture, burst, phosphor, impulse, signal as edit, studioEntrance } from "@/components/FolioStudies/Passage/Pieces";
import { PASSAGE } from "@/config/studyPassage";
import { WorkstationRedraw } from "@/components/Workstation/WorkstationRedraw";
import { LoopView } from "@/components/Workstation/LoopView";
import { driftPhase, setDriftFront } from "@/components/RecordContact/drift";
import { createMonitorState } from "@/lib/monitorState";

async function waitForAntialiasing(pipeline: PortfolioEffectPipeline) {
  if (pipeline.antialiasing.weightsMaterial.areaTexture) return;
  const deadline = performance.now() + 5000;
  while (!pipeline.antialiasing.weightsMaterial.areaTexture) {
    if (performance.now() > deadline) throw new Error("SMAA lookup textures did not load");
    await new Promise(resolve => setTimeout(resolve, 16));
  }
}

export async function checkEffects(renderer: WebGLRenderer) {
  const assert = (condition: boolean, message: string) => { if (!condition) throw new Error(message); };
  assert(selectAntialiasingSamples([4, 2], [4, 2]) === 2, "Choose two supported samples within the AA budget");
  assert(selectAntialiasingSamples([4], [4]) === 0, "Do not exceed the AA budget on four-sample-only hardware");
  assert(selectAntialiasingSamples([1], [1]) === 0, "One sample must use the SMAA fallback");
  assert(selectAntialiasingSamples([], []) === 0, "Unsupported multisampling must use SMAA");
  assert(selectAntialiasingSamples([4, 2], [4]) === 0, "Color and depth must support the same count");
  assert(selectAntialiasingSamples([8, 4, 2], [8, 4, 2], 4) === 4, "The workstation must use four samples without exceeding its budget");
  assert(selectAntialiasingSamples([4], [4], 4) === 4, "Four-sample-only hardware must support geometry antialiasing");
  const scene = new Scene();
  scene.background = new Color("#28455c");
  const camera = new PerspectiveCamera();
  const size = renderer.getSize(new Vector2());
  const pixelRatio = renderer.getPixelRatio();
  const baselineTextures = renderer.info.memory.textures;
  const autoClear = renderer.autoClear;
  const listenerCount = (effect: unknown) => (effect as { _listeners?: { change?: unknown[] } })._listeners?.change?.length ?? 0;
  const context = renderer.getContext();
  const capture = (x = 16, y = 16) => {
    const pixels = new Uint8Array(4);
    context.readPixels(x, y, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixels);
    return pixels;
  };
  try {
    renderer.setSize(32, 32);
    const earlyUnmount = new PortfolioEffectPipeline(renderer, scene, camera);
    earlyUnmount.dispose();
    await waitForAntialiasing(earlyUnmount);
    assert(renderer.info.memory.textures === baselineTextures, "Lookup loading after an early unmount must not allocate GPU textures");
    for (let mount = 0; mount < 4; mount++) {
      const pipeline = new PortfolioEffectPipeline(renderer, scene, camera);
      const passes = [...pipeline.composer.passes];
      const listeners = listenerCount(pipeline.aberration);
      assert(listeners === 1, "Aberration must have exactly one owning pass listener");
      const headerTexture = pipeline.header.uniforms.get("u_header")?.value;
      assert(headerTexture instanceof Texture, "Header target must expose its texture");
      const headerTarget = (pipeline.header as unknown as { target: WebGLRenderTarget }).target;
      let headerDisposals = 0;
      headerTarget.addEventListener("dispose", () => { headerDisposals++; });
      try {
        await waitForAntialiasing(pipeline);
        const render = renderer.render;
        const target = renderer.getRenderTarget();
        const mask = camera.layers.mask;
        const alpha = renderer.getClearAlpha();
        const background = scene.background;
        let failed = false;
        renderer.render = () => { throw new Error("Injected header render failure"); };
        try {
          pipeline.header.update(renderer);
        } catch {
          failed = true;
        } finally {
          renderer.render = render;
        }
        assert(failed && renderer.getRenderTarget() === target && camera.layers.mask === mask && renderer.getClearAlpha() === alpha && scene.background === background, "Header render failure must restore shared renderer/scene state");
        pipeline.header.setActive(false);
        pipeline.composer.render(1 / 60);
        const reference = capture();
        assert(reference.slice(0, 3).some(value => value > 0), "Pipeline output must not be blank");
        const targets = new Map<number, WebGLRenderTarget>();
        for (let change = 0; change < 16; change++) {
          const mode = (["msaa", "smaa", "workstation"] as const)[change % 3];
          pipeline.setAntialiasingMode(mode);
          const samples = pipeline.composer.multisampling;
          const input = pipeline.composer.inputBuffer;
          assert(input.depthBuffer && !input.resolveDepthBuffer, "Geometry must depth-test without resolving unused depth alongside the color image");
          assert(!targets.has(samples) || targets.get(samples) === input, "Returning to a prepared sample count must reuse its geometry buffer");
          targets.set(samples, input);
          const buffers = [input, pipeline.composer.outputBuffer];
          let disposals = 0;
          const disposed = () => { disposals++; };
          buffers.forEach(buffer => buffer.addEventListener("dispose", disposed));
          pipeline.setAntialiasingMode(mode);
          buffers.forEach(buffer => buffer.removeEventListener("dispose", disposed));
          assert(disposals === 0, "An unchanged antialiasing mode must not reallocate GPU buffers");
          pipeline.setAberrationEnabled(change % 2 === 0);
          pipeline.aberration.setTaps(change % 3 === 0 ? 3 : 8);
          pipeline.resize(change % 2 === 0 ? 48 : 32, 32);
          pipeline.composer.render(1 / 60);
          assert(pipeline.composer.outputBuffer.samples === 0, "Fullscreen effects must not allocate a second multisampled buffer");
          const activePasses = pipeline.composer.passes.filter(pass => pass.enabled);
          assert(activePasses.filter(pass => pass.renderToScreen).length === 1 && activePasses.at(-1)?.renderToScreen === true, "Only the last active pass may render to screen in either antialiasing mode");
          assert(pipeline.composer.passes.every((pass, index) => pass === passes[index]) && pipeline.composer.passes.length === passes.length, "Quality and resize must retain the same passes");
          assert(listenerCount(pipeline.aberration) === listeners, "Shader changes must not retain replaced pass listeners");
          assert(capture().every((value, index) => Math.abs(value - reference[index]) <= 1), "Neutral enabled/disabled effects must preserve the image");
        }
      } finally {
        const beforeDisposal = headerDisposals;
        pipeline.dispose();
        assert(headerDisposals === beforeDisposal + 1, "Header target must be disposed exactly once on teardown");
        pipeline.dispose();
        assert(headerDisposals === beforeDisposal + 1, "Repeated teardown must not dispose targets again");
      }
      assert(listenerCount(pipeline.aberration) === 0, "Disposal must detach all pass listeners");
      assert(renderer.info.memory.textures === baselineTextures, "Remounts must return GPU textures to baseline");
      assert(renderer.autoClear === autoClear, "Disposal must restore renderer autoClear");
    }
    const edits = [
      edit("tear", "fracture"), edit("eject", "burst"), edit("eject", "fracture", true), studioEntrance, edit("recoil", "fracture"),
    ];
    const transitions: Transition[] = [prism, sync, fracture, burst, phosphor, impulse, ...edits];
    for (const transition of transitions) {
      const passage = createPassage("studio", false, transition);
      const pipeline = new PortfolioEffectPipeline(renderer, scene, camera, undefined, passage.passes());
      const background: Scene["background"] = scene.background;
      try {
        await waitForAntialiasing(pipeline);
        const lens = new Vector3(.4, .52, .22);
        const pixels = new Vector2(32, 32);
        const draw = () => {
          passage.update(lens, pixels, true, 1 / 60, false);
          pipeline.setPassageEnabled(passage.active());
          const passes = pipeline.composer.passes.filter(pass => pass.enabled);
          assert(passes.filter(pass => pass.renderToScreen).length === 1 && !!passes.at(-1)?.renderToScreen, "Only the last pass should display the transition");
          pipeline.composer.render(1 / 60);
          return capture();
        };
        const signal = !!transition.signalCut;
        if (signal) scene.background = new Color("#1656f7");
        const studio = draw();
        passage.capture(renderer);
        if (signal) passage.optics.uDisplay.value.set(13.5 / 32, 18.5 / 32, .2, .24);
        pipeline.preparePassage();
        scene.background = new Color("#e58d47");
        const hero = draw();
        assert(!passage.active() && hero[0] > studio[0] + 80, "Hover must keep the original output pass");
        passage.motion.begin();
        const step = () => passage.motion.step(1 / 60, false, true, true, () => true);
        step();
        draw();
        assert(passage.active(), "The live image should be refracted while holding");
        const near = (a: Uint8Array, b: Uint8Array) => a.every((v, i) => Math.abs(v - b[i]) <= 2);
        let isolated = false;
        let line = false;
        let scan = false;
        let screen = false;
        const budget = Math.ceil(60 * (PASSAGE.reveal.hold + PASSAGE.openingSeconds[transition.style])) + 2;
        for (let frame = 0; frame < budget && !passage.motion.covered; frame++) {
          step();
          if (signal && !line && passage.motion.amount >= PASSAGE.raster.fold[1]) {
            draw();
            assert(capture(13, 18)[2] > 170 && capture(13, 20)[2] < 80, "The beam must cross the actual screen center");
            assert(capture(2, 2)[2] < 10, "The room should be dark during collapse");
            line = true;
          }
          if (signal && !scan && passage.motion.amount >= PASSAGE.raster.screen[0] + .043) {
            draw();
            const beam = capture(13, 18);
            const rim = capture(13, 20);
            assert(beam[2] > 190 && rim[2] < studio[2] * .45, `The wallpaper must stay behind the rising beam (${beam} / ${rim})`);
            if (transition.edit === "eject") {
              const side = capture(17, 18)[2];
              const below = capture(13, 13)[2];
              assert(side < 55 && below < 8, `Only the screen should light up, including in the moving view (${side}, ${below})`);
            }
            scan = true;
          }
          if (signal && !screen && passage.motion.amount >= PASSAGE.raster.screen[1]) {
            draw();
            const corner = capture(2, 2);
            if (transition.edit === "recoil") {
              assert(corner[2] > 90 && corner[2] > corner[0], "The wallpaper close-up must reach the edge of the frame");
            } else {
              assert(capture(13, 20)[2] > 190 && corner[2] < 10, "Only the CRT should be on before the room returns");
              if (transition.edit === "eject") {
                assert(capture(13, 13)[2] < 8, "The bezel below the screen must stay dark until the glass leaves");
              }
            }
            screen = true;
          }
          if (!passage.opaque() || isolated) continue;
          const composite = draw();
          pipeline.renderPassage();
          assert(near(capture(), composite), "An opaque view must be identical without the hidden portfolio");
          isolated = true;
        }
        assert(isolated === !!passage.Pieces, "Only the fractured views skip covered frames");
        assert(!signal || (line && scan && screen), "All phases of the CRT must be reached");
        assert(passage.motion.covered, "All studio transitions must reach full coverage");
        assert(near(draw(), studio), "The end of the shader must match the captured room");
        for (let frame = 0; frame < 60; frame++) step();
        assert(near(draw(), hero) && !passage.active(), "The transition must release the live scene after entry");
      } finally {
        scene.background = background;
        pipeline.dispose();
        passage.dispose();
      }
      assert(renderer.info.memory.textures === baselineTextures, "The studio snapshot and transition pass must release their textures");
    }
    const geometry = new PlaneGeometry(2, 2);
    const material = new MeshBasicMaterial({ color: "white" });
    const mesh = new Mesh(geometry, material);
    mesh.position.z = -3;
    mesh.rotation.z = 0.37;
    scene.add(mesh);
    scene.background = new Color("black");
    const pipeline = new PortfolioEffectPipeline(renderer, scene, camera);
    const actualSamples = pipeline.composer.multisampling;
    pipeline.setAntialiasingMode("workstation");
    const workstationSamples = pipeline.composer.multisampling;
    try {
      await waitForAntialiasing(pipeline);
      pipeline.header.setActive(false);
      for (const dpr of [0.75, 1, 1.5]) {
        renderer.setPixelRatio(dpr);
        pipeline.resize(64, 64);
        const dimensions = renderer.getDrawingBufferSize(new Vector2());
        const pixels = new Uint8Array(dimensions.x * dimensions.y * 4);
        const readEdges = () => {
          context.readPixels(0, 0, dimensions.x, dimensions.y, context.RGBA, context.UNSIGNED_BYTE, pixels);
          let edges = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i] > 8 && pixels[i] < 247) edges++;
          }
          return edges;
        };
        renderer.setRenderTarget(null);
        renderer.clear();
        renderer.render(scene, camera);
        const baselineEdges = readEdges();
        for (const mode of ["msaa", "smaa", "workstation"] as const) {
          pipeline.setAntialiasingMode(mode);
          assert(pipeline.composer.multisampling === (mode === "workstation" ? workstationSamples : mode === "msaa" ? actualSamples : 0), "AA mode changes must select the negotiated sample count");
          for (const aberration of [false, true]) {
            pipeline.setAberrationEnabled(aberration);
            pipeline.composer.render(1 / 60);
            assert(readEdges() > baselineEdges + 20, `${mode} must add subpixel coverage to diagonal geometry at DPR ${dpr}, aberration ${aberration}`);
            const center = (Math.floor(dimensions.y / 2) * dimensions.x + Math.floor(dimensions.x / 2)) * 4;
            assert(pixels[center] === 255 && pixels[0] === 0, "Antialiasing must preserve solid interior and background colors");
            assert(context.getError() === context.NO_ERROR, "Antialiasing must not produce WebGL errors");
          }
        }
      }
      const view = new LoopView();
      const page = view.page.current = new Group();
      const surface = view.surface.current = new Group();
      page.add(mesh);
      scene.add(page, surface);
      view.camera.copy(camera);
      pipeline.setAberrationEnabled(false);
      pipeline.setAntialiasingMode("msaa");
      renderer.setPixelRatio(1);
      pipeline.resize(128, 128);
      const readLoop = () => {
        pipeline.composer.render(1 / 60);
        const pixels = new Uint8Array(128 * 128 * 4);
        context.readPixels(0, 0, 128, 128, context.RGBA, context.UNSIGNED_BYTE, pixels);
        return pixels;
      };
      const hero = readLoop();
      pipeline.setLoopEnabled(true);
      pipeline.loop.prepare(true);
      assert(readLoop().every((value, i) => Math.abs(value - hero[i]) <= 1), "Capturing the desk before the first loop must preserve exposure");
      const sample = (progress: number) => {
        setDriftFront(view.driftFront, "drift", driftPhase(progress), 1, 0, 0);
        pipeline.loop.configure(view, "drift", progress, false, false);
        return readLoop();
      };
      const room = sample(0);
      assert(room.every((value, i) => i % 4 === 3 || value === 0), "No signal artifacts at the start of the loop");
      const middle = sample(.5);
      assert(middle.some((value, i) => i % 4 === 0 && Math.abs(value - middle[i + 2]) > 10), "Moving bands separate color channels");
      assert(sample(1).every((value, i) => Math.abs(value - hero[i]) <= 1), "The loop resolves to an undistorted hero");
      assert(sample(.5).every((value, i) => value === middle[i]), "Reverse scroll restores the same signal at the same progress");
      pipeline.loop.prepare(true);
      assert(readLoop().every((value, i) => Math.abs(value - hero[i]) <= 1), "A new studio snapshot must ignore the last drift front");
      pipeline.setLoopEnabled(false);
      pipeline.loop.prepare();
      scene.add(mesh);
      scene.remove(page, surface);
      if (workstationSamples > 1) {
        pipeline.setAntialiasingMode("workstation");
        pipeline.setAberrationEnabled(false);
        renderer.setPixelRatio(1);
        pipeline.resize(64, 64);
        scene.background = new Color("#45484d");
        material.color.set("#55585d");
        const pixels = new Uint8Array(64 * 64 * 4);
        const levels = () => {
          context.readPixels(0, 0, 64, 64, context.RGBA, context.UNSIGNED_BYTE, pixels);
          const background = pixels[0];
          const interior = pixels[(32 * 64 + 32) * 4];
          const edgeLevels = new Set<number>();
          for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i] > background && pixels[i] < interior) edgeLevels.add(pixels[i]);
          }
          return edgeLevels.size;
        };
        renderer.setRenderTarget(null);
        renderer.clear();
        renderer.render(scene, camera);
        const baseline = levels();
        pipeline.composer.render(1 / 60);
        assert(levels() >= baseline + Math.min(workstationSamples - 1, 3), "Workstation AA must smooth low-contrast gray contours that color-edge filters miss");

        const desk = new Group();
        const opening = new Group();
        opening.name = "Window";
        const landscape = new Group();
        landscape.name = "WindowLandscape";
        opening.add(landscape);
        opening.position.set(-.8, 0, -3);
        const disc = new Mesh(geometry, material);
        disc.name = "VinylRecord";
        disc.scale.setScalar(.1);
        opening.add(disc);
        mesh.position.x = .7;
        mesh.scale.setScalar(.32);
        desk.add(opening, mesh);
        scene.add(desk);
        const redraw = new WorkstationRedraw();
        const monitor = createMonitorState();
        const texture = new Texture();
        const draw = () => {
          let partial = false;
          camera.updateMatrixWorld();
          redraw.prepare(desk, texture, texture, monitor);
          redraw.render({ inputBuffer: pipeline.composer.inputBuffer, render(delta) {
            partial = pipeline.composer.inputBuffer.scissorTest;
            pipeline.composer.render(delta);
          } }, camera, .25);
          return partial;
        };
        for (let frame = 0; frame < 10; frame++) {
          if (draw()) break;
        }
        levels();
        const initial = pixels.slice();
        for (const partial of [true, false]) {
          if (partial) disc.rotation.z = .7;
          else camera.position.x = .2;
          assert(draw() === partial, "Use only a settled camera's redraw region");
          levels();
          const rendered = pixels.slice();
          assert(rendered.some((v, i) => v !== initial[i]), "The rotating disc must keep moving in a retained frame");
          pipeline.composer.render(1 / 60);
          levels();
          assert(rendered.every((v, i) => v === pixels[i]), "Stationary and first moving frames must match a fresh MSAA render");
        }
        texture.dispose();
      }
    } finally {
      pipeline.dispose();
      geometry.dispose();
      material.dispose();
    }
    assert(renderer.info.memory.textures === baselineTextures, "Antialiasing targets and lookup textures must be released after DPR changes");
    return `PASS: 64 AA/effect toggles and resizes retain pass ownership and neutral pixels; only geometry uses MSAA; unchanged AA preserves buffers; early/normal unmounts release GPU textures; portfolio MSAA ${actualSamples}×, workstation MSAA ${workstationSamples}× and SMAA smooth geometry at DPR 0.75/1/1.5; supported workstation MSAA preserves low-contrast edge coverage.`;
  } finally {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(size.x, size.y);
    renderer.autoClear = autoClear;
  }
}
