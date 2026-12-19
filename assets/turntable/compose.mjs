import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const rate = 44100;
const beat = .75;
const length = rate * 48;
const left = new Float32Array(length);
const right = new Float32Array(length);
const tau = Math.PI * 2;
let seed = 9077;
function random() {
  seed = seed * 16807 % 2147483647;
  return seed / 2147483647;
}
function note(at, duration, midi, level, kind, pan = 0) {
  const offset = Math.round(at * beat * rate);
  const freq = 440 * 2 ** ((midi-69)/12);
  let hiss = 0, bass = 0;
  for (let i=0;i<duration*rate;i++) {
    const t = i/rate;
    const a = tau*freq*t;
    const edge = Math.min(1,(duration-t)*26);
    let wave;
    if (kind === "keys" || kind === "bell") {
      const bell = kind === "bell";
      const ph = a + .032*Math.sin(27*t) + .012*Math.sin(5.1*t);
      const tine = Math.sin(2.003*ph) * (bell ? 1.6 : .88) * Math.exp(-7*t);
      wave = (Math.sin(ph+tine) + .29*Math.sin(ph*.9973+.56)+.19*Math.sin(ph*2.002)+.062*Math.sin(ph*5.01)*Math.exp(-5*t)) *
        Math.min(1,t*(bell?105:59))*Math.exp(-(bell?3.2:1.55)*t);
    } else if (kind === "bass") {
      const ph = a + .12*(1-Math.exp(-62*t));
      wave = (Math.sin(ph)+.25*Math.sin(2*ph)*Math.exp(-3*t)+.18*Math.sin(3*ph)*Math.exp(-5*t))*Math.min(1,105*t)*Math.exp(-1.9*t);
    } else if (kind === "kick") {
      wave = Math.sin(tau*49*t+10*(1-Math.exp(-41*t))) * Math.exp(-11*t);
    } else {
      const white=random()*2-1;
      const hat=kind==="hat";
      hiss += (white-hiss)*(hat?.7:.24);
      bass += (hiss-bass)*.11;
      wave = hat ? (white-hiss)*Math.exp(-34*t) :
        ((hiss-bass)*1.3+.36*Math.sin(190*t*tau)*Math.exp(-24*t))*Math.exp(-15*t);
    }
    const j=(offset+i)%length;
    left[j]+=wave*level*edge*(1-pan);
    right[j]+=wave*level*edge*(1+pan);
  }
}
const harmony = [
  [41,53,60,64,67,69], [40,52,59,62,67,71], [38,53,57,60,64,69], [36,52,55,59,62,67],
  [34,50,53,57,60,65], [33,52,55,58,61,64], [38,50,57,60,64,65], [36,52,58,62,65,67],
];
const melody = [
  [[.54,76],[1,79],[1.81,81],[3.25,76]], [[.20,74],[.85,71],[2.57,67]],
  [[1.03,69],[1.55,72],[2,76],[3.54,74]], [[.1,72],[2.3,67]],
  [[.55,69],[1.27,72],[1.54,74],[2.6,77]], [[0,76],[2.08,73],[2.82,70]],
  [[.2,69],[.57,72],[1.08,64],[2.52,65]], [[.58,67],[2.29,70],[3.58,72]],
];
for (let bar=0;bar<16;bar++) {
  const start = bar*4;
  const [root,...chord]=harmony[bar%8];
  for (const [j,key] of chord.entries()) {
    note(start+.014*j,2.4,key,.054-j*.003,"keys",(j-2)*.14);
    if (j>0) note(start+2.56+j*.009,1.05,key,.026,"keys",.12);
  }
  for(const [at,key] of melody[bar%8]) {
    const pitch=bar>7 && at>2 && key<75 ? key+12 : key;
    note(start+at,1.13,pitch,.052,"bell",-.09);
    note(start+at+.75,.98,pitch,.012,"bell",.46);
  }
  note(start,1.14,root,.188,"bass");
  note(start+1.57,.42,root+7,.109,"bass");
  note(start+2.15,.85,root,.136,"bass");
  if(bar%2) note(start+3.55,.29,harmony[(bar+1)%8][0]-1,.087,"bass");
  for (const t of bar%2?[0,1.56,2.25]:[0,2,2.82]) note(start+t,.43,0,.26,"kick");
  for (const t of [1.035,3.038]) note(start+t,.4,0,.124,"brush",-.085);
  for(let i=0;i<8;i++) note(start+i*.5+(i%2?.054:0)+random()*.018,.14,0,.039+random()*.033,"hat",i%2?.28:-.3);
}
const stereo = new Float32Array(length*2);
let crackle=0;
for(let i=0;i<length;i++){
  if(random()<.00033) crackle=(random()-.5)*.084;
  crackle*=.89;
  const dust=(random()-.5)*.004+crackle;
  for(let j=0;j<2;j++){
    const channel=j?right:left;
    let v=channel[i]+dust;
    for(const delay of [1283,2887,4729,8849,18461,24211]) {
      v+=channel[(length+i-delay-j*133)%length]*.081*Math.exp(-delay/19100);
    }
    stereo[2*i+j]=Math.tanh(v*1.35)*.86;
  }
}
const output = fileURLToPath(new URL("../../public/media/workstation/afterglow.mp3", import.meta.url));
const r=spawnSync("ffmpeg",["-loglevel","error","-y","-f","f32le","-ar",String(rate),"-ac","2","-i","pipe:0","-c:a","libmp3lame","-b:a","112k","-metadata","title=Afterglow",output],{input:new Uint8Array(stereo.buffer)});
if (r.status!==0) throw new Error(String(r.stderr || r.error));
