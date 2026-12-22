import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Wishkeeper",
    short_name: "Wishkeeper",
    description: "Track your Genshin Impact wishes, pity and 50/50s.",
    start_url: "/",
    display: "standalone",
    background_color: "#171b26",
    theme_color: "#171b26",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
