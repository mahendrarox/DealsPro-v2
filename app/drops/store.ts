import type { Drop } from "../../lib/drops/drop";

const KEY = "hellodrop.drops.v1";
export function loadDrops(): Drop[] {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]") as Drop[]; } catch { return []; }
}
export function saveDrops(d: Drop[]): void { localStorage.setItem(KEY, JSON.stringify(d)); }
