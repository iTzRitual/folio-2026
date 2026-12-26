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
  if (material instanceof MeshStandardMaterial && material.name === "Graphite anodized aluminium") {
    material.setValues(finishes.stand);
  }
}
