/* ============================================================
   Shared by the storefront (app.js) and the admin panel (admin.js).
   Orders, stock edits and the stock log live in localStorage, so the
   admin panel sees the orders placed on the store in the SAME browser.
   For real customers on other devices, move these into a server/database.
   ============================================================ */
const OAYS = (() => {
  "use strict";
  const db = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem("oays_" + k)) ?? d; } catch { return d; } },
    set: (k, v) => localStorage.setItem("oays_" + k, JSON.stringify(v))
  };

  /* ---------- Order stages ---------- */
  const STAGES = ["Order Placed", "Confirmed", "Packed", "Shipped", "Out for Delivery", "Delivered"];
  function orderStage(o) {
    if (o.cancelled) return { idx: -1, label: "Cancelled" };
    if (Number.isInteger(o.stage)) return { idx: o.stage, label: STAGES[o.stage] };
    // Older orders (placed before the admin panel existed): time-based demo progression.
    const hrs = (Date.now() - new Date(o.date)) / 36e5;
    const idx = hrs < 12 ? 1 : hrs < 24 ? 2 : hrs < 72 ? 3 : hrs < 120 ? 4 : 5;
    return { idx, label: STAGES[idx] };
  }

  const getOrders = () => db.get("orders", []);
  const saveOrders = (list) => db.set("orders", list);

  /* ---------- Products: admin edits to stock / price / MRP ---------- */
  const getEdits = () => db.get("product_edits", {});
  function applyProductEdits() {
    const edits = getEdits();
    PRODUCTS.forEach((p) => {
      if (p._base === undefined) p._base = { stock: p.stock, price: p.price, mrp: p.mrp };
      Object.assign(p, p._base, edits[p.id] || {});
    });
  }
  function saveProductEdit(id, patch) {
    const edits = getEdits();
    edits[id] = { ...(edits[id] || {}), ...patch };
    db.set("product_edits", edits);
    applyProductEdits();
  }

  /* Change stock by `delta` and write a line to the stock log. Never goes below 0. */
  function adjustStock(id, delta, reason) {
    const p = PRODUCTS.find((x) => x.id === Number(id));
    if (!p || !delta) return;
    const after = Math.max(0, p.stock + delta);
    saveProductEdit(p.id, { stock: after });
    const log = db.get("stock_log", []);
    log.unshift({ date: new Date().toISOString(), id: p.id, name: p.name, change: delta, after, reason });
    db.set("stock_log", log.slice(0, 500));
  }

  applyProductEdits();
  return { db, STAGES, orderStage, getOrders, saveOrders, applyProductEdits, saveProductEdit, adjustStock };
})();
