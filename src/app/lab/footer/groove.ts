const tempo = 84;
const chords = [
  [41, 57, 60, 64, 67],
  [40, 55, 59, 62, 67],
  [38, 53, 57, 60, 64],
  [36, 52, 55, 59, 62],
];

export function createGroove(context: AudioContext) {
  const hz = 24000;
  const beat = 60 / tempo;
  const buffer = context.createBuffer(1, Math.round(hz * beat * 16), hz);
  const samples = buffer.getChannelData(0);
  const { PI, sin, exp } = Math;
  const tone = (note: number, when: number, volume: number, length: number) => {
    const start = Math.round(when * beat * hz);
    const omega = PI * 2 * 440 * 2 ** ((note - 69) / 12);
    for (let i = 0; i < length * hz; i++) {
      const t = i / hz;
      const amp = volume * (1 - exp(-120 * t)) * exp(-4 * t / length) * (1 - t / length);
      samples[(start + i) % samples.length] += amp * (sin(omega * t) + .21 * sin(2.003 * omega * t));
    }
  };
  chords.forEach(([root, ...notes], bar) => {
    const at = bar * 4;
    tone(root, at, .24, 2.8);
    tone(root + 12, at + 2.56, .12, 1.2);
    notes.forEach((note, i) => {
      tone(note, at + .07 + i * .027, .092, 3.8);
      tone(note, at + 2.57 + i * .018, .052, 1.4);
    });
    tone(notes[bar] + 12, at + 1.55, .058, 2);
    tone(notes[bar] + 12, at + 2.3, .017, 1.6);
    tone(notes[3 - bar] + 12, at + 3.25, .043, 1.4);
  });
  let noise = 0;
  for (let i = 0; i < samples.length; i++) {
    const bar = (i / hz) % (beat * 4);
    const kick = bar >= beat * 2.55 ? bar - beat * 2.55 : bar;
    const snare = (bar + beat) % (beat * 2);
    const hat = bar % beat - beat * .56;
    const next = Math.random() - .5;
    samples[i] += .33 * sin(300 * kick + 4 * (1 - exp(-56 * kick))) * exp(-15 * kick);
    samples[i] += (.14 * next + .055 * sin(1050 * snare)) * exp(-26 * snare);
    if (hat > 0) samples[i] += (next - noise) * .045 * exp(-58 * hat);
    noise = next;
  }
  const track = context.createBufferSource();
  track.buffer = buffer;
  track.loop = true;
  track.connect(context.destination);
  track.start();
}
