import { getImageProps } from "next/image";
import { BoxGeometry, Group, Mesh, SRGBColorSpace, Vector2, type Object3D } from "three";
import type { RecordPlayer } from "@/lib/recordPlayer";
import { catalogue, type Album } from "./catalogue";
import { Cut } from "./choreography";
import { photo } from "./photo";
import { jacket, shelfLight, sleeveDepth } from "./pressing";
import sleevePreviews from "./sleevePreviews.json";
import { shelfShadows } from "./shelfShadows";

const previews: Readonly<Record<string, string>> = sleevePreviews;
const originalProps = /^(Sleeve.folded|Photographic.collection|The.Prodigy|Pressed.twelve)/;

export function shelfProof(album: Album, detailed: boolean) {
  const proof = photo(previews[album.id],album.title);
  if (!detailed) return proof;
  const image = new Image();
  image.decoding = "async";
  image.fetchPriority = "low";
  image.onload = () => {
    proof.texture.dispose();
    proof.texture.image = image;
    proof.texture.needsUpdate = true;
  };
  image.src = getImageProps({ src: album.file, alt: album.title, width: 192, height: 192 }).props.src;
  return { ...proof, dispose() {
    image.onload = null;
    proof.dispose();
  } };
}

export function mountShelf(model: Object3D, player: RecordPlayer) {
  const hidden: Object3D[] = [];
  model.traverseVisible(object => {
    if (originalProps.test(object.name)) hidden.push(object);
  });
  const shelf = new Group();
  shelf.name = "Sleeve_folded_collection";
  const paper = new BoxGeometry(1,1,sleeveDepth);
  const pointer = new Vector2();
  const rack = catalogue.map((album,index) => {
    const cut = new Cut(index);
    const art = shelfProof(album,true);
    art.texture.colorSpace = SRGBColorSpace;
    const stock = jacket(index,art.texture,pointer,true);
    stock.card.uniforms.light.value = shelfLight;
    const card = new Mesh(paper,stock.card);
    card.name = album.title;
    card.raycast = () => null;
    card.scale.setScalar(cut.scale);
    shelf.add(card);
    return { cut, card, art, stock };
  });
  const shade = shelfShadows(rack.map(item => item.cut));
  shade.mesh.raycast = () => null;
  shelf.add(shade.mesh);

  function arrange() {
    const featured = player.current()?.index ?? 0;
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
    shade.dispose();
    paper.dispose();
  };
}
