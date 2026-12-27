import {
  LinearMipmapLinearFilter, OrthographicCamera, Texture, Vector3, WebGLRenderTarget,
  type Camera, type Group, type Matrix4, type Mesh, type Uniform, type Vector4, type WebGLRenderer,
} from "three";
import { IMPRINT } from "@/config/studyImprint";
import { heroContent } from "@/data/content";
import { projectImprint, projectLine } from "@/lib/studyImprint";

const { width, row, pixelsPerEm } = IMPRINT.type;
const names = heroContent.title.split(" ");
type Title = Mesh & {
  fontSize: number;
  textRenderInfo?: { parameters: { fontSize: number } };
};

export class ImprintRegistration {
  private readonly target = new WebGLRenderTarget(width * pixelsPerEm, 2 * row * pixelsPerEm, {
    depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
  });
  private readonly point = new Vector3();
  private readonly print = new Texture<HTMLImageElement>();
  private readonly lines: Title[] = [];
  private readonly captured: object[] = [];
  private progress = 0;

  constructor(
    private readonly camera: Camera,
    private readonly first: Vector4,
    private readonly last: Vector4,
    private readonly source: Uniform<Texture | null>,
    private readonly links?: { current: HTMLDivElement | null },
  ) {}

  project(paper: Vector4, screen: Matrix4, size: { width: number; height: number }, t: number, page: number) {
    this.progress = t;
    this.first.w = size.width / size.height;
    this.last.w = page;
    if (this.print.image?.dataset.cvPage !== String(page)) {
      const image = this.links?.current?.querySelector<HTMLImageElement>(`[data-cv-page="${page}"]`);
      if (!image?.naturalWidth) return "";
      this.print.image = image;
      this.print.needsUpdate = true;
      this.source.value = this.print;
    }
    return projectImprint(paper, screen, size.height, t);
  }

  get coversRoom() {
    return this.progress >= IMPRINT.push[1];
  }

  capture(renderer: WebGLRenderer, page: Group) {
    if (this.last.w || this.progress >= IMPRINT.live[1]) return null;
    let dirty = false;
    for (let i = 0; i < names.length; i++) {
      let line = this.lines[i];
      if (!line?.parent?.parent) {
        line = page.getObjectByProperty("text", names[i]) as Title;
        if (!line) return null;
        this.lines[i] = line;
      }
      if (!line.textRenderInfo) return null;
      projectLine(i ? this.last : this.first, line, this.camera, this.point, this.first.w);
      if (line.textRenderInfo !== this.captured[i]) dirty = true;
    }
    if (!dirty) return this.target.texture;

    const alpha = renderer.getClearAlpha();
    const previous = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    try {
      renderer.autoClear = false;
      renderer.setRenderTarget(this.target);
      renderer.setClearAlpha(0);
      renderer.clear();
      this.lines.forEach((line, i) => {
        const info = line.textRenderInfo!;
        const em = info.parameters.fontSize * this.point.setFromMatrixScale(line.matrixWorld).x;
        const top = row * i * em;
        const camera = new OrthographicCamera(0, width * em, top, top - 2 * row * em, .01, 4);
        camera.position.setFromMatrixPosition(line.matrixWorld);
        camera.position.z += 2;
        renderer.render(line, camera);
        this.captured[i] = info;
      });
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setClearAlpha(alpha);
      renderer.autoClear = autoClear;
    }
    return this.target.texture;
  }

  dispose() {
    this.target.dispose();
    this.print.dispose();
  }
}
