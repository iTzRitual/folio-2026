import type { DisplayMesh, GameOptions } from "../api";
import { fragment, referenceHeight, referenceWidth, sourcePoint, vertex } from "./crtShaders";

type Quality = "high" | "low";

function createProgram(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  function attach(type: number, code: string) {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, vertex);
  attach(gl.FRAGMENT_SHADER, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    throw new Error("CRT shader failed to link");
  }
  return program;
}

function createRenderer(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, projected: boolean) {
  const program = createProgram(gl);
  const vertices = gl.createBuffer();
  const indices = projected ? gl.createBuffer() : null;
  let geometry: DisplayMesh | undefined;
  const texture = gl.createTexture();
  const intensity = gl.getUniformLocation(program, "intensity");
  const tick = gl.getUniformLocation(program, "tick");
  const rows = gl.getUniformLocation(program, "rows");
  const spread = gl.getUniformLocation(program, "spread");
  const glowLevels = gl.getUniformLocation(program, "glowLevels");
  const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const reducedMotion = canvas.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)");

  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, "projected"), Number(projected));
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.enableVertexAttribArray(0);
  if (projected) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
  } else {
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  let currentQuality: Quality | undefined;
  return {
    draw(source: HTMLCanvasElement, amount: number, time: number, quality: Quality, mesh?: DisplayMesh) {
      if (gl.isContextLost()) throw new Error("CRT context lost");
      const w = source.width;
      const h = source.height;
      const high = quality === "high";
      const resize = !currentQuality || canvas.width !== w || canvas.height !== h;
      if (resize) {
        if (w > maxSize || h > maxSize) throw new RangeError("CRT texture too large");
        canvas.width = w;
        canvas.height = h;
        if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) {
          throw new RangeError("CRT drawing buffer too large");
        }
        gl.viewport(0, 0, w, h);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      const configure = resize || quality !== currentQuality;
      if (configure) {
        const scale = Math.sqrt((w * h) / (referenceWidth * referenceHeight));
        const level = Math.log2(scale);
        const near = Math.max(0, level + 2);
        const far = high ? Math.max(0, level + 3.55) : 0;
        gl.uniform1f(rows, h / scale);
        gl.uniform1f(spread, Math.min(scale, w / (referenceWidth * scale)));
        gl.uniform2f(glowLevels, near, far);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, Math.ceil(Math.max(near, far)));
        currentQuality = quality;
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (configure && gl.getError() !== gl.NO_ERROR) throw new Error("CRT allocation failed");
      gl.uniform1f(intensity, amount);
      gl.uniform1f(tick, high && !reducedMotion?.matches ? (Math.floor(time * 12) * 0.618034) % 1 : 0);
      if (mesh) {
        if (geometry !== mesh) {
          gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
          geometry = mesh;
        }
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES, mesh.indices.length, mesh.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
      } else {
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    },
    dispose() {
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(indices);
      gl.deleteTexture(texture);
      gl.useProgram(null);
      gl.deleteProgram(program);
      if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

const fallbackOpacity = 0.15;

function createFallback(doc: Document, intensity: number) {
  const layer = doc.createElement("div");
  const grain = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96">
    <filter id="n">
      <feTurbulence baseFrequency=".87" numOctaves="2"/>
      <feColorMatrix type="saturate" values="0"/>
    </filter>
    <rect width="100%" height="100%" filter="url(#n)" opacity=".15"/>
  </svg>`;
  layer.style.opacity = String(intensity * fallbackOpacity);
  layer.style.background = `
    radial-gradient(ellipse at center, transparent 46%, #0009 83%, #000 100%),
    repeating-linear-gradient(#0000 0 2px, #0003 2px 3px),
    url("data:image/svg+xml,${encodeURIComponent(grain)}")`;
  layer.style.backdropFilter = "blur(2px) brightness(2) contrast(1.25)";
  return layer;
}

export class CrtDisplay {
  private readonly source: HTMLCanvasElement;
  private readonly opacity: string;
  private layer?: HTMLElement;
  private renderer?: ReturnType<typeof createRenderer>;
  private amount = 0;
  private destroyed = false;

  constructor(source: HTMLCanvasElement, private readonly projection?: GameOptions["projection"]) {
    this.source = source;
    this.opacity = source.style.opacity;
  }

  private mount(layer: HTMLElement) {
    this.layer = layer;
    layer.setAttribute("aria-hidden", "true");
    Object.assign(layer.style, {
      position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none",
    });
    this.source.after(layer);
    return layer;
  }

  private start() {
    const canvas = this.source.ownerDocument.createElement("canvas");
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl2", {
        alpha: !!this.projection, antialias: false, depth: false, stencil: false,
      });
      if (gl) {
        this.renderer = createRenderer(gl, canvas, !!this.projection);
      }
    } catch {
      if (gl && !gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    if (!this.renderer) return this.mount(createFallback(this.source.ownerDocument, this.amount));
    canvas.addEventListener("webglcontextlost", this.fallback);
    return this.mount(canvas);
  }

  private release() {
    if (this.renderer) this.source.style.opacity = this.opacity;
    this.layer?.removeEventListener("webglcontextlost", this.fallback);
    this.layer?.remove();
    this.layer = undefined;
    this.renderer?.dispose();
    this.renderer = undefined;
  }

  private fallback = () => {
    this.release();
    if (this.amount > 0) this.mount(createFallback(this.source.ownerDocument, this.amount));
  };

  present(intensity: number, timeSeconds: number, quality: Quality): void {
    if (this.destroyed) return;
    const { source } = this;
    const previous = this.amount;
    this.amount = source.parentElement && source.width && source.height
      ? Math.min(1, Math.max(0, intensity))
      : 0;
    const mesh = this.projection?.();
    if (!this.amount && !mesh) {
      if (this.layer && previous) {
        this.layer.style.display = "none";
        if (this.renderer) source.style.opacity = this.opacity;
      }
      return;
    }
    const mounting = !this.layer;
    const layer = this.layer ?? this.start();
    if (mounting || (!previous && !mesh)) {
      layer.style.display = "block";
      if (this.renderer) source.style.opacity = "0";
    }
    if (layer.parentElement !== source.parentElement) source.after(layer);
    if (!this.renderer) {
      if (this.amount !== previous) layer.style.opacity = String(this.amount * fallbackOpacity);
      return;
    }
    try {
      this.renderer.draw(source, this.amount, timeSeconds, quality, mesh);
    } catch {
      this.fallback();
    }
  }

  map(x: number, y: number) {
    const mesh = this.projection?.();
    if (this.renderer && mesh) return mesh.map(x, y);
    return this.renderer && this.amount ? sourcePoint(x, y, this.amount) : { x, y };
  }

  destroy(): void {
    this.destroyed = true;
    this.amount = 0;
    this.release();
  }
}
