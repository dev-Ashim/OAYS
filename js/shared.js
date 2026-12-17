/* ============================================================
   Shared by the storefront (app.js) and the admin panel (admin.js).
   Orders, stock, prices, reviews and messages live in MongoDB and are
   reached through the /api functions. Only things that belong to one
   visitor's device stay in localStorage: cart, wishlist, the demo
   customer login, saved addresses and "orders placed on this device".
   ============================================================ */
const OAYS = (() => {
  "use strict";
  const db = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem("oays_" + k)) ?? d; } catch { return d; } },
    set: (k, v) => localStorage.setItem("oays_" + k, JSON.stringify(v))
  };

  /* ---------- API calls ---------- */
  const TOKEN_KEY = "oays_admin_token";
  const adminToken = {
    get: () => sessionStorage.getItem(TOKEN_KEY),
    set: (t) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY))
  };

  /* api("orders", { body }) -> POST /api/orders. Throws an Error with a readable message. */
  async function api(name, { method, body, admin = false } = {}) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (admin && adminToken.get()) headers.Authorization = "Bearer " + adminToken.get();
    let res;
    try {
      res = await fetch("/api/" + name, { method: method || (body === undefined ? "GET" : "POST"), headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
    } catch {
      throw Object.assign(new Error("Can't reach the server. Please check your internet connection and try again."), { status: 0 });
    }
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok) throw Object.assign(new Error(data?.error || `Server error (${res.status}). Please try again.`), { status: res.status, data });
    return data;
  }

  /* ---------- Order stages ---------- */
  const STAGES = ["Order Placed", "Confirmed", "Packed", "Shipped", "Out for Delivery", "Delivered"];
  function orderStage(o) {
    if (o.cancelled) return { idx: -1, label: "Cancelled" };
    if (Number.isInteger(o.stage)) return { idx: o.stage, label: STAGES[o.stage] };
    // Older orders without a stage: time-based demo progression.
    const hrs = (Date.now() - new Date(o.date)) / 36e5;
    const idx = hrs < 12 ? 1 : hrs < 24 ? 2 : hrs < 72 ? 3 : hrs < 120 ? 4 : 5;
    return { idx, label: STAGES[idx] };
  }

  /* ---------- Products: live stock / price / MRP from the server ---------- */
  function applyProductEdits(list) {
    const live = new Map((list || []).map((x) => [x.id, x]));
    PRODUCTS.forEach((p) => {
      if (p._base === undefined) p._base = { stock: p.stock, price: p.price, mrp: p.mrp };
      const e = live.get(p.id);
      Object.assign(p, p._base, e ? { stock: e.stock, price: e.price, mrp: e.mrp } : {});
    });
  }

  return { db, api, adminToken, STAGES, orderStage, applyProductEdits };
})();
