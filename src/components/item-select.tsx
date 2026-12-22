"use client";

import "select2/dist/css/select2.css";
import { useEffect, useEffectEvent, useRef } from "react";
import type { Item } from "@/lib/types";
import { iconUrl } from "./ui";

const GROUPS = [
  { label: "5★ characters", rarity: 5, kind: "character" },
  { label: "4★ characters", rarity: 4, kind: "character" },
  { label: "5★ weapons", rarity: 5, kind: "weapon" },
  { label: "4★ weapons", rarity: 4, kind: "weapon" },
] as const;

/** Select2 needs jQuery, so both load only when a page shows this. Until then it's a plain select. */
async function loadSelect2() {
  const [{ default: $ }, { default: attach }] = await Promise.all([import("jquery"), import("select2")]);
  if (!$.fn.select2) (attach as unknown as (root: Window, jquery: JQueryStatic) => void)(window, $);
  return $;
}

export function ItemSelect({
  id,
  labelId,
  items,
  featured = [],
  placeholder = "Choose a character or weapon",
  value,
  onChange,
}: {
  id: string;
  labelId: string;
  items: Item[];
  /** Ids to list first, for the banner being pulled on. */
  featured?: string[];
  placeholder?: string;
  value: string;
  onChange: (itemId: string) => void;
}) {
  const ref = useRef<HTMLSelectElement>(null);
  const jquery = useRef<JQueryStatic>(null);
  const change = useEffectEvent(onChange);

  useEffect(() => {
    const select = ref.current!;
    let cancelled = false;

    // Select2 passes the option element along, though its types leave it out for the chosen value.
    function withPortrait({ text, element }: { text: string; element?: HTMLElement }) {
      if (!element?.dataset.icon) return text;
      const row = document.createElement("span");
      row.className = "item-option";
      const icon = document.createElement("img");
      // Set before src, or the browser fetches every portrait in the list at once.
      icon.loading = "lazy";
      icon.src = iconUrl(element.dataset.icon);
      icon.alt = "";
      icon.dataset.rarity = element.dataset.rarity;
      row.append(icon, text);
      return jquery.current!(row);
    }

    loadSelect2()
      .then(($) => {
        if (cancelled) return;
        jquery.current = $;
        $(select)
          .select2({
            theme: "wishkeeper",
            width: "100%",
            placeholder,
            allowClear: true,
            templateResult: withPortrait,
            templateSelection: withPortrait,
          })
          .on("change", () => change(select.value))
          .on("select2:open", () => {
            document.querySelector<HTMLInputElement>(".select2-container--open .select2-search__field")?.focus();
          });
        // Select2 names the box after its value alone, which drops the field's label.
        const box = select.parentElement!.querySelector(".select2-selection");
        box?.setAttribute("aria-labelledby", `${labelId} ${box.getAttribute("aria-labelledby") ?? ""}`.trim());
      })
      .catch((error) => console.warn("Select2 didn't load, so the plain select stays:", error));

    return () => {
      cancelled = true;
      jquery.current?.(select).off("change select2:open").select2("destroy");
      jquery.current = null;
    };
  }, [labelId, placeholder]);

  const boosted = featured.flatMap((id) => items.find((i) => i.id === id) ?? []);
  const groups = [
    ...(boosted.length > 0 ? [{ label: "On this banner", items: boosted }] : []),
    ...GROUPS.map((group) => ({
      label: group.label,
      items: items
        .filter((i) => i.rarity === group.rarity && i.kind === group.kind && !featured.includes(i.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    })),
  ];

  // Select2 doesn't notice when React sets the value.
  useEffect(() => {
    jquery.current?.(ref.current!).trigger("change.select2");
  }, [value]);

  return (
    <div>
      <select ref={ref} id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{placeholder}</option>
        {groups.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.items.map((i) => (
              <option key={i.id} value={i.id} data-icon={i.icon} data-rarity={i.rarity}>
                {i.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
