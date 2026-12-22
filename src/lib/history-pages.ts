/** Records on each page of the in-game wish history. */
export const HISTORY_PAGE = 5;

/** The page that starts after this many pulls, or undefined partway through one. */
export function pageAfter(pulls: number): number | undefined {
  return pulls % HISTORY_PAGE === 0 ? pulls / HISTORY_PAGE + 1 : undefined;
}
