const { clearCookie } = require("./_session");

module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Set-Cookie", clearCookie());
  return res.status(200).json({ ok: true });
};
