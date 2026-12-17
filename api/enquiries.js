/* POST /api/enquiries — the Contact Us form. Shown in the admin panel under Messages. */
const { endpoint, send, readBody, HttpError, str, PHONE_RE, EMAIL_RE } = require("./_lib/http");
const { getDb } = require("./_lib/db");

module.exports = endpoint(["POST"], async (req, res) => {
  const b = await readBody(req);
  const m = { name: str(b.name, 80), phone: str(b.phone, 10), email: str(b.email, 120), subject: str(b.subject, 80), msg: str(b.msg, 4000) };
  if (!m.name) throw new HttpError(400, "Please enter your name.");
  if (!PHONE_RE.test(m.phone)) throw new HttpError(400, "Please enter a valid 10-digit mobile number.");
  if (m.email && !EMAIL_RE.test(m.email)) throw new HttpError(400, "Please enter a valid email address.");
  if (!m.msg) throw new HttpError(400, "Please write a message.");
  const db = await getDb();
  await db.collection("enquiries").insertOne({ ...m, date: new Date().toISOString() });
  send(res, 201, { ok: true });
});
