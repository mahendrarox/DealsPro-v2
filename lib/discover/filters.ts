/** Pure filter logic for the Discover view (Issue #38). No I/O. */
import type { DiscoverEntry } from "./shortlist-file";

export const STATES = ["Texas"] as const;
export const METROS = ["Dallas-Fort Worth Metroplex"] as const;
export const SUB_CITIES = ["Frisco", "Prosper", "Plano"] as const;
/** The only sub-city the shortlist file covers today. */
export const DATA_SUB_CITY = "Frisco";

export const SEGMENTS = [
  { value: "family-hero-dish", label: "Family hero dish", enabled: true },
  { value: "healthier", label: "Healthier", enabled: false },
  { value: "delicious", label: "Delicious", enabled: false },
  { value: "value-focused", label: "Value-focused", enabled: false },
] as const;
export const CUISINE_OPTIONS = ["Indian", "Pizza", "Thai", "Mexican", "Chinese", "Other"] as const;
export const MERCHANT_TYPES = [
  { value: "Restaurant", enabled: true },
  { value: "Dessert", enabled: false },
  { value: "Flowers", enabled: false },
  { value: "Boutique", enabled: false },
  { value: "Service", enabled: false },
] as const;
export const RATING_CHIPS = [4.0, 4.2, 4.5] as const;
export const REVIEW_VOLUME_MIN = 100;

export interface Filters {
  state: string;
  metro: string;
  subCity: string;
  segment: string;
  cuisine: string; // "" = any
  merchantType: string;
  minRating: number | null;
  reviews100: boolean;
  takeoutOnly: boolean;
  excludeScouted: boolean;
}

export const DEFAULT_FILTERS: Filters = {
  state: "Texas",
  metro: "Dallas-Fort Worth Metroplex",
  subCity: DATA_SUB_CITY,
  segment: "family-hero-dish",
  cuisine: "",
  merchantType: "Restaurant",
  minRating: null,
  reviews100: false,
  takeoutOnly: false,
  excludeScouted: false,
};

export function areaLabel(f: Filters): string {
  return `${f.subCity}, ${f.metro}, ${f.state}`;
}

export function sameFilters(a: Filters, b: Filters): boolean {
  return (Object.keys(a) as (keyof Filters)[]).every((k) => a[k] === b[k]);
}

const num = (s: string) => Number(s.replace(/[^\d.]/g, ""));

/** Keeps the original rank order; `scouted` holds names scouted in earlier runs. */
export function applyFilters(
  entries: DiscoverEntry[],
  f: Filters,
  scouted: readonly string[] = [],
): DiscoverEntry[] {
  if (f.subCity !== DATA_SUB_CITY) return []; // no shortlist exists for this area yet
  return entries.filter((e) => {
    if (f.cuisine && e.cuisine !== f.cuisine) return false;
    if (f.minRating !== null && num(e.rating.text) < f.minRating) return false;
    if (f.reviews100 && num(e.reviews.text) < REVIEW_VOLUME_MIN) return false;
    if (f.takeoutOnly && e.takeoutFit !== "Yes") return false;
    if (f.excludeScouted && scouted.includes(e.name)) return false;
    return true;
  });
}
