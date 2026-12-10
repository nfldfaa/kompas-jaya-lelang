import { clone } from "./utils.js";

/**
 * LocalStorage-backed store (abstraction layer ready for API/DB)
 */
export const storage = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  },
};

export const SITE_KEYS = [
  "heroL1", "heroL2", "heroSub", "tagline", "motto", "spirit",
  "wa", "waLabel", "email", "phone", "about", "vision", "mission",
  "services", "legal", "offices", "license", "licenseDate"
];

export function initStore(KJ, onQuotaError) {
  const DB = {
    assets: storage.get("kjl.v1.assets", null) || clone(KJ.assets),
    news: storage.get("kjl.v1.news", null) || clone(KJ.news),
  };

  const SITE0 = clone(KJ.company);
  const ORG0 = clone(KJ.org);

  const st = storage.get("kjl.v2.site", null);
  if (st) SITE_KEYS.forEach(k => { if (st[k] !== undefined) KJ.company[k] = st[k]; });
  const og = storage.get("kjl.v2.org", null);
  if (og && og.divisions) KJ.org = og;

  const persist = () => {
    const ok = storage.set("kjl.v1.assets", DB.assets) && storage.set("kjl.v1.news", DB.news);
    if (!ok && onQuotaError) onQuotaError("Penyimpanan browser penuh. Kurangi jumlah atau ukuran foto yang diunggah.");
    return ok;
  };

  const saveSite = () => {
    const o = {};
    SITE_KEYS.forEach(k => o[k] = KJ.company[k]);
    const ok = storage.set("kjl.v2.site", o) && storage.set("kjl.v2.org", KJ.org);
    if (!ok && onQuotaError) onQuotaError("Penyimpanan browser penuh. Kurangi ukuran foto.");
    return ok;
  };

  return { DB, SITE0, ORG0, persist, saveSite };
}
