import type { Metadata } from "next";
import { Player } from "./Player";

export const metadata: Metadata = {
  title: "NULL_ · Folio 2026",
  description: "An ASCII roguelike deckbuilder. Chain functions, evade security protocols and replicate across the network.",
};

export default function NullGame() {
  return <Player />;
}
