/* Admin API. Everything except "login" needs a valid admin session token.
   GET  /api/admin?action=data     — orders, stock, stock log, messages, settings
   GET  /api/admin?action=backup   — full backup (same format as the old browser backup)
   POST /api/admin {action, ...}   — login, order updates, stock, prices, settings, password, sample data, restore */
const { ObjectId } = require("mongodb");
const { endpoint, send, query, readBody, HttpError, str } = require("./_lib/http");
const { getDb, getProducts, publicProducts, logStock, STAGES, orderStage, clean, PRODUCTS } = require("./_lib/db");
const { requireAdmin, login, changePassword } = require("./_lib/auth");

/* ---------- Everything the admin panel shows ---------- */
async function snapshot(db) {
  const [orders, products, stockLog, stockLogTotal, enquiries, store] = await Promise.all([
    db.collection("orders").find().sort({ date: -1 }).toArray(),
    getProducts(db),
    db.collection("stock_log").find({}, { projection: { _id: 0 } }).sort({ date: -1 }).limit(100).toArray(),
    db.collection("stock_log").countDocuments(),
    db.collection("enquiries").find().sort({ date: -1 }).limit(500).toArray(),
    db.collection("settings").findOne({ _id: "store" })
  ]);
  return {
    orders: orders.map(clean),
    products: publicProducts(products),
    stockLog, stockLogTotal,
    enquiries: enquiries.map(({ _id, ...m }) => ({ id: String(_id), ...m })),
    settings: { lowStock: store?.lowStock ?? 10 }
  };
}

/* ---------- Orders ---------- */
async function editOrder(db, id, fn) {
  const o = await db.collection("orders").findOne({ _id: str(id, 40) });
  if (!o) throw new HttpError(404, "Order not found.");
  if (!Number.isInteger(o.stage) && !o.cancelled) o.stage = orderStage(o).idx; // freeze legacy time-based stage
  o.history = o.history || [{ label: "Order Placed", date: o.date }];
  await fn(o);
  await db.collection("orders").replaceOne({ _id: o._id }, o);
  return o;
}
function setStage(o, stage, note) {
  if (!(Number.isInteger(stage) && stage >= 0 && stage < STAGES.length)) throw new HttpError(400, "Invalid status.");
  if (stage === o.stage && !note) return;
  o.stage = stage;
  if (stage === 5 && o.pay === "cod") o.codCollected = true;
  o.history.push({ label: STAGES[stage], date: new Date().toISOString(), ...(note ? { note } : {}) });
}
const notCancelled = (o) => { if (o.cancelled) throw new HttpError(400, "This order is cancelled."); };

/* Stock ± delta, never below 0, with a line in the stock log. */
async function adjustStock(db, id, delta, reason) {
  const p = PRODUCTS.find((x) => x.id === Number(id));
  if (!p) throw new HttpError(400, "Unknown product.");
  delta = Math.trunc(Number(delta));
  if (!delta || Math.abs(delta) > 100000) throw new HttpError(400, "Enter a quantity, e.g. 50 or -5.");
  const doc = await db.collection("products").findOneAndUpdate(
    { _id: p.id },
    [{ $set: { stock: { $max: [0, { $add: [{ $ifNull: ["$stock", p.stock] }, delta] }] } } }],
    { returnDocument: "after", upsert: true }
  );
  await logStock(db, [{ id: p.id, name: p.name, change: delta, after: doc.stock, reason: str(reason, 80) || "Adjustment" }]);
}

/* ---------- Backup / restore (same shape as the old localStorage backup) ---------- */
async function backup(db) {
  const [orders, products, stockLog, enquiries, reviews, store] = await Promise.all([
    db.collection("orders").find().sort({ date: -1 }).toArray(),
    getProducts(db),
    db.collection("stock_log").find({}, { projection: { _id: 0 } }).sort({ date: -1 }).toArray(),
    db.collection("enquiries").find({}, { projection: { _id: 0 } }).sort({ date: -1 }).toArray(),
    db.collection("reviews").find({}, { projection: { _id: 0 } }).sort({ date: -1 }).toArray(),
    db.collection("settings").findOne({ _id: "store" })
  ]);
  const reviewMap = {};
  reviews.forEach(({ pid, ...r }) => (reviewMap[pid] = reviewMap[pid] || []).push(r));
  return {
    orders: orders.map(clean),
    product_edits: Object.fromEntries(products.map((p) => [p.id, { stock: p.stock, price: p.price, mrp: p.mrp }])),
    stock_log: stockLog,
    enquiries,
    reviews: reviewMap,
    admin_settings: { lowStock: store?.lowStock ?? 10 }
  };
}

async function replaceAll(db, name, docs) {
  await db.collection(name).deleteMany({});
  if (docs.length) await db.collection(name).insertMany(docs);
}

