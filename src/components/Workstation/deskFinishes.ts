import { MeshPhysicalMaterial, MeshStandardMaterial, type Material } from "three";
import { CONFIG } from "@/config/constants";

const finishes = CONFIG.workstation.DESK_FINISHES;

export function applyDeskFinish(material: Material) {
  if (material instanceof MeshPhysicalMaterial) {
    switch (material.name) {
      case "Mango Loco | printed aluminium": return material.setValues(finishes.print);
      case "Soft black headband wrap": return material.setValues(finishes.band);
      case "Anthracite velour": return material.setValues(finishes.velour);
    }
  }
  if (!(material instanceof MeshStandardMaterial)) return;
  switch (material.name) {
    case "Chalk white satin ABS": return material.setValues(finishes.mouse);
    case "LIGHTSYNC blue": return material.setValues(finishes.logo);
    case "Hard polyethylene": return material.setValues(finishes.pad);
    case "SteelSeries white print": return material.setValues(finishes.padPrint);
    case "Graphite anodized aluminium": return material.setValues(finishes.stand);
  }
}
