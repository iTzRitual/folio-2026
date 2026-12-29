import {
  BoxGeometry, CircleGeometry, Color, Group, LinearFilter, MathUtils, Mesh,
  PerspectiveCamera, PlaneGeometry, Raycaster, Scene, Vector2,
  WebGLRenderTarget, FramebufferTexture, type WebGLRenderer,
} from "three";
import { CONFIG } from "@/config/constants";
import { catalogue, featuredRecord, geometry, inFront } from "./catalogue";
import { inspect, positionOf, reveal } from "./layout";
import { collectionTarget, copy, cover, room, shadow, wax } from "./materials";
import { photo } from "./photo";
import type { Journey } from "./journey";

const { damp, lerp, smoothstep } = MathUtils;

export function stage(gl: WebGLRenderer, state: Journey) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(geometry.field, 1, .1, 25);
  camera.position.z = geometry.camera;
  const buffer = gl.getDrawingBufferSize(new Vector2());
  let snap = new FramebufferTexture(buffer.x, buffer.y);
  snap.magFilter = snap.minFilter = LinearFilter;
  const blur = new WebGLRenderTarget(60, 42, { depthBuffer: false });
  const image = collectionTarget();
  const quad = new PlaneGeometry(2, 2);
  const reduce = new Mesh(quad, copy(snap, true));
  const present = new Mesh(quad, copy(image.texture));
  const backdrop = new Mesh(quad, room(snap, blur.texture, state.pointer));
  backdrop.renderOrder = -10;
  backdrop.frustumCulled = reduce.frustumCulled = present.frustumCulled = false;
  scene.add(backdrop);
  const stock = new BoxGeometry(1, 1, geometry.thickness);
  const spindle = new CircleGeometry(geometry.inner * .5, 144);
  const shadowPlane = new PlaneGeometry(1.47, 1.47);
  const label = photo(CONFIG.workstation.VINYL.LABEL, catalogue[featuredRecord].artist);
  const sleeves = catalogue.map((album, i) => {
    const art = photo(album.file, album.title);
    const color = new Color(album.color).convertLinearToSRGB();
    const card = new Mesh(stock, cover(art.texture, color, state.pointer));
    const disc = new Mesh(spindle, wax(i === 0 ? label.texture : art.texture, color, state.pointer));
    const cast = new Mesh(shadowPlane, shadow());
    cast.position.set(.03, -.051, -.021);
    card.userData.album = disc.userData.album = i;
    const group = new Group();
    group.add(cast, disc, card);
    scene.add(group);
    return { art, color, card, disc, cast, group };
  });
  const ray = new Raycaster();
  const targets = sleeves.flatMap(s => [s.card, s.disc]);
  const input = new Vector2();
  const light = backdrop.material.uniforms;
  const palette = new Color(sleeves[0].color);
  let frame = 0;
  let recaptured = false;
  let closed = false;
  let ready = false;
  let lastZoom = -1;
  let lastPosition = -1;
  let lastChoice = -1;
  let quiet = 0;
  let lastAimX = 0;
  let lastAimY = 0;
  const last = new Vector2();
  const hovered = () => {
    if (!frame || state.returning) return -2;
    ray.setFromCamera(input.copy(state.cursor), camera);
    const hit = ray.intersectObjects(targets, false).find(o => o.object.visible && o.object.parent?.visible);
    return hit ? Number(hit.object.userData.album) : ready ? -1 : -2;
  };
  function draw(delta: number) {
    if (closed) return;
    state.prepared = sleeves[0].art.ready() || frame > 12;
    state.update(delta);
    if (state.closing) return;
    const saved = gl.getRenderTarget();
    const clear = gl.autoClear;
    const size = gl.getDrawingBufferSize(buffer);
    const aspect = size.x / size.y;
    const opening = state.opened;
    const resizing = last.x !== size.x || last.y !== size.y;
    const full = opening === 1 && !state.returning;
    const still = full && !resizing && !state.dragging && state.position === state.target &&
      state.selected === lastChoice && state.position === lastPosition && state.zoom === lastZoom &&
      Math.hypot(state.pointer.x - lastAimX, state.pointer.y - lastAimY) < .00015;
    last.copy(size);
    lastZoom = state.zoom;
    lastPosition = state.position;
    lastChoice = state.selected;
    lastAimX = state.pointer.x;
    lastAimY = state.pointer.y;
    if (full) inFront.add(gl);
    else inFront.delete(gl);
    if (still && ready) quiet += delta;
    else quiet = 0;
    try {
      gl.autoClear = true;
      if (frame === 0 || (state.returning && !recaptured)) {
        recaptured = state.returning;
        if (snap.image.width !== size.x || snap.image.height !== size.y) {
          snap.dispose();
          snap = new FramebufferTexture(size.x, size.y);
          snap.magFilter = snap.minFilter = LinearFilter;
          reduce.material.uniforms.src.value = snap;
          light.src.value = snap;
        }
        gl.setRenderTarget(null);
        gl.copyFramebufferToTexture(snap);
        gl.setRenderTarget(blur);
        gl.render(reduce, camera);
      }
      frame++;
      if (quiet > 1.3) {
        gl.setRenderTarget(null);
        gl.render(present, camera);
        return;
      }
      if (resizing) {
        const sizeFactor = Math.min(1, Math.sqrt(2560000 / Math.max(1, size.x * size.y)));
        image.setSize(Math.max(1,Math.round(size.x*sizeFactor)), Math.max(1,Math.round(size.y*sizeFactor)));
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      palette.lerp(sleeves[state.selected].color, state.reduced ? 1 : 1 - Math.exp(-6.25 * delta));
      light.amount.value = smoothstep(opening, 0, .64);
      light.light.value = state.zoom;
      light.tint.value.copy(palette);
      light.aspect.value = aspect;
      ready = true;
      for (let i=0; i<sleeves.length; i++) {
        const { group, card, disc, cast, art } = sleeves[i];
        if (!art.ready()) {
          ready = false;
          group.visible = false;
          continue;
        }
        const focus = state.focus[i];
        const pose = positionOf(i, state.edition, state.position, aspect, focus);
        const zoom = smoothstep(state.zoom, 0, 1);
        if (zoom) inspect(pose, i, state.position, aspect, zoom);
        const entry = opening < 1 ? reveal(pose, state.source, i, opening, aspect) : 1;
        group.visible = (i === 0 || entry > .006) && (opening > .004 || state.reduced);
        group.position.set(pose.x, pose.y, pose.z);
        const glance = geometry.lightReach * focus * (state.edition === "b" ? zoom : 1) * opening;
        group.rotation.set(
          pose.rx - state.pointer.y * glance,
          pose.ry + state.pointer.x * glance,
          pose.rz - (state.edition === "b" ? 0 : .017 * state.velocity * focus),
        );
        group.scale.setScalar(pose.scale * (1 - state.intent * .025));
        const uniforms = card.material.uniforms;
        uniforms.focus.value = lerp(.5,focus,opening);
        uniforms.loaded.value = state.reduced || !i ? 1 : damp(uniforms.loaded.value,1,18,delta);
        disc.visible = Math.abs(pose.record) > .014 && (i > 0 || label.ready());
        disc.position.set(pose.record, 0, -.011);
        disc.rotation.z = pose.record * -.49;
        cast.material.uniforms.strength.value = (.63 + .16 * focus) * opening;
        cast.position.x = state.edition === "b" ? .017 : .037;
      }
      gl.setRenderTarget(image);
      gl.render(scene, camera);
      gl.setRenderTarget(null);
      gl.render(present, camera);
    } finally {
      gl.setRenderTarget(saved);
      gl.autoClear = clear;
    }
  }

  return {
    draw,
    hovered,
    dispose() {
      if (closed) return;
      closed = true;
      inFront.delete(gl);
      scene.clear();
      for (const { art, card, disc, cast } of sleeves) {
        card.material.dispose();
        disc.material.dispose();
        cast.material.dispose();
        art.dispose();
      }
      label.dispose();
      for (const resource of [stock, spindle, shadowPlane, quad, snap, blur, image, backdrop.material, reduce.material, present.material]) {
        resource.dispose();
      }
    },
  };
}
