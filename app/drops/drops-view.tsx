"use client";
import { useEffect, useState, type CSSProperties } from "react";
import { BUNDLE_SERVES, confirmDrop, createDrop, editDrop, validateDrop, type Drop } from "../../lib/drops/drop";
import { DropCard, DropReview } from "./drop-views";
import { addDrop, DROPS_KEY, loadDrops, saveDrop } from "./store";

const field: CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", minHeight: 44, fontSize: 16, padding: 8, marginBottom: 8, fontFamily: "inherit" };
const btn: CSSProperties = { minHeight: 44, minWidth: 44, padding: "0 14px", fontSize: 15, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", marginRight: 8, marginBottom: 8 };
const blank = { restaurant: "", dishName: "", description: "", portion: "", dropType: "bundle", serves: "" };

export function DropsView() {
  const [drops, setDrops] = useState<Drop[]>([]);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [portionDraft, setPortionDraft] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    setDrops(loadDrops());
    const onStorage = (e: StorageEvent) => { if (e.key === DROPS_KEY) setDrops(loadDrops()); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  function save() {
    const errs = validateDrop(form);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const d = createDrop(form);
    addDrop(d);
    setDrops(loadDrops());
    select(d.id);
    setForm(blank);
  }
  /** Persist one record against the revision this tab last saw; on conflict, show what is stored instead. */
  function update(d: Drop, base: Drop) {
    const r = saveDrop(d, base.rev);
    setDrops(loadDrops());
    if (r.ok) { setNotice(""); return true; }
    setPortionDraft(null);
    setNotice("This Drop was changed in another tab. Your edit was not applied; the latest version is shown.");
    return false;
  }
  const select = (id: string) => { setSelected(id); setPortionDraft(null); setNotice(""); };
  const sel = drops.find((d) => d.id === selected);

  return (
    <div>
      <form data-testid="drop-form" noValidate onSubmit={(e) => { e.preventDefault(); save(); }} style={{ background: "#fff", border: "1px solid #ddd", borderRadius: 12, padding: 16, marginBottom: 16 }}>
        <h1 style={{ fontSize: 22, margin: "0 0 12px" }}>New Drop</h1>
        <label>Restaurant<input data-testid="f-restaurant" style={field} value={form.restaurant} onChange={set("restaurant")} /></label>
        <label>Dish name<input data-testid="f-dish" style={field} value={form.dishName} onChange={set("dishName")} /></label>
        <label>Description<textarea data-testid="f-description" style={field} value={form.description} onChange={set("description")} /></label>
        <label>Exact portion<input data-testid="f-portion" style={field} value={form.portion} onChange={set("portion")} /></label>
        <label>Drop type
          <select data-testid="f-type" style={field} value={form.dropType} onChange={set("dropType")}>
            <option value="bundle">Bundle</option>
          </select>
        </label>
        <label>Serves
          <select data-testid="f-serves" style={field} value={form.serves} onChange={set("serves")}>
            <option value="">Choose…</option>
            {BUNDLE_SERVES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        {Object.entries(errors).map(([k, m]) => <div key={k} data-testid="form-error" role="alert" style={{ color: "#b00020" }}>{m}</div>)}
        <button type="submit" data-testid="save-draft" style={btn}>Save draft</button>
      </form>
      <div data-testid="drop-list">
        {drops.map((d) => (
          <div key={d.id}>
            <DropCard drop={d} />
            <button type="button" data-testid="open-review" style={btn} onClick={() => select(d.id)}>Review</button>
            <a data-testid="open-customer" href={`/d/${d.id}`} style={{ ...btn, display: "inline-flex", alignItems: "center", color: "#111" }}>Customer page</a>
          </div>
        ))}
      </div>
      {sel && (() => {
        const portion = portionDraft ?? sel.portion;
        const portionError = portion.trim() ? "" : "Exact portion is required";
        return (
          <div>
            <DropReview drop={sel} />
            {notice && <div data-testid="conflict-notice" role="alert" style={{ color: "#b00020" }}>{notice}</div>}
            <button type="button" data-testid="confirm" style={btn} onClick={() => {
              if (portionError) return;
              if (Object.keys(validateDrop(sel)).length) return;
              update(confirmDrop(sel), sel);
            }}>Mark restaurant confirmed</button>
            <label>Edit portion<input data-testid="e-portion" style={field} value={portion} onChange={(e) => {
              const v = e.target.value;
              setPortionDraft(v);
              if (!v.trim()) return; // incomplete edit stays in form state only
              if (update(editDrop(sel, { portion: v }), sel)) setPortionDraft(null);
            }} /></label>
            {portionError && <div data-testid="portion-error" role="alert" style={{ color: "#b00020" }}>{portionError}</div>}
            <label>Edit serves
              <select data-testid="e-serves" style={field} value={sel.serves} onChange={(e) => update(editDrop(sel, { serves: e.target.value as Drop["serves"] }), sel)}>
                {BUNDLE_SERVES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </div>
        );
      })()}
    </div>
  );
}
