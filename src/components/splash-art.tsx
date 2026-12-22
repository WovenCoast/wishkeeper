"use client";

import Image from "next/image";
import { useState } from "react";
import type { Item } from "@/lib/types";
import { iconUrl } from "./ui";

/**
 * The full wish artwork, resized by the server because the originals are close to a megabyte.
 * Fills whatever positioned box `className` describes.
 */
export function SplashArt({
  item,
  className,
  sizes,
  eager = false,
}: {
  item: Item;
  className: string;
  /** How wide the artwork is drawn, not the box it's cropped to. */
  sizes: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  if (failed === item.icon) return null;
  const character = item.kind === "character";
  const icon = character
    ? item.icon.replace("UI_AvatarIcon_", "UI_Gacha_AvatarImg_")
    : item.icon.replace("UI_EquipIcon_", "UI_Gacha_EquipIcon_");
  return (
    <span className={className} data-kind={item.kind} aria-hidden>
      <Image
        key={icon}
        src={iconUrl(icon)}
        alt=""
        width={character ? 2048 : 512}
        height={1024}
        sizes={sizes}
        loading={eager ? "eager" : "lazy"}
        onError={() => setFailed(item.icon)}
      />
    </span>
  );
}
