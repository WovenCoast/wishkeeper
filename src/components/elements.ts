const ELEMENTS: Record<string, string> = {
  Pyro: "#e8643c",
  Hydro: "#3d8fe0",
  Anemo: "#4fb5a0",
  Electro: "#9a6ae0",
  Dendro: "#7aa63a",
  Cryo: "#6fb6d8",
  Geo: "#d3a03c",
};

/** The tint for a character's element, or a neutral one for the Traveler and unknown characters. */
export function elementColor(element?: string): string {
  return ELEMENTS[element ?? ""] ?? "#8a91a3";
}
