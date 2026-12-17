/* POST /api/reviews — a customer writes a product review. */
const { endpoint, send, readBody, HttpError, str, PHONE_RE } = require("./_lib/http");
const { getDb, PRODUCTS } = require("./_lib/db");

module.exports = endpoint(["POST"], async (req, res) => {
  const b = await readBody(req);
  const pid = Number(b.pid);
  if (!PRODUCTS.some((p) => p.id === pid)) throw new HttpError(400, "Unknown product.");
  const name = str(b.name, 60), text = str(b.text, 2000);
  const rating = Math.round(Number(b.rating));
  if (!name) throw new HttpError(400, "Please enter your name.");
  if (text.length < 10) throw new HttpError(400, "Please write at least 10 characters.");
  if (!(rating >= 1 && rating <= 5)) throw new HttpError(400, "Please choose 1 to 5 stars.");
  const phone = PHONE_RE.test(str(b.phone)) ? str(b.phone) : "";
  const review = { name, text, rating, date: new Date().toISOString() };
  const db = await getDb();
  await db.collection("reviews").insertOne({ pid, ...review, phone });
  send(res, 201, { review });
});
