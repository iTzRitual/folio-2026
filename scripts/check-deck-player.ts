import assert from "node:assert/strict";
import { RecordPlayer } from "../src/lib/recordPlayer";
import { attachLocalPlayback } from "../src/lib/localPlayback";
import { appleAlbum, catalogue } from "../src/components/Collection/catalogue";

const deck = new RecordPlayer(true);
assert.equal(deck.spinning, false);
assert.equal(deck.action, "Select vinyl to play");
assert.equal(deck.loaded, false);
assert.equal(deck.pitch, 0);
assert.equal(deck.yaw, 0);
deck.advance(1, true);
deck.advance(1, false);
assert.equal(deck.rotation, 0);
const activations: string[] = [];
const release = deck.bindLibrary((_button, keyboard) => activations.push(keyboard ? "keyboard" : "pointer"));
deck.activate({} as HTMLButtonElement, false);
deck.activate({} as HTMLButtonElement, true);
release();
deck.activate({} as HTMLButtonElement, false);
assert.deepEqual(activations, ["pointer", "keyboard"]);
assert.equal(deck.loaded, false);
assert.equal(deck.audio, null);
assert.equal(catalogue.length,22);
assert.equal(catalogue.flatMap(album => album.media).length,34);
const paths = new Set<string>();
for (const [index, album] of catalogue.entries()) {
  assert.ok(album.apple.length >= 1);
  for (const [part, path] of album.apple.entries()) {
    assert.equal(appleAlbum(index,part), path);
    assert.match(path, /^pl\/album\/[a-zA-Z0-9%_-]+\/\d+$/);
    paths.add(path);
  }
  assert.equal(appleAlbum(index,album.apple.length),undefined);
}
assert.equal(paths.size,24);
assert.equal(appleAlbum(catalogue.findIndex(album => album.id === "bad")), "pl/album/bad/559334659");
assert.equal(appleAlbum(catalogue.findIndex(album => album.id === "justice")), "pl/album/grand-theft-auto-vi-original-score/6844984231");

const paper = {} as HTMLCanvasElement;
deck.replace({ index: 0, art: paper, label: paper });
assert.equal(deck.loaded, true);
deck.cue(.1);
assert.equal(deck.yaw, 0);
deck.cue(1);
assert.notEqual(deck.yaw, 0);
deck.setAlbum(true);
assert.equal(deck.action, "Show Apple Music controls");
assert.equal(deck.audio, null);

class TestAudio extends EventTarget {
  volume = 0;
  muted = false;
  src = "blob:test";
  error = null;
  paused = true;
  play() {
    this.paused = false;
    this.dispatchEvent(new Event("playing"));
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  removeAttribute() { this.src = ""; }
  load() {}
}

const buttons = Array.from({length: 3}, () => {
  const values = new Map<string,string>();
  return {
    setAttribute: (name: string, value: string) => values.set(name, value),
    removeAttribute: (name: string) => values.delete(name),
    getAttribute: (name: string) => values.get(name) ?? null,
  } as unknown as HTMLButtonElement;
});
deck.attach(buttons[0]);
deck.attachDesk(buttons[1]);
deck.attachCabinet(buttons[2]);
const verifyActions = (label: string, dialog = false) => {
  for (const button of buttons) {
    assert.equal(button.getAttribute("aria-label"),label);
    assert.equal(button.getAttribute("data-scene-action"),label);
    assert.equal(button.getAttribute("aria-haspopup"),dialog ? "dialog" : null);
  }
};
verifyActions("Show Apple Music controls",true);
deck.setPlaying(true);
const test = new TestAudio();
const detach = attachLocalPlayback(deck, test as unknown as HTMLAudioElement, () => assert.fail());
const readAudio = (player: RecordPlayer) => player.audio;
const control = readAudio(deck);
assert.ok(control);
assert.equal(control.started, false);
assert.equal(deck.spinning,false);
verifyActions("Play");
deck.activate(buttons[0],true);
verifyActions("Pause");
assert.equal(control.started, true);
assert.equal(control.paused, false);
assert.equal(deck.spinning, true);
control.volume = -.2;
assert.equal(test.volume, 0);
assert.equal(test.muted, true);
control.volume = 1.1;
assert.equal(test.muted, false);
assert.equal(test.volume, 1);
control.volume = .35;
control.volume = NaN;
assert.equal(control.volume, .35);
deck.activate(buttons[1],false);
verifyActions("Play");
assert.equal(test.paused, true);
assert.equal(control.started, true);
assert.equal(deck.spinning, false);
deck.activate(buttons[2],true);
verifyActions("Pause");
assert.equal(test.paused, false);
test.paused = true;
test.dispatchEvent(new Event("ended"));
verifyActions("Play");
assert.equal(control.started, false);
assert.equal(deck.spinning, false);
detach();
verifyActions("Show Apple Music controls",true);
assert.equal(test.paused, true);
assert.equal(test.src, "");
assert.equal(readAudio(deck), null);
test.dispatchEvent(new Event("playing"));
assert.equal(deck.spinning, false);
const classic = new RecordPlayer();
assert.equal(classic.loaded, true);
classic.activate({} as HTMLButtonElement, false);
assert.equal(classic.spinning, false);

console.log("PASS: empty deck, collection activation, Apple album routes, speaker transport, volume and cleanup.");
