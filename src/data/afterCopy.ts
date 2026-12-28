import { heroContent } from "./content";

const words = heroContent.subtitle.split(" ");

export const afterCopy = {
  original: {
    pair: [words.slice(0, 5).join(" "), words.slice(5).join(" ")],
    spread: [words.slice(0, 4), words.slice(4, 7), words.slice(7)].map(row => row.join(" ")),
  },
  edit: {
    pair: ["I time scroll animations the way", "I used to cut gameplay montages."],
    spread: ["I time scroll animations", "the way I used to cut", "gameplay montages."],
  },
  omit: { pair: [], spread: [] },
};
