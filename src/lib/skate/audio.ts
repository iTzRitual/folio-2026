import type { SkateEvent } from "./game";

export function skateAudio() {
  const ctx = new AudioContext();
  void ctx.resume().catch(() => {});
  const master = ctx.createGain();
  master.gain.value = .52;
  master.connect(ctx.destination);
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const noise = buffer.getChannelData(0);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;

  function envelope(level: number, time: number, duration: number) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + .003);
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    gain.connect(master);
    return gain;
  }

  function hit(hz: number, level: number, duration: number, delay = 0, end = hz * .55) {
    const t = ctx.currentTime + delay;
    const voice = ctx.createOscillator();
    voice.frequency.setValueAtTime(hz, t);
    voice.frequency.exponentialRampToValueAtTime(end, t + duration);
    voice.connect(envelope(level, t, duration));
    voice.start(t);
    voice.stop(t + duration);
  }

  function texture(hz: number, q: number) {
    const voice = ctx.createBufferSource();
    voice.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = hz;
    filter.Q.value = q;
    voice.connect(filter);
    return { voice, filter };
  }

  function snap(hz: number, level: number, duration: number, delay = 0) {
    const { voice, filter } = texture(hz, .9);
    const t = ctx.currentTime + delay;
    filter.connect(envelope(level, t, duration));
    voice.start(t, Math.random() * .3, duration);
  }

  const rolling = texture(470, 1.4);
  const volume = ctx.createGain();
  volume.gain.value = 0;
  volume.connect(master);
  rolling.filter.connect(volume);
  rolling.voice.loop = true;
  rolling.voice.start();
  let muted = false, paused = false;
  function setVolume() {
    master.gain.setTargetAtTime(muted || paused ? 0 : .52, ctx.currentTime, .01);
    if (!muted && !paused && ctx.state === "suspended") void ctx.resume().catch(() => {});
  }

  return {
    mute(value: boolean) { muted = value; setVolume(); },
    pause(value: boolean) { paused = value; setVolume(); },
    close() { void ctx.close().catch(() => {}); },
    roll(speed: number, grinding: boolean) {
      const t = ctx.currentTime;
      const amount = Math.min(1, Math.abs(speed) * 2);
      rolling.voice.playbackRate.setTargetAtTime(.35 + amount, t, .045);
      rolling.filter.frequency.setTargetAtTime(grinding ? 2550 : 280 + 390 * amount, t, .02);
      volume.gain.setTargetAtTime(amount * (grinding ? .32 : .1), t, .025);
    },
    drop(i: number) {
      hit(108 + 9 * i, .41, .18);
      snap(680 + i * 120, .25, .14);
    },
    bank(record: boolean) {
      hit(560, .19, .13, 0, 1120);
      hit(1310, .13, .22, .07, 1310);
      if (record) hit(1965, .15, .41, .14, 1970);
    },
    event(event: SkateEvent, multiplier: number) {
      switch (event.type) {
        case "pop":
          snap(2400, .6, .055);
          hit(510, .35, .09);
          break;
        case "land":
          snap(1120, .52, .11);
          hit(250, .4, .13);
          snap(1960, .27, .075, .024);
          break;
        case "grind":
          hit(1760, .18, .24, 0, 1750);
          snap(3400, .46, .16);
          break;
        case "trick": {
          const hz = Math.min(1790, 700 + multiplier * 95);
          hit(hz, .135, .12, 0, hz * 1.15);
          break;
        }
        case "bail":
          hit(320, .32, .42, 0, 51);
          for (let i = 0; i < 4; i++) snap(700 + i * 240, .5 / (i + 1), .14, .07 * i);
      }
    },
  };
}

export type SkateAudio = ReturnType<typeof skateAudio>;
