import { Group, Mesh, SRGBColorSpace, Vector2, type Object3D, type Texture } from "three";
import type { RecordPlayer } from "@/lib/recordPlayer";
import { catalogue, featuredRecord, shelfLayout, type Album } from "./catalogue";
import { Cut } from "./choreography";
import { jacketForms } from "./jacketGeometry";
import { photo } from "./photo";
import { jacket, shelfLight } from "./pressing";
import sleevePreviews from "./sleevePreviews.json";
import { shelfShadows } from "./shelfShadows";

const previews: Readonly<Record<string, string>> = sleevePreviews;
const originalProps = /^(Sleeve.folded|Photographic.collection|The.Prodigy|Pressed.twelve)/;

export function shelfProof(album: Album) {
  return photo(previews[album.id],album.title);
}

export function mountShelf(model: Object3D, player: RecordPlayer, finish: (sheet?: Texture) => void) {
  const hidden: Object3D[] = [];
  model.traverseVisible(object => {
    if (originalProps.test(object.name)) hidden.push(object);
  });
  const shelf = new Group();
  shelf.name = "Sleeve_folded_collection";
  const forms = jacketForms();
  const spines = photo("/textures/pressings/rack.webp","Record spines");
  const pointer = new Vector2();
  const rack = catalogue.map((album,index) => {
    const cut = new Cut(index);
    const art = shelfProof(album);
    art.texture.colorSpace = SRGBColorSpace;
    const stock = jacket(index,art.texture,pointer,true);
    stock.card.uniforms.light.value = shelfLight;
    stock.card.uniforms.spines.value = spines.texture;
    stock.card.uniforms.hasSpines.value = 1;
    const card = new Mesh(forms.get(album,"shelf"),stock.card);
    card.name = album.title;
    card.raycast = () => null;
    card.scale.set(cut.scale,cut.scale,cut.scale*album.depth);
    shelf.add(card);
    return { cut, card, art, stock };
  });
  const sheet = photo(shelfLayout.source, "Record covers", false, loaded => {
    if (!loaded) return finish();
    for (const { stock, art } of rack) {
      stock.card.uniforms.artwork.value = sheet.texture;
      stock.card.uniforms.reverseFace.value = sheet.texture;
      stock.card.uniforms.useSheet.value = true;
      art.dispose();
    }
    finish(sheet.texture);
  });
  sheet.texture.colorSpace = SRGBColorSpace;
  const shade = shelfShadows(rack.map(item => item.cut));
  shade.mesh.raycast = () => null;
  shelf.add(shade.mesh);

  function arrange() {
    const featured = player.current()?.index ?? featuredRecord;
    for (const { cut, card } of rack) {
      card.visible = cut.index !== featured;
      cut.shelve(cut.index - featured);
      card.position.copy(cut.center);
      card.quaternion.copy(cut.rotation);
    }
    shade.align(1,featured);
  }

  arrange();
  const unsubscribe = player.subscribe(arrange);
  for (const object of hidden) object.visible = false;
  model.add(shelf);
  return () => {
    unsubscribe();
    model.remove(shelf);
    for (const object of hidden) object.visible = true;
    for (const { art, stock } of rack) {
      art.dispose();
      stock.dispose();
    }
    forms.dispose();
    sheet.dispose();
    spines.dispose();
    shade.dispose();
  };
}
