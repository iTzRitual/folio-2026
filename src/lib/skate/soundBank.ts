import { SKATE } from "@/config/skate";

type Resonance = [frequency: number, strength: number, decay: number];

export function soundBank(ctx: BaseAudioContext) {
  const rate = Math.min(24000, ctx.sampleRate);
  const buffer = (seconds: number) => ctx.createBuffer(1, Math.ceil(seconds * rate), rate);

  function strike(attack: number, ...modes: Resonance[]) {
    const sample = buffer(Math.max(...modes.map(mode => mode[2])));
    const data = sample.getChannelData(0);
    for (const [hz, strength, decay] of modes) {
      const loss = Math.exp(-6 / (rate * decay));
      const step = Math.PI * 2 * hz / rate;
      const coefficient = 2 * loss * Math.cos(step);
      let prev = -strength * Math.sin(step) / loss, current = 0;
      for (let i = 0; i < decay * rate; i++) {
        data[i] += current;
        const next = coefficient * current - loss * loss * prev;
        prev = current;
        current = next;
      }
    }
    const fade = Math.exp(-1 / (rate * .0045));
    let peak = 0, grain = 0, level = attack;
    for (let i = 0; i < data.length; i++) {
      if (level > .0001) {
        grain = .43 * grain + (Math.random() * 2 - 1) * level;
        level *= fade;
        data[i] += grain * Math.min(1, i / 2);
      }
      peak = Math.max(peak, Math.abs(data[i]));
    }
    for (let i = 0; i < data.length; i++) data[i] /= peak;
    return sample;
  }

  function sweep(start: number, end: number, duration: number) {
    const sample = buffer(duration);
    const data = sample.getChannelData(0);
    let phase = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      const release = (1 - t) * (1 - t) * (1 - t);
      phase += Math.PI * 2 / rate * (start + (end - start) * (1 - release));
      data[i] = Math.sin(phase) * Math.min(1, t * 38) * release;
    }
    return sample;
  }

  function crumble() {
    const sample = buffer(SKATE.fall.duration - SKATE.fall.start);
    const data = sample.getChannelData(0);
    let air = 0, crackle = 0, resonance = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      const n = Math.random() * 2 - 1;
      const weight = Math.sin(Math.PI * Math.sqrt(t)) * (1 - t);
      if (Math.random() * rate < 360 * weight) crackle = n;
      crackle *= .977;
      air += (.17 - t * .14) * (n - air);
      resonance += .045 * (air - resonance);
      data[i] = weight * (air - resonance + n * crackle * .6);
    }
    return sample;
  }

  const revolution = Math.round(.023 * rate);
  const grit = buffer(64 * revolution / rate);
  const data = grit.getChannelData(0);
  let bump = 0;
  for (let i = 0; i < data.length; i++) {
    const noise = Math.random() * 2 - 1;
    bump = Math.abs(noise) > 1 - 92 / rate ? Math.random() : .98 * bump;
    if (i % revolution === 0) bump = Math.max(.56, bump);
    data[i] = noise * (.36 + .64 * bump);
  }

  return {
    grit,
    dust: crumble(),
    wood: strike(.85, [565, .75, .085], [1180, .6, .07], [2380, .54, .032], [3870, .33, .036]),
    axle: strike(.8, [363, 1, .081], [877, .58, .058], [2640, .59, .038], [4690, .22, .023]),
    body: strike(.33, [122, 1, .18], [194, .65, .12], [396, .31, .092], [831, .24, .056]),
    metal: strike(.95, [711, .53, .16], [1710, .54, .25], [3030, .42, .14], [3960, .2, .084]),
    key: strike(.76, [742, .7, .05], [1800, .42, .03], [3650, .29, .029]),
    boost: sweep(128, 506, .23),
    score: sweep(690, 1080, .095),
    bank: sweep(440, 1450, .15),
    record: strike(.1, [1710, .72, .39], [2710, .32, .21], [4150, .14, .16]),
    bail: sweep(263, 65, .34),
  };
}
