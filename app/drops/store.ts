import type { Drop } from "../../lib/drops/drop";

export const DROPS_KEY = "hellodrop.drops.v1";

export function loadDrops(): Drop[] {
  try {
    const raw = JSON.parse(localStorage.getItem(DROPS_KEY) || "[]") as Drop[];
    return raw.map((d) => ({ ...d, rev: d.rev ?? 0 }));
  } catch { return []; }
}
function write(all: Drop[]): void { localStorage.setItem(DROPS_KEY, JSON.stringify(all)); }

/** Adds one new record to the freshest stored list, so another tab's drafts are never overwritten. */
export function addDrop(d: Drop): void { write([d, ...loadDrops().filter((x) => x.id !== d.id)]); }

export type SaveResult = { ok: true; drop: Drop } | { ok: false; current: Drop | null };

/**
 * Persists ONE record. `baseRev` is the revision the edit was made against;
 * if the stored record has moved on (e.g. confirmed in another tab) the edit
 * is rejected, not silently applied.
 */
export function saveDrop(next: Drop, baseRev: number): SaveResult {
  const all = loadDrops();
  const cur = all.find((x) => x.id === next.id) ?? null;
  if (!cur || cur.rev !== baseRev) return { ok: false, current: cur };
  const saved = { ...next, rev: baseRev + 1 };
  write(all.map((x) => (x.id === saved.id ? saved : x)));
  return { ok: true, drop: saved };
}
