/* Small request/response helpers that work both on Vercel and in the local
   dev server (dev-server.js). Files in api/_lib are not exposed as endpoints. */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(obj));
}

function query(req) {
  return new URL(req.url, "http://localhost").searchParams;
}

const MAX_BODY = 4 * 1024 * 1024; // Vercel's own limit is 4.5 MB

async function readBody(req) {
  // On Vercel the body is usually already parsed (req.body). Reading it can throw on bad JSON.
  let pre;
  try { pre = req.body; } catch { throw new HttpError(400, "Invalid JSON body."); }
  if (pre && typeof pre === "object" && !Buffer.isBuffer(pre)) return pre;
  let text;
  if (typeof pre === "string") text = pre;
  else if (Buffer.isBuffer(pre)) text = pre.toString("utf8");
  else {
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > MAX_BODY) throw new HttpError(413, "Request is too large.");
      chunks.push(c);
    }
    text = Buffer.concat(chunks).toString("utf8");
  }
  if (!text) return {};
  try { return JSON.parse(text); } catch { throw new HttpError(400, "Invalid JSON body."); }
}

/* Wraps an endpoint: turns thrown HttpErrors into JSON errors and hides other details. */
function endpoint(methods, fn) {
  return async (req, res) => {
    try {
      if (!methods.includes(req.method)) {
        res.setHeader("Allow", methods.join(", "));
        throw new HttpError(405, "Method not allowed.");
      }
      await fn(req, res);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      console.error(e);
      send(res, 500, { error: "Server error. Please try again in a moment." });
    }
  };
}

/* ---------- Input cleaning ---------- */
const str = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const PHONE_RE = /^[6-9]\d{9}$/;
const PIN_RE = /^[1-9]\d{5}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

module.exports = { HttpError, send, query, readBody, endpoint, str, PHONE_RE, PIN_RE, EMAIL_RE };
