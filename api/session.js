const { readSession } = require("./_session");

module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const s = readSession(req);
  return s ? res.status(200).json(s) : res.status(401).json({ error: "signed_out" });
};
