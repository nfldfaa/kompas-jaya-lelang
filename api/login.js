const { allowedEmail, same, makeCookie } = require("./_session");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "method" }); }
  const pass = process.env.ADMIN_PASSWORD;
  if (!pass) return res.status(503).json({ error: "not_configured" });
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const email = String((body && body.email) || "").trim().toLowerCase();
  const password = String((body && body.password) || "");
  const ok = same(email, allowedEmail()) & same(password, pass);
  if (!ok) {
    await new Promise(r => setTimeout(r, 700)); // slow down guessing
    return res.status(401).json({ error: "invalid" });
  }
  res.setHeader("Set-Cookie", makeCookie(allowedEmail(), !!(body && body.remember)));
  return res.status(200).json({ email: allowedEmail() });
};
