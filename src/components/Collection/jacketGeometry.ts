import { BufferGeometry, Float32BufferAttribute, MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import type { Album } from "./catalogue";
import { insertStock, jacketStock } from "./jacketStock";

const cfg = CONFIG.workstation.VINYL.JACKET;
const { clamp, smoothstep } = MathUtils;
const { PI, sin, abs, min, sqrt } = Math;
const arc = (v: number) => 1 - sqrt(1 - clamp(v,0,1) ** 2);

function divisions(count: number, start: number, end: number) {
  const edge = count < cfg.CLOSE_SEGMENTS ? [.24,1] : [.065,.24,.55,1];
  const mid = Array.from({length: count-1},(_,n) => (n+1)/count);
  return [0,...edge.map(t => t*start), ...mid, ...edge.map(t => 1-t*end).reverse(),1];
}

type Form = "shelf" | "cover" | "leaf" | "insert";

export function jacketForms() {
  const shapes = new Map<string, BufferGeometry>();

  function get(album: Album, form: Form) {
    const key = form === "insert" ? form : album.id + form;
    let shape = shapes.get(key);
    if (!shape) {
      shape = jacketGeometry(album,form);
      shapes.set(key,shape);
    }
    return shape;
  }

  return { get, dispose() {
    for (const shape of shapes.values()) shape.dispose();
    shapes.clear();
  } };
}

export function jacketGeometry(album: Album, mode: Form = "cover") {
  const compact = mode === "shelf";
  const insert = mode === "insert";
  const leaf = mode === "leaf";
  const rigid = album.format === "box" && !insert;
  const book = !leaf && !insert && (album.format === "gatefold" || album.format === "twin");
  const mm = insert ? cfg.STOCK_MM * 2 : leaf ? album.mm / 2 : album.mm;
  const thickness = clamp(cfg.STOCK_MM / mm,.045,.24);
  const split = rigid ? cfg.LID_SPLIT : album.media.length === 3 ? cfg.TRIPLE_SPLIT : cfg.GATEFOLD_SPLIT;
  const paper = insert ? insertStock : jacketStock[album.id];
  const unit = 1 / paper.size;
  const wear = paper.wear;
  const phase = paper.heel*2.7;
  const depth = min(.38, paper.radius/mm);
  const bend = unit * mm * depth;
  const seam = unit * cfg.SEAM_MM * (rigid ? .67 : insert ? .5 : 1);
  const sag = unit * (rigid ? .06 : .133 + .83*wear);
  const turn = unit * paper.heel;
  const count = compact ? cfg.RACK_SEGMENTS : cfg.CLOSE_SEGMENTS;
  const xs = divisions(count,bend,seam);
  const steps = divisions(count,turn,turn);
  const dents = leaf ? [] : paper.dents.map(({fromTop,span,pinch,drift}) => {
    const y = fromTop < 0 ? -fromTop*unit : 1 - fromTop*unit;
    const reach = span*unit;
    for (const t of compact ? [-1,0,1] : [-1,-.5,0,.5,1]) {
      const row = y + t*reach;
      if (row > 0 && row < 1 && steps.every(step => abs(step-row) > .21*unit)) steps.push(row);
    }
    return { y, reach, pinch, drift };
  });
  const ys = steps.sort((a,b) => a-b);
  const slot = !insert && !rigid;
  const opening = slot ? cfg.LIP_MM * (book ? .64 : 1) / mm : 0;
  const nodes: number[] = [];
  const uv: number[] = [];
  const detail: number[] = [];
  const index: number[] = [];

  function grid(u: number[], v: number[], reverse: boolean, add: (x: number,y: number) => void) {
    const start = nodes.length/3;
    for (let j=0; j<v.length; j++) for (let i=0; i<u.length; i++) {
      add(u[i],v[j]);
      if (!i || !j) continue;
      const d = start+j*u.length+i;
      const a = d-u.length-1;
      const b = reverse ? d-1 : a+1;
      const c = reverse ? a+1 : d-1;
      index.push(a,b,d,a,d,c);
    }
  }

  function sheet(x: number, y: number, t: number, part: number, recess = 0) {
    const edge = min(y,1-y);
    const fold = arc(1-x/bend);
    const curled = arc(1-edge/turn);
    const corner = turn * curled;
    const lip = smoothstep(x,.782,1);
    const shoulder = smoothstep(x,.015,.1) * (1-smoothstep(x,.82,.99));
    const wave = sin(PI*y);
    const centre = 2*t-1;
    const bow = rigid ? 0 : (.027+.042*wear)*shoulder*wave + .048*lip*wave;
    const belly = (.5 - depth*fold) * (1.-.264*arc(1-edge/seam)) + bow;
    const relief = (1-abs(centre)) * (rigid ? .006 : .08+wear*.15) * wave;
    const bias = sin(phase+2.6*x+2*y)*min(.37*unit,sag);
    const binding = 1 - smoothstep(x,.001,.097);
    let drift = 0;
    let pinch = 0;
    if (binding) {
      for (const dent of dents) {
        const dentWeight = (1-smoothstep(abs(y-dent.y),0,dent.reach))*binding;
        drift += dentWeight*dent.drift;
        pinch += dentWeight*dent.pinch;
      }
    }
    const flare = lip*wave*opening;
    const dx = (1-2*x)*corner * (1-.36*x) - bend*relief*(1-x) +
      sag*wave*(sin(4.5*y+phase) - centre*.55*lip) + pinch * unit - recess;
    const dy = sag*sin(PI*x)*sin(phase+4.4*x+1.6*y) + sag*lip*centre*(y-.5);
    const z = centre*(belly*(1-pinch) + .29*flare) + (drift + bias/unit*wave)/mm;
    nodes.push(x-.5+dx, y-.5+dy, z);
    detail.push(part, centre*flare, recess/unit,.5 + centre*(.5-depth*fold));
  }

  for (const sign of [-1,1]) {
    grid(xs,ys,sign < 0,(x,y) => {
      sheet(x,y,sign > 0 ? 1 : 0,sign);
      uv.push(sign > 0 ? x : 1-x,y);
    });
  }
  if (mode === "cover" && album.prints.includes("frontEmpty")) {
    const edge = [seam,1-seam];
    grid(edge,edge,false,(x,y) => {
      nodes.push(x-.5,y-.5,thickness-.5);
      detail.push(0,0,0,.5);
      uv.push(x,y);
    });
  }
  grid(compact ? [0,.5,1] : [0,.09,.26,.5,.74,.91,1],ys,false,(t,y) => {
    sheet(0,y,t,2);
    uv.push(t,y);
  });

  const edges = book || rigid ? [0,split-.042,split,split+.042,1] : [0,.5,1];
  for (const top of [0,1]) {
    grid(xs,edges,!!top,(x,t) => {
      const cut = (book || rigid) && t === split ? seam * smoothstep(min(x,1-x),0,.026) : 0;
      sheet(x,top,t,top ? 3 : -3);
      nodes[nodes.length-2] += top ? -cut : cut;
      detail[detail.length-2] = cut/unit;
      uv.push(x,t);
    });
  }
  const slots = book ? [[0,split],[split,1]] : [[0,1]];
  for (const [bottom,top] of slots) {
    const accessible = slot && (!book || !bottom || album.media.length > 1);
    const wall = min((top-bottom)*.24,thickness);
    const span = accessible ? [bottom,bottom+wall,bottom+wall*1.12,top-wall*1.12,top-wall,top] : book ? [bottom,top] : edges;
    grid(span,ys,true,(t,y) => {
      const hollow = accessible && t > bottom+wall && t < top-wall;
      const inset = hollow ? cfg.POCKET_MM*smoothstep(min(y,1-y),0,.035) :
        (book || rigid) && t === split ? cfg.SEAM_MM*smoothstep(min(y,1-y),0,.023) : 0;
      sheet(1,y,t,4,unit*inset);
      uv.push(t,y);
    });
  }
  const shape = new BufferGeometry();
  shape.setIndex(index);
  shape.setAttribute("position",new Float32BufferAttribute(nodes,3));
  shape.setAttribute("uv",new Float32BufferAttribute(uv,2));
  shape.setAttribute("foldData",new Float32BufferAttribute(detail,4));
  shape.computeVertexNormals();
  return shape;
}
