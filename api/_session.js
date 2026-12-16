// Shared helpers for the dashboard sign-in. Secrets come only from Vercel
// environment variables, never from the code in this public repository.
const crypto = require("crypto");

const COOKIE = "kjl_session";
const allowedEmail = () => (process.env.ADMIN_EMAIL || "kompasjayapro@gmail.com").trim().toLowerCase();
const secret = () => process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || "";
const b64 = s => Buffer.from(s).toString("base64url");
const sign = data => crypto.createHmac("sha256", "kjl-session:" + secret()).update(data).digest("base64url");
const same = (a, b) => {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

function makeCookie(email, remember) {
  const maxAge = remember ? 60 * 60 * 24 * 30 : 60 * 60 * 12;
  const data = b64(JSON.stringify({ e: email, x: Date.now() + maxAge * 1000 }));
  const parts = [`${COOKIE}=${data}.${sign(data)}`, "Path=/", "HttpOnly", "Secure", "SameSite=Strict"];
  if (remember) parts.push(`Max-Age=${maxAge}`);
  return parts.join("; ");
}
const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

function readSession(req) {
  if (!secret()) return null;
  const raw = (req.headers.cookie || "").split(/;\s*/).find(c => c.startsWith(COOKIE + "="));
  if (!raw) return null;
  const [data, sig] = raw.slice(COOKIE.length + 1).split(".");
  if (!data || !sig || !same(sig, sign(data))) return null;
  try {
    const v = JSON.parse(Buffer.from(data, "base64url").toString());
    if (!v || v.e !== allowedEmail() || !(v.x > Date.now())) return null;
    return { email: v.e };
  } catch (e) { return null; }
}

module.exports = { allowedEmail, same, makeCookie, clearCookie, readSession };