async function restore(db, data) {
  if (!data || typeof data !== "object") throw new HttpError(400, "That file isn't an OAYS backup.");
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : null);
  const orders = arr(data.orders);
  if (orders) {
    if (orders.some((o) => !o.id || !o.date || !Array.isArray(o.items))) throw new HttpError(400, "The backup's orders look damaged.");
    const ids = new Set();
    await replaceAll(db, "orders", orders.filter((o) => !ids.has(o.id) && ids.add(o.id)).map(({ _id, ...o }) => ({ _id: String(o.id), ...o })));
  }
  if (data.product_edits && typeof data.product_edits === "object") {
    await db.collection("products").bulkWrite(PRODUCTS.map((p) => {
      const e = data.product_edits[p.id] || {};
      const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);
      return { replaceOne: { filter: { _id: p.id }, replacement: { stock: num(e.stock, p.stock), price: num(e.price, p.price), mrp: num(e.mrp, p.mrp) }, upsert: true } };
    }));
  }
  const log = arr(data.stock_log);
  if (log) await replaceAll(db, "stock_log", log.map(({ _id, ...l }) => l));
  const msgs = arr(data.enquiries);
  if (msgs) await replaceAll(db, "enquiries", msgs.map(({ _id, id, ...m }) => m));
  if (data.reviews && typeof data.reviews === "object") {
    await replaceAll(db, "reviews", Object.entries(data.reviews).flatMap(([pid, list]) =>
      (Array.isArray(list) ? list : []).map(({ _id, ...r }) => ({ pid: Number(pid), ...r }))));
  }
  if (data.admin_settings && Number.isFinite(Number(data.admin_settings.lowStock))) {
    await db.collection("settings").updateOne({ _id: "store" }, { $set: { lowStock: Math.max(0, Math.trunc(data.admin_settings.lowStock)) } }, { upsert: true });
  }
}

/* ---------- Actions ---------- */
const ACTIONS = {
  "order-update": (db, b) => editOrder(db, b.id, (o) => {
    notCancelled(o);
    o.courier = str(b.courier, 100);
    o.awb = str(b.awb, 100);
    setStage(o, Number(b.stage), str(b.note, 300));
  }),
  "order-advance": (db, b) => editOrder(db, b.id, (o) => {
    notCancelled(o);
    if (o.stage >= 5) throw new HttpError(400, "This order is already delivered.");
    setStage(o, o.stage + 1);
  }),
  "order-collect": (db, b) => editOrder(db, b.id, (o) => {
    o.codCollected = true;
    o.history.push({ label: "COD cash received", date: new Date().toISOString() });
  }),
  "order-cancel": (db, b) => editOrder(db, b.id, async (o) => {
    notCancelled(o);
    if (o.stage >= 3) throw new HttpError(400, "This order has already been shipped and can't be cancelled here.");
    o.cancelled = true;
    o.cancelReason = str(b.reason, 300);
    o.cancelledAt = new Date().toISOString();
    o.history.push({ label: "Cancelled", date: o.cancelledAt, ...(o.cancelReason ? { note: o.cancelReason } : {}) });
    if (!o.demo) for (const i of o.items) await adjustStock(db, i.id, i.qty, "Cancelled #" + o.id);
  }),
  "order-refund": (db, b) => editOrder(db, b.id, (o) => {
    o.refunded = true;
    o.history.push({ label: "Refunded", date: new Date().toISOString() });
  }),

  "stock-adjust": (db, b) => adjustStock(db, b.id, b.delta, b.reason),
  "price-save": async (db, b) => {
    const p = PRODUCTS.find((x) => x.id === Number(b.id));
    const price = Number(b.price), mrp = Number(b.mrp);
    if (!p) throw new HttpError(400, "Unknown product.");
    if (!(price > 0) || !(mrp > 0)) throw new HttpError(400, "Enter a valid price and MRP.");
    if (mrp < price) throw new HttpError(400, "MRP can't be lower than the price.");
    await db.collection("products").updateOne({ _id: p.id }, { $set: { price, mrp } }, { upsert: true });
  },
  "products-reset": (db) => db.collection("products").bulkWrite(PRODUCTS.map((p) => ({
    replaceOne: { filter: { _id: p.id }, replacement: { stock: p.stock, price: p.price, mrp: p.mrp }, upsert: true }
  }))),

  "settings-save": (db, b) => db.collection("settings").updateOne(
    { _id: "store" }, { $set: { lowStock: Math.max(0, Math.trunc(Number(b.lowStock)) || 0) } }, { upsert: true }),

  "message-delete": async (db, b) => {
    if (!ObjectId.isValid(b.id)) throw new HttpError(400, "Unknown message.");
    await db.collection("enquiries").deleteOne({ _id: new ObjectId(String(b.id)) });
  },

  // Sample orders are generated in the browser (they need the product list) and tagged demo: true.
  "demo-load": async (db, b) => {
    const list = (Array.isArray(b.orders) ? b.orders : []).slice(0, 200)
      .filter((o) => o && /^DEMO/.test(o.id) && o.date && Array.isArray(o.items))
      .map(({ _id, ...o }) => ({ _id: String(o.id), ...o, demo: true }));
    await db.collection("orders").deleteMany({ demo: true });
    if (list.length) await db.collection("orders").insertMany(list);
  },
  "demo-clear": (db) => db.collection("orders").deleteMany({ demo: true }),

  restore: (db, b) => restore(db, b.data)
};

module.exports = endpoint(["GET", "POST"], async (req, res) => {
  const db = await getDb();

  if (req.method === "GET") {
    await requireAdmin(req, db);
    const action = query(req).get("action");
    if (action === "data") return send(res, 200, await snapshot(db));
    if (action === "backup") return send(res, 200, { app: "oays", date: new Date().toISOString(), data: await backup(db) });
    throw new HttpError(400, "Unknown action.");
  }

  const b = await readBody(req);
  if (b.action === "login") return send(res, 200, { token: await login(req, db, b.password) });

  await requireAdmin(req, db);
  if (b.action === "password") return send(res, 200, { token: await changePassword(db, b.pass) });
  const fn = ACTIONS[b.action];
  if (!fn) throw new HttpError(400, "Unknown action.");
  await fn(db, b);
  send(res, 200, await snapshot(db));
});
