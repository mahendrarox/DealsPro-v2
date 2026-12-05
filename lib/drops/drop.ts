/** Issue #75 - Drop record, create-form rules (UC-011-013, UC-020, UC-205, UC-206, UC-704). */

/** UC-704: pickup and dine-in only. Delivery is never a value. */
export const FULFILLMENT_MODES = ["pickup", "dine-in"] as const;
export type FulfillmentMode = (typeof FULFILLMENT_MODES)[number];
/** Only pickup is enabled at launch. */
export const ENABLED_FULFILLMENT_MODES: readonly FulfillmentMode[] = ["pickup"];

/** UC-700: launch is Bundle-only (Non-bundle returns with UC-702). */
export const DROP_TYPES = ["bundle"] as const;
export type DropType = (typeof DROP_TYPES)[number];
export const BUNDLE_SERVES = ["2", "3", "4", "5", "6+"] as const;
export type Serves = (typeof BUNDLE_SERVES)[number];

export type Drop = {
  id: string;
  restaurant: string;
  dishName: string;
  description: string;
  portion: string;
  dropType: DropType;
  serves: Serves;
  fulfillment_mode: FulfillmentMode;
  status: "draft"; // UC-020: unpublished. Publishing is out of scope (Marshall).
  restaurantConfirmed: boolean;
  confirmationVoided: boolean;
  /** Per-record revision; bumped on every save so a stale tab's edit is detected. */
  rev: number;
};

export type DropInput = {
  restaurant: string;
  dishName: string;
  description: string;
  portion: string;
  dropType: string;
  serves: string;
};

export function servesOptions(dropType: string): readonly Serves[] {
  return dropType === "bundle" ? BUNDLE_SERVES : [];
}

/** UC-206: "Bundle · Serves 4" / "Bundle · Serves 6+". */
export function servingLabel(d: Pick<Drop, "dropType" | "serves">): string {
  return `Bundle · Serves ${d.serves}`;
}

/** Returns field -> message; empty when the input may be saved. */
export function validateDrop(i: DropInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (!i.restaurant.trim()) e.restaurant = "Restaurant is required";
  if (!i.dishName.trim()) e.dishName = "Dish name is required";
  if (!i.description.trim()) e.description = "Description is required";
  if (!i.portion.trim()) e.portion = "Exact portion is required";
  if (!(DROP_TYPES as readonly string[]).includes(i.dropType)) e.dropType = "Choose Bundle";
  else if (!servesOptions(i.dropType).includes(i.serves as Serves)) e.serves = "Choose how many it serves";
  return e;
}

let counter = 0;
/** UC-011 + UC-020: a new Drop always starts as an unpublished draft. */
export function createDrop(i: DropInput): Drop {
  const errors = validateDrop(i);
  if (Object.keys(errors).length) throw new Error(Object.values(errors).join("; "));
  counter += 1;
  return {
    id: `${Date.now().toString(36)}${counter}`,
    restaurant: i.restaurant.trim(),
    dishName: i.dishName.trim(),
    description: i.description.trim(),
    portion: i.portion.trim(),
    dropType: i.dropType as DropType,
    serves: i.serves as Serves,
    fulfillment_mode: "pickup",
    status: "draft",
    restaurantConfirmed: false,
    confirmationVoided: false,
    rev: 0,
  };
}

/** UC-013: a portion/serves change after restaurant confirmation voids the confirmation. */
export function editDrop(d: Drop, patch: Partial<Pick<Drop, "portion" | "serves" | "dishName" | "description">>): Drop {
  const next = { ...d, ...patch };
  const material = (patch.portion !== undefined && patch.portion !== d.portion) ||
    (patch.serves !== undefined && patch.serves !== d.serves);
  if (material && d.restaurantConfirmed) {
    next.restaurantConfirmed = false;
    next.confirmationVoided = true;
  }
  return next;
}

export function confirmDrop(d: Drop): Drop {
  return { ...d, restaurantConfirmed: true, confirmationVoided: false };
}
