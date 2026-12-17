/* Admin login: password check, signed session tokens, and a simple lockout
   after too many wrong passwords. No extra packages needed (Node crypto). */
const crypto = require("crypto");
const { HttpError } = require("./http");

const SESSION_HOURS = 12;
const MAX_FAILS = 8;          // wrong passwords allowed per IP...
const FAIL_WINDOW_MIN = 15;   // ...in this many minutes

function secret() {
  const s = process.env.ADMIN_SECRET;
  if (!s || s.length < 32) throw new HttpError(500, "ADMIN_SECRET is not set (needs a random string of at least 32 characters). Add it in Vercel → Settings → Environment Variables.");
  return s;
}
const hmac = (data) => crypto.createHmac("sha256", secret()).update(data).digest("base64url");
const sameText = (a, b) => {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

function makeToken() {
  const now = Date.now();
  const body = Buffer.from(JSON.stringify({ iat: now, exp: now + SESSION_HOURS * 36e5 })).toString("base64url");
  return body + "." + hmac(body);
}

function readToken(token) {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig || !sameText(sig, hmac(body))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return p.exp > Date.now() ? p : null;
  } catch { return null; }
}

/* Throws 401 unless the request carries a valid, current admin session. */
async function requireAdmin(req, db) {
  const p = readToken(String(req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
  if (!p) throw new HttpError(401, "Please sign in again.");
  const s = await db.collection("settings").findOne({ _id: "admin" });
  if (s?.passChangedAt && p.iat < s.passChangedAt) throw new HttpError(401, "Password was changed. Please sign in again.");
  return p;
}

/* Passwords set from the admin panel are stored as a salted scrypt hash. */
function hashPassword(pass) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `scrypt$${salt}$${crypto.scryptSync(pass, salt, 32).toString("hex")}`;
}
function checkHash(pass, stored) {
  const [, salt, hash] = String(stored).split("$");
  if (!salt || !hash) return false;
  return crypto.timingSafeEqual(crypto.scryptSync(pass, salt, 32), Buffer.from(hash, "hex"));
}

const clientIp = (req) => String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();

async function login(req, db, password) {
  const ip = clientIp(req);
  const attempts = db.collection("login_attempts");
  const since = new Date(Date.now() - FAIL_WINDOW_MIN * 6e4);
  if ((await attempts.countDocuments({ ip, at: { $gte: since } })) >= MAX_FAILS) {
    throw new HttpError(429, `Too many wrong passwords. Try again in ${FAIL_WINDOW_MIN} minutes.`);
  }
  const s = await db.collection("settings").findOne({ _id: "admin" });
  let ok;
  if (s?.passHash) ok = checkHash(String(password || ""), s.passHash);
  else {
    const envPass = process.env.ADMIN_PASSWORD;
    if (!envPass) throw new HttpError(500, "ADMIN_PASSWORD is not set. Add it in Vercel → Settings → Environment Variables.");
    ok = sameText(password || "", envPass);
  }
  if (!ok) {
    await attempts.insertOne({ ip, at: new Date() });
    throw new HttpError(401, "Wrong password.");
  }
  await attempts.deleteMany({ ip });
  return makeToken();
}

async function changePassword(db, pass) {
  pass = String(pass || "");
  if (pass.length < 8) throw new HttpError(400, "Use at least 8 characters.");
  await db.collection("settings").updateOne(
    { _id: "admin" },
    { $set: { passHash: hashPassword(pass), passChangedAt: Date.now() } },
    { upsert: true }
  );
  // Old sessions (other devices) stop working; this one gets a fresh token (issued after the change).
  return makeToken();
}

module.exports = { requireAdmin, login, changePassword };
