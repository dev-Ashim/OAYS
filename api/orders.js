/* POST /api/orders                      — place an order (prices are worked out here, not trusted from the browser)
   POST /api/orders {action:"lookup"}    — Track Order / My Orders: needs order ID + the mobile number on the order */
const { endpoint, send, readBody, HttpError, str, PHONE_RE, PIN_RE, EMAIL_RE } = require("./_lib/http");
const { getDb, getProducts, publicProducts, logStock, STORE } = require("./_lib/db");

const EXPRESS_FEE = 99; // same as the checkout page
const PAY = ["cod", "upi", "card"];
const SHIP = ["standard", "express"];

/* What a customer may see about their own order (no internal notes or payment bookkeeping). */
const PUBLIC_FIELDS = ["id", "date", "items", "subtotal", "discount", "coupon", "shipping", "codFee", "total", "ship", "pay", "phone", "address", "status", "stage", "cancelled", "cancelReason", "cancelledAt", "courier", "awb"];
const publicOrder = (o) => Object.fromEntries(PUBLIC_FIELDS.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

function cleanAddress(a = {}) {
  const addr = { name: str(a.name, 80), phone: str(a.phone, 10), line1: str(a.line1, 200), city: str(a.city, 60), state: str(a.state, 60), pin: str(a.pin, 6), email: str(a.email, 120) };
  if (!addr.name || !addr.line1 || !addr.city || !addr.state) throw new HttpError(400, "Please fill in the full delivery address.");
  if (!PHONE_RE.test(addr.phone)) throw new HttpError(400, "Please enter a valid 10-digit mobile number.");
  if (!PIN_RE.test(addr.pin)) throw new HttpError(400, "Please enter a valid 6-digit pincode.");
  if (addr.email && !EMAIL_RE.test(addr.email)) throw new HttpError(400, "Please enter a valid email address.");
  if (!addr.email) delete addr.email;
  return addr;
}

async function placeOrder(db, b) {
  // Cart lines: merge duplicates, whole numbers only
  const qtyById = new Map();
  for (const l of Array.isArray(b.items) ? b.items.slice(0, 20) : []) {
    const id = Number(l.id), qty = Math.floor(Number(l.qty));
    if (!(qty >= 1 && qty <= 50)) throw new HttpError(400, "Invalid quantity in cart.");
    qtyById.set(id, (qtyById.get(id) || 0) + qty);
  }
  if (!qtyById.size) throw new HttpError(400, "Your cart is empty.");
  const products = await getProducts(db);
  const lines = [...qtyById].map(([id, qty]) => {
    const p = products.find((x) => x.id === id);
    if (!p) throw new HttpError(400, "A product in your cart is no longer available.");
    return { p, qty };
  });

  const pay = PAY.includes(b.pay) ? b.pay : null, ship = SHIP.includes(b.ship) ? b.ship : null;
  if (!pay || !ship) throw new HttpError(400, "Please choose shipping and payment.");
  const address = cleanAddress(b.address);

  // Totals — same rules as the cart page
  const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
  const code = str(b.coupon, 30).toUpperCase();
  const c = STORE.coupons[code];
  let discount = 0;
  // Note: customer login is still the demo OTP, so "login only" coupons trust the browser's word.
  if (c && !(c.loginOnly && !b.loggedIn) && !(c.min && subtotal < c.min)) {
    discount = c.type === "percent" ? Math.round((subtotal * c.value) / 100) : c.value;
  }
  const stdShipping = subtotal - discount >= STORE.freeShippingAbove ? 0 : STORE.shippingFee;
  const shipping = ship === "express" ? EXPRESS_FEE : stdShipping;
  const codFee = pay === "cod" ? STORE.codFee : 0;

  // Take the stock. Each product only goes down if enough is left; undo everything if one fails.
  const taken = [];
  for (const l of lines) {
    const r = await db.collection("products").updateOne({ _id: l.p.id, stock: { $gte: l.qty } }, { $inc: { stock: -l.qty } });
    if (!r.modifiedCount) {
      await Promise.all(taken.map((t) => db.collection("products").updateOne({ _id: t.p.id }, { $inc: { stock: t.qty } })));
      const now = (await getProducts(db)).find((x) => x.id === l.p.id);
      throw Object.assign(new HttpError(409, now.stock ? `Only ${now.stock} left of ${l.p.name}. Please reduce the quantity.` : `${l.p.name} is out of stock.`), { products: true });
    }
    taken.push(l);
  }

  const date = new Date().toISOString();
  const order = {
    date,
    items: lines.map((l) => ({ id: l.p.id, name: l.p.name, price: l.p.price, qty: l.qty, img: l.p.img })),
    subtotal, discount, coupon: discount ? code : "", shipping, codFee, total: subtotal - discount + shipping + codFee,
    address, ship, pay, phone: address.phone, status: pay === "cod" ? "Confirmed" : "Paid",
    stage: 1, history: [{ label: "Order Placed", date }, { label: "Confirmed", date }]
  };
  // Order ID like before (OAYS + 8 digits); retry on the rare clash
  for (let i = 0; ; i++) {
    order.id = "OAYS" + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 100)).padStart(2, "0");
    try { await db.collection("orders").insertOne({ _id: order.id, ...order }); break; }
    catch (e) {
      if (e.code !== 11000 || i > 4) {
        await Promise.all(taken.map((t) => db.collection("products").updateOne({ _id: t.p.id }, { $inc: { stock: t.qty } })));
        throw e;
      }
    }
  }
  const after = await getProducts(db);
  await logStock(db, lines.map((l) => ({ id: l.p.id, name: l.p.name, change: -l.qty, after: after.find((x) => x.id === l.p.id).stock, reason: "Order #" + order.id })));
  return { order: publicOrder(order), products: publicProducts(after) };
}

async function lookup(db, b) {
  const wanted = (Array.isArray(b.orders) ? b.orders : []).slice(0, 50)
    .map((x) => ({ id: str(x.id, 30).toUpperCase(), phone: str(x.phone, 10) }))
    .filter((x) => x.id && PHONE_RE.test(x.phone));
  if (!wanted.length) return { orders: [] };
  const docs = await db.collection("orders").find({ $or: wanted.map((w) => ({ _id: w.id, phone: w.phone })) }).sort({ date: -1 }).toArray();
  return { orders: docs.filter((o) => !o.demo).map(publicOrder) };
}

module.exports = endpoint(["POST"], async (req, res) => {
  const b = await readBody(req);
  const db = await getDb();
  if (b.action === "lookup") return send(res, 200, await lookup(db, b));
  try {
    send(res, 201, await placeOrder(db, b));
  } catch (e) {
    // Out of stock: also send fresh stock so the cart can update itself
    if (e.products) return send(res, e.status, { error: e.message, products: publicProducts(await getProducts(db)) });
    throw e;
  }
});
