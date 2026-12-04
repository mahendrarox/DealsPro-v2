/** Issue #75 - Drop create form rules. Tests carry [#75 RD-NN]. */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createDrop, confirmDrop, editDrop, validateDrop, servesOptions, servingLabel, FULFILLMENT_MODES, ENABLED_FULFILLMENT_MODES } from "../../lib/drops/drop";

const ok = { restaurant: "Spice House", dishName: "Biryani Feast", description: "Family biryani", portion: "2 lb rice, 1 lb curry", dropType: "bundle", serves: "4" };

describe("Drop record", () => {
  it("[#75 RD-01] [#75 RD-05] a new Drop starts as an unpublished draft", () => {
    const d = createDrop(ok);
    assert.equal(d.status, "draft");
    assert.equal(d.restaurant, "Spice House");
  });
  it("[#75 RD-02] a Drop cannot be saved without dish name, description or portion", () => {
    for (const k of ["dishName", "description", "portion"] as const) {
      assert.ok(validateDrop({ ...ok, [k]: "  " })[k]);
      assert.throws(() => createDrop({ ...ok, [k]: "" }));
    }
  });
  it("[#75 RD-03] only Bundle with Serves 2,3,4,5,6+; Serves 1 never on a Bundle", () => {
    assert.deepEqual([...servesOptions("bundle")], ["2", "3", "4", "5", "6+"]);
    assert.deepEqual(servesOptions("non-bundle"), []);
    assert.ok(validateDrop({ ...ok, serves: "1" }).serves);
    assert.ok(validateDrop({ ...ok, serves: "" }).serves);
    assert.ok(validateDrop({ ...ok, dropType: "non-bundle", serves: "1" }).dropType);
  });
  it("[#75 RD-04] serving label reads Bundle · Serves N", () => {
    assert.equal(servingLabel({ dropType: "bundle", serves: "4" }), "Bundle · Serves 4");
    assert.equal(servingLabel({ dropType: "bundle", serves: "6+" }), "Bundle · Serves 6+");
  });
  it("[#75 RD-05] changing portion or serves after confirmation voids it; before does not", () => {
    const d = createDrop(ok);
    assert.equal(editDrop(d, { portion: "x" }).confirmationVoided, false);
    const c = confirmDrop(d);
    assert.equal(editDrop(c, { description: "new" }).restaurantConfirmed, true);
    assert.equal(editDrop(c, { portion: "bigger" }).restaurantConfirmed, false);
    assert.equal(editDrop(c, { serves: "6+" }).confirmationVoided, true);
  });
  it("[#75 RD-06] fulfillment_mode is an enum of pickup and dine-in, never delivery; pickup only at launch", () => {
    assert.deepEqual([...FULFILLMENT_MODES], ["pickup", "dine-in"]);
    assert.ok(!(FULFILLMENT_MODES as readonly string[]).includes("delivery"));
    assert.deepEqual([...ENABLED_FULFILLMENT_MODES], ["pickup"]);
    assert.equal(createDrop(ok).fulfillment_mode, "pickup");
  });
});
