export const concepts = ["Signal", "Postcard", "Side B"] as const;
export type Concept = typeof concepts[number];
export const slug = (name: Concept) => name.toLowerCase().replace(" ", "-");
export const readConcept = (hash: string) => concepts.find(c => hash === "#" + slug(c)) ?? concepts[0];
export const changeEvent = "folio:footer";
