import {
  LinearMipmapLinearFilter, OrthographicCamera, Vector3, Vector4, WebGLRenderTarget,
  type Group, type Matrix4, type Mesh, type WebGLRenderer,
} from "three";
import { CONFIG } from "@/config/constants";
import { IMPRINT } from "@/config/studyImprint";
import { heroContent } from "@/data/content";
import { readTextBounds } from "@/lib/textBounds";
import { projectImprint } from "@/lib/studyImprint";

const { width, height, inset, pixelsPerEm } = IMPRINT.type;
type Title = Mesh & { fontSize: number };

export class ImprintRegistration {
  private readonly target = new WebGLRenderTarget(width * pixelsPerEm, height * pixelsPerEm, {
    depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
  });
  private title?: Title;
  private em = 0;

  constructor(private readonly plate: Vector4) {}

  project(paper: Vector4, screen: Matrix4, size: { width: number; height: number }, t: number, page: number) {
    return projectImprint(this.plate, paper, screen, size, t, page);
  }

  get coversRoom() {
    return this.plate.y < -.01 && this.plate.w > 1.02;
  }

  capture(renderer: WebGLRenderer, page: Group) {
    const title = this.title ??= page.getObjectByProperty("text", heroContent.title) as Title | undefined;
    if (!title) return null;
    if (this.em === title.fontSize) return this.target.texture;
    const bounds = readTextBounds(title);
    if (!bounds) return null;

    const em = title.fontSize * title.getWorldScale(new Vector3()).x;
    const position = title.getWorldPosition(new Vector3());
    const correction = CONFIG.title.VISUAL_FONT_CORRECTION_X / CONFIG.title.TARGET_SCALE;
    const left = em * (bounds.minX / title.fontSize + correction - inset);
    const camera = new OrthographicCamera(left, left + width * em, 0, -height * em, .01, 4);
    camera.position.copy(position);
    camera.position.z += 2;
    const alpha = renderer.getClearAlpha();
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(this.target);
      renderer.setClearAlpha(0);
      renderer.clear();
      renderer.render(title, camera);
      const material = Array.isArray(title.material) ? title.material[0] : title.material;
      if (material.opacity === 1) this.em = title.fontSize;
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setClearAlpha(alpha);
    }
    return this.target.texture;
  }

  dispose() {
    this.target.dispose();
  }
}
