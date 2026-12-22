import { useState } from "react";

/**
 * Like useState for a tab, but reopens on the last one used in this browser.
 * Only for components the shell renders after loading, since it reads storage on first render.
 */
export function useRememberedTab<T extends string>(name: string, options: readonly { id: T }[]) {
  const key = `tab:${name}`;
  const [tab, setTab] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      return options.find((o) => o.id === saved)?.id ?? options[0].id;
    } catch {
      return options[0].id;
    }
  });

  function changeTab(id: T) {
    setTab(id);
    try {
      localStorage.setItem(key, id);
    } catch {
      // Storage can be blocked. The tab still changes, it just won't be remembered.
    }
  }

  return [tab, changeTab] as const;
}
