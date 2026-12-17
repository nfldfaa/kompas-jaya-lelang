{
/* =========================================================
   Kompas Jaya Lelang — SPA (hash router), vanilla JS + GSAP
   ========================================================= */
const C = KJ.company;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const pad = n => String(n).padStart(2, "0");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : "";

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
const DB = { assets: store.get("kjl.v1.assets", null) || clone(KJ.assets), news: store.get("kjl.v1.news", null) || clone(KJ.news) };
/* fix for data saved by older versions: local placeholder photos that no longer exist go back to the seed photos */
const fixPhotos = list => {
  const old = p => /^assets\/img\/(d-|demo\d)/.test(p || ""); let changed = false;
  list.forEach(a => {
    if (!(a.photos || []).some(old)) return;
    const seed = KJ.assets.find(x => x.id === a.id), keep = a.photos.filter(p => !old(p));
    a.photos = keep.length ? keep : clone(seed?.photos || []); changed = true;
  });
  return changed;
};
if (fixPhotos(DB.assets)) store.set("kjl.v1.assets", DB.assets);
const SITE_KEYS = ["heroL1", "heroL2", "heroSub", "tagline", "motto", "spirit", "wa", "waLabel", "email", "phone", "about", "vision", "mission", "services", "legal", "offices", "license", "licenseDate"];
const SITE0 = clone(KJ.company), ORG0 = clone(KJ.org);
/* vision and mission saved before they were copied word for word from the official site are dropped, so the official text shows */
const OLD_VISION = "Menjadi perusahaan Balai Lelang Swasta di Indonesia yang lebih unggul dan terpercaya.", OLD_MISSION0 = "Jasa lelang yang berkualitas dan profesional.";
const fixSite = st => { if (st.vision === OLD_VISION) delete st.vision; if (Array.isArray(st.mission) && st.mission[0] === OLD_MISSION0) delete st.mission; return st; };
const fixOrg = og => JSON.parse(JSON.stringify(og).replace(/assets\/img\/o-/g, "assets/img/p-"));
(() => { const st = store.get("kjl.v2.site", null); if (st) { fixSite(st); SITE_KEYS.forEach(k => { if (st[k] !== undefined) KJ.company[k] = st[k]; }); } const og = store.get("kjl.v2.org", null); if (og && og.divisions) KJ.org = fixOrg(og); })();
/* Dashboard data lives in IndexedDB: localStorage stops at about 5 MB, which a handful of uploaded photos fills.
   localStorage keeps a copy for browsers without IndexedDB. Every save writes everything at once. */
const idb = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error("IndexedDB tidak tersedia"));
    const r = indexedDB.open("kjl", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error("blocked"));
  }).catch(e => { p = null; throw e; }));
  const run = (mode, fn) => open().then(db => new Promise((res, rej) => {
    const t = db.transaction("kv", mode), req = fn(t.objectStore("kv"));
    t.oncomplete = () => res(req.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
  return { get: k => run("readonly", st => st.get(k)), set: (k, v) => run("readwrite", st => st.put(v, k)) };
})();
const LS_KEYS = ["kjl.v1.assets", "kjl.v1.news", "kjl.v2.site", "kjl.v2.org"];
const snapshot = () => ({ assets: DB.assets, news: DB.news, site: Object.fromEntries(SITE_KEYS.map(k => [k, C[k]])), org: KJ.org });
/* KJ.org is replaced in place, so forms that hold a reference to it keep writing to the live object */
const applyData = d => {
  if (Array.isArray(d.assets)) DB.assets = d.assets;
  if (Array.isArray(d.news)) DB.news = d.news;
  if (d.site) SITE_KEYS.forEach(k => { if (d.site[k] !== undefined) C[k] = d.site[k]; });
  if (d.org && Array.isArray(d.org.divisions)) { Object.keys(KJ.org).forEach(k => delete KJ.org[k]); Object.assign(KJ.org, d.org); }
};
let saveQ = Promise.resolve(true);
const saveAll = () => (saveQ = saveQ.catch(() => false).then(async () => {
  const d = clone(snapshot());
  let inIdb = false;
  try { await idb.set("data", { ...d, at: Date.now() }); inIdb = true; } catch (e) {}
  const inLs = [d.assets, d.news, d.site, d.org].map((v, i) => store.set(LS_KEYS[i], v)).every(Boolean);
  /* a partial localStorage copy would be older than IndexedDB, so it is dropped */
  if (inIdb && !inLs) LS_KEYS.forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
  return inIdb || inLs;
}));
const FULL_MSG = "Gagal menyimpan karena penyimpanan browser penuh. Kurangi jumlah atau ukuran foto, lalu coba lagi.";
const persist = () => saveAll().then(ok => { if (!ok) toast(FULL_MSG); return ok; });
const saveSite = persist;
/* change the data, save it, and undo the change in memory if the browser refuses to store it */
const commit = (change, done) => {
  const before = clone(snapshot());
  try { change(); } catch (e) { applyData(before); toast("Perubahan gagal diproses. Coba lagi."); return Promise.resolve(false); }
  return saveAll().then(ok => {
    if (!ok) { applyData(before); saveAll(); toast(FULL_MSG); }
    else if (done) toast(done);
    return ok;
  });
};
/* read the IndexedDB copy before the first render; it wins over localStorage */
const loadStored = () => idb.get("data").then(d => {
  if (!d || !Array.isArray(d.assets) || !Array.isArray(d.news)) return false;
  fixPhotos(d.assets);
  applyData({ assets: d.assets, news: d.news, site: d.site ? fixSite(d.site) : null, org: d.org && d.org.divisions ? fixOrg(d.org) : null });
  return true;
}).catch(() => false);
let demo = true;
try { demo = sessionStorage.getItem("kjl.demo") !== "0"; } catch (e) {}
const setDemo = v => { demo = v; try { sessionStorage.setItem("kjl.demo", v ? "1" : "0"); } catch (e) {} route(); };

/* ---------- dates & status ---------- */
const MON = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONL = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const DAY = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const parts = iso => { const [y, m, d] = String(iso).split("-").map(Number); return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }; };
const fmtDate = (iso, long) => { if (!iso) return "—"; const p = parts(iso); return `${pad(p.d)} ${(long ? MONL : MON)[p.m - 1]} ${p.y}`; };
const dayName = iso => DAY[parts(iso).wd];
function times(a) {
  if (!a.date) return null;
  const start = new Date(`${a.date}T${a.time || "00:00"}:00+07:00`);
  let end;
  if (a.timeEnd) end = new Date(`${a.date}T${a.timeEnd}:00+07:00`);
  else if (a.time) end = new Date(start.getTime() + 60 * 60000);
  else end = new Date(`${a.date}T23:59:59+07:00`);
  return { start, end };
}
const ST = { soon: "Segera Dibuka", upcoming: "Akan Datang", live: "Sedang Berlangsung", ended: "Telah Berakhir", tba: "Menunggu Jadwal" };
function status(a) {
  if (a.statusOverride && ST[a.statusOverride]) return { k: a.statusOverride, label: ST[a.statusOverride] };
  const t = times(a); const now = Date.now();
  let k;
  if (!t) k = "tba";
  else if (now >= t.end) k = "ended";
  else if (now >= t.start) k = "live";
  else if (t.start - now <= 7 * 864e5) k = "soon";
  else k = "upcoming";
  return { k, label: ST[k] };
}
const timeStr = a => a.time ? `${a.time}${a.timeEnd ? "–" + a.timeEnd : ""} WIB` : "Waktu menyusul";
const rupiah = n => (n || n === 0) && n !== "" ? "Rp " + Number(n).toLocaleString("id-ID") : "";
const ownerLabel = a => a.owner === "Lainnya" ? (a.organizer || "Lainnya") : a.owner;
const locLabel = a => [a.city, a.province].filter(Boolean).join(", ");

/* Foto Unsplash (lisensi Unsplash, gratis untuk komersial). Dimuat lewat CDN Unsplash agar tajam di layar besar.
   Hero: Rumah kolam & taman: Salvo Media LLC · Villa teras & kolam: Rosemary Media · Rumah malam: Daniel Barnes · Dewi Keadilan: Tingey Injury Law Firm.
   Aset (ilustrasi): Vina Rosian, dodohawe show, Ali Köse, Andrew Swarga, Niels Baars, Emanuel Haas, ochimax studio, rafika manullang,
   Point3D Commercial Imaging, André François McKenzie, Elite prop, Georg Eiermann, Elias Null, Rowan Heuvel, Biki Z, arya Pradana, Salvo Media LLC */
/* Unsplash photos are served as JPEG at q=90 (no AVIF/WebP re-encode, which smears fine detail),
   in widths up to 3840 plus the photo's own original size, so large and high-DPI screens get a full-detail file */
const UNS = (id, w = 2560) => `https://images.unsplash.com/${id}?fm=jpg&fit=crop&q=90&w=${w}`;
const UNS_W = [1280, 1920, 2560, 3840];
const UNS_ORIG = {
  "photo-1783125127199-860da9744dcc": 6999, "photo-1790276319738-f7b19d7f7e8c": 7914, "photo-1505843513577-22bb7d21e455": 6000, "photo-1589994965851-a8f479c573a9": 5892,
  "photo-1783125127341-81112b795c23": 6861, "photo-1602813393712-af1ec29c58e3": 4096, "photo-1667826752941-c51f44e283d9": 6000, "photo-1586803555480-d98e84e39cf2": 5184,
  "photo-1794664582619-65da91903e92": 4928, "photo-1729778721401-7f1be9917e26": 4032, "photo-1784061032094-7eb02124ef3c": 6000, "photo-1643216120728-fa08e985b178": 6048,
  "photo-1630699144919-681cf308ae82": 6720, "photo-1622103339748-7890ef7c3d30": 6000, "photo-1630699375895-fe5996d163ee": 6720, "photo-1627141234469-24711efb373c": 4240,
  "photo-1723110994499-df46435aa4b3": 3000, "photo-1630699144867-37acec97df5a": 6720, "photo-1749572855201-feb5cf658479": 9520, "photo-1634388848326-62e14242c974": 3764,
  "photo-1787422170657-ac3d712ab756": 8192, "photo-1784648896812-fbe9999ec87c": 6960, "photo-1626528496418-16cb98705a8d": 5397
};
/* same photo at a smaller width, for cards and thumbnails; local files are returned as they are */
const IMG = (src, w) => /^https:\/\/images\.unsplash\.com\//.test(src || "") ? src.replace(/([?&])w=\d+/, "$1w=" + w) : src;
const srcsetOf = src => {
  const m = /^https:\/\/images\.unsplash\.com\/(photo-[\w-]+)/.exec(src || ""); if (!m) return "";
  const ow = UNS_ORIG[m[1]] || 0, ws = UNS_W.filter(w => !ow || w < ow);
  return ws.map(w => `${src.replace(/([?&])w=\d+/, "$1w=" + w)} ${w}w`).concat(ow ? [`${src.replace(/&w=\d+/, "")} ${ow}w`] : []).join(", ");
};
const PH = {
  pool: UNS("photo-1783125127199-860da9744dcc"),
  villa: UNS("photo-1790276319738-f7b19d7f7e8c"),
  dusk: UNS("photo-1505843513577-22bb7d21e455"),
  white: UNS("photo-1783125127341-81112b795c23"),
  justice: UNS("photo-1589994965851-a8f479c573a9")
};

function demoAssets() {
  const t = new Date();
  const iso = d => { const x = new Date(t.getFullYear(), t.getMonth(), t.getDate() + d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const base = { demo: true, owner: "Lainnya", province: "", method: "Open Bidding", organizer: "KPKNL", platform: "lelang.go.id", limit: null, deposit: null, lot: "", certificate: "", buildingArea: "", floors: "", bedrooms: "", docs: [], description: "Data ilustrasi untuk meninjau desain, bukan aset lelang nyata." };
  return [
    { ...base, id: "contoh-1", name: "Rumah Modern Kolam Renang", title: "Rumah Modern Satu Lantai dengan Kolam Renang", category: "Tanah & Bangunan", address: "Lokasi diumumkan bersama jadwal resmi", city: "Kota Semarang", province: "Jawa Tengah", date: iso(3), time: "10:00", landArea: "", photos: [PH.pool] },
    { ...base, id: "contoh-2", name: "Villa Tropis Teras Terbuka", title: "Villa Tropis dengan Teras Terbuka", category: "Tanah & Bangunan", address: "Lokasi diumumkan bersama jadwal resmi", city: "Kab. Bandung Barat", province: "Jawa Barat", date: iso(6), time: "13:30", landArea: "", photos: [PH.villa] },
    { ...base, id: "contoh-3", name: "Rumah Klasik Batu Alam", title: "Rumah Klasik Berfasad Batu Alam", category: "Tanah & Bangunan", address: "Lokasi diumumkan bersama jadwal resmi", city: "Kota Surabaya", province: "Jawa Timur", date: iso(13), time: "09:00", landArea: "", photos: [PH.dusk] },
    { ...base, id: "contoh-4", name: "Hunian Siap Huni", title: "Rumah Siap Huni dengan Carport", category: "Tanah & Bangunan", address: "Lokasi diumumkan bersama jadwal resmi", city: "Jakarta Selatan", province: "DKI Jakarta", date: iso(24), time: "", landArea: "", photos: [PH.white] }
  ];
}
const allAssets = () => DB.assets.filter(a => !a.deleted).concat(demo ? demoAssets() : []);
const findAsset = id => allAssets().find(a => a.id === id);
const isActive = a => !["ended", "tba"].includes(status(a).k);
const byStartAsc = (a, b) => times(a).start - times(b).start;
const byDateDesc = (a, b) => (b.date || "").localeCompare(a.date || "") || (b.time || "").localeCompare(a.time || "");
const upcoming = () => allAssets().filter(isActive).sort(byStartAsc);
const latestReal = () => DB.assets.filter(a => !a.deleted && a.date).sort(byDateDesc)[0];
const news = () => DB.news.filter(n => !n.deleted).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
const waLink = msg => `https://api.whatsapp.com/send?phone=${C.wa}${msg ? "&text=" + encodeURIComponent(msg) : ""}`;

/* ---------- icons & partials ---------- */
const PIN = I("map-pin");
const AR = `<span class="ar" aria-hidden="true">${I("arrow-up-right-bold")}</span>`;
const WA = `<span class="ar ar-wa" aria-hidden="true">${I("whatsapp-logo-fill")}</span>`;
const UP = I("arrow-up-right-bold");
const L = (txt, cls = "") => `<span class="line"><span class="${cls}">${txt}</span></span>`;

function dateTag(a) {
  if (!a.date) return `<div class="date-tag none"><b>TBA</b><span>Jadwal<small>menunggu konfirmasi</small></span></div>`;
  const p = parts(a.date);
  return `<div class="date-tag"><b>${pad(p.d)}</b><span>${MON[p.m - 1]} ${p.y}<small>${DAY[p.wd]}</small></span></div>`;
}
function card(a, attrs = "") {
  const s = status(a);
  return `<a class="card ${s.k === "ended" ? "ended" : ""}" href="#asset-${esc(a.id)}" data-cursor="Lihat Aset" ${attrs}>
    <div class="card-img"><img src="${esc(IMG(a.photos?.[0], 1280) || "assets/img/papan.jpg")}" alt="Foto aset: ${esc(a.title)}" loading="lazy" width="800" height="600">
      <span class="badge s-${s.k}">${s.label}</span>${a.demo ? '<span class="demo-tag">Contoh</span>' : ""}${dateTag(a)}</div>
    <div class="card-body">
      <p class="label"><span>${esc(a.category)}</span><span class="dot">•</span><span>${esc(ownerLabel(a))}</span></p>
      <h3>${esc(a.title)}</h3>
      <p class="loc">${PIN}<span>${esc(locLabel(a) || a.address)}</span></p>
      <div class="card-foot"><span class="t">${I("clock")}${esc(timeStr(a))}</span><span class="go">Lihat Detail <i aria-hidden="true">${I("arrow-up-right-bold")}</i></span></div>
    </div></a>`;
}
function ncard(n, cls = "") {
  return `<a class="ncard ${cls}" href="#berita-${esc(n.id)}" data-cursor="Baca">
    ${thumb(n)}
    <div>
      <div class="meta"><span class="label">${esc(n.category || "Artikel")}</span><span class="label">${fmtDate(n.date)}</span></div>
      <h3>${esc(n.title)}</h3>
      <p>${esc(n.excerpt)}</p>
      <span class="link">Baca Selengkapnya <span aria-hidden="true">${I("arrow-up-right-bold")}</span></span>
    </div></a>`;
}
const marquee = (light = false) => {
  const items = [C.motto, C.tagline, "Izin " + C.license, "Pra-Lelang · Lelang · Pasca-Lelang", "Wilayah Kerja Seluruh Indonesia"];
  const row = items.map(t => `<span>${esc(t)} <b aria-hidden="true">${I("star-four-fill")}</b></span>`).join("");
  return `<div class="marq ${light ? "light" : ""}" aria-hidden="true"><div class="marq-t">${row}${row}</div></div>`;
};

/* =========================================================
   PAGES
   ========================================================= */
function ustep(a, i, n) {
  return `<a class="ustep" href="#asset-${esc(a.id)}" style="--i:${i}">
    <span class="us-n">${pad(i + 1)}<small>/${pad(n)}</small></span>
    <div class="us-img"><img src="${esc(IMG(a.photos?.[0], 1920) || "assets/img/papan.jpg")}" alt="" loading="lazy" width="1200" height="700"></div>
    <div class="us-cap"><h3>${esc(a.name || a.title)}</h3><i aria-hidden="true">${I("arrow-up-right-bold")}</i></div>
  </a>`;
}
function ucard(a, i = 0, n = 1) {
  return `<a class="ucard" href="#asset-${esc(a.id)}" data-cursor="Lihat Aset">
    <span class="uc-idx">${pad(i + 1)} / ${pad(n)}</span>
    <div class="uc-img"><img src="${esc(IMG(a.photos?.[0], 1280) || "assets/img/papan.jpg")}" alt="" loading="lazy" width="900" height="1200"></div>
    <div class="uc-cap"><h3>${esc(a.name || a.title)}</h3><i aria-hidden="true">${I("arrow-up-right-bold")}</i></div>
  </a>`;
}
function thumb(n, cls = "ph") {
  return n.logo ? `<div class="${cls} ph-type"><span>${esc(n.partner || "Kemitraan")}</span><small>Kemitraan</small></div>` : `<div class="${cls}"><img src="${esc(n.thumb || "assets/img/papan.jpg")}" alt="" loading="lazy"></div>`;
}
function bento(ns) {
  const [f, b, c, ...rest] = ns;
  const meta = n => `<div class="meta"><span class="label">${esc(n.category || "Artikel")}</span><span class="label">${fmtDate(n.date)}</span></div>`;
  return `<div class="bento">
    ${f ? `<a class="b-feat" href="#berita-${esc(f.id)}" data-b="left" data-cursor="Baca"><img src="${esc(f.thumb || "assets/img/papan.jpg")}" alt="" loading="lazy"><div class="b-ov">${meta(f)}<h3>${esc(f.title)}</h3><p>${esc(f.excerpt)}</p><span class="link">Baca Selengkapnya <span aria-hidden="true">${I("arrow-up-right-bold")}</span></span></div></a>` : ""}
    ${b ? `<a class="b-card" href="#berita-${esc(b.id)}" data-b="up" data-cursor="Baca">${thumb(b)}${meta(b)}<h3>${esc(b.title)}</h3></a>` : ""}
    ${c ? `<a class="b-grad" href="#berita-${esc(c.id)}" data-b="right">${I("star-four-fill", "b-star")}${meta(c)}<h3>${esc(c.title)}</h3><span class="b-go">Baca ${I("arrow-up-right-bold")}</span></a>` : ""}
    ${rest.length ? `<div class="b-list" data-b="up"><p class="label">Berita lainnya</p>${rest.slice(0, 3).map((n, i) => `<a href="#berita-${esc(n.id)}"><span class="b-n">${pad(i + 1)}</span><span><b>${esc(n.title)}</b><small>${fmtDate(n.date)} · ${esc(n.category || "Artikel")}</small></span>${I("arrow-up-right-bold")}</a>`).join("")}</div>` : ""}
  </div>`;
}
/* hero: the three nearest auctions as one large, clean photo that changes while you scroll
   (minimal layout after the user's reference). Each photo carries three facts: countdown, location, type or size.
   The last photo is the statue of justice, which flies into the newspaper below. */
const HERO_N = 3;
/* splits a name into two lines of about equal length (a one-word name stays on one line) */
const twoLines = name => {
  const w = String(name).trim().split(/\s+/); if (w.length < 2) return esc(name);
  let best = 1, diff = Infinity;
  for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(" ").length - w.slice(i).join(" ").length); if (d < diff) { diff = d; best = i; } }
  return `${esc(w.slice(0, best).join(" "))}<br>${esc(w.slice(best).join(" "))}`;
};
const assetSpec = a => {
  const area = a.buildingArea ? `LB ${a.buildingArea}` : a.landArea ? `LT ${a.landArea}` : "";
  return { label: area ? "Jenis & luas" : "Jenis aset", value: [a.category || "Properti", area].filter(Boolean).join(" · ") };
};
function khPane(a, i) {
  const s = status(a), p = a.date ? parts(a.date) : null, name = a.name || a.title, sp = assetSpec(a);
  const when = p ? `${DAY[p.wd]}, ${p.d} ${MONL[p.m - 1]} ${p.y} · ${timeStr(a)}` : "Jadwal menunggu konfirmasi";
  return `<div class="kp${i ? "" : " on"}" data-kp="${i}"${i ? ' aria-hidden="true"' : ""}>
    <p class="kp-kick"><span class="kp-st s-${s.k}">${s.label}</span><span>${esc(when)}</span>${a.demo ? '<span class="demo-tag">Contoh</span>' : ""}</p>
    <h2 class="kp-h"><span class="kp-hm"><span>${twoLines(name)}</span></span></h2>
    <dl class="kp-row">
      <div class="kp-i kp-cd" data-cd="${esc(a.id)}"><dt>Lelang dimulai dalam</dt><dd class="kp-time"></dd></div>
      <div class="kp-i"><dt>Lokasi</dt><dd>${esc(a.city || a.province || "Lokasi menyusul")}</dd></div>
      <div class="kp-i"><dt>${sp.label}</dt><dd>${esc(sp.value)}</dd></div>
    </dl>
  </div>`;
}
function editorialHero(up) {
  const n = up.length, total = upcoming().length;
  const sl = up.map(a => ({ img: a.photos?.[0] || "assets/img/papan.jpg", alt: `Foto aset: ${a.title}`, href: `#asset-${a.id}`, label: "Lihat detail aset", name: a.name || a.title }))
    .concat([{ img: PH.justice, alt: "Patung Dewi Keadilan memegang timbangan dan pedang", href: n ? "#profil" : "#aset", label: n ? "Kenali kami" : "Lihat katalog", name: "Kenali Kompas Jaya", end: true }]);
  const S = sl.length;
  const endPane = `<div class="kp kp-end${n ? "" : " on"}" data-kp="${n}"${n ? ' aria-hidden="true"' : ""}>
    <p class="kp-kick"><span>${n ? "Jelajahi lebih jauh" : "Belum ada jadwal terdekat"}</span></p>
    <h2 class="kp-h"><span class="kp-hm"><span>${n ? "Kenali Kompas Jaya<br>lebih dekat" : "Jadwal berikutnya<br>sedang disiapkan"}</span></span></h2>
    <dl class="kp-row">
      <div class="kp-i"><dt>Izin resmi</dt><dd>${esc(C.license)}</dd></div>
      <div class="kp-i"><dt>Pengalaman lelang</dt><dd>Sejak 1999</dd></div>
      <div class="kp-i"><dt>Wilayah kerja</dt><dd>Seluruh Indonesia</dd></div>
    </dl>
  </div>`;
  return `<div class="kh" id="segera">
    <h1 class="sr">Jadwal lelang terdekat di Balai Lelang Kompas Jaya Properti</h1>
    <div class="kh-frame" role="region" aria-roledescription="carousel" aria-label="Jadwal lelang terdekat">
      <div class="kh-slides">${sl.map((s, i) => `<figure class="ks${i ? "" : " on"}${s.end ? " ks-end" : ""}" data-ks="${i}" data-href="${esc(s.href)}" data-label="${esc(s.label)}" data-name="${esc(s.name)}"><img src="${esc(s.img)}"${srcsetOf(s.img) ? ` srcset="${srcsetOf(s.img)}" sizes="100vw"` : ""} alt="${esc(s.alt)}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async" width="1920" height="1280"><span class="ks-dim" aria-hidden="true"></span></figure>`).join("")}</div>
      <span class="kh-shade" aria-hidden="true"></span>
      <div class="kh-ui">
        <div class="kh-head">
          <p class="kh-tag"><i aria-hidden="true"></i>${n ? "Jadwal lelang terdekat" : "Kompas Jaya Properti"}</p>
          <div class="kh-prog">
            <p class="kh-hint" aria-hidden="true">${I("arrow-down")} Gulir</p>
            <div class="kh-seg">${sl.map((s, i) => `<button type="button" data-kgo="${i}" aria-label="${s.end ? "Tentang Kompas Jaya" : `Jadwal ${i + 1}: ${esc(s.name)}`}"${i ? "" : ' aria-current="true"'}><i><em></em></i></button>`).join("")}</div>
            <p class="kh-count"><b>01</b>/${pad(S)}</p>
          </div>
        </div>
        <div class="kh-body">
          <div class="kh-panes">${up.map((a, i) => khPane(a, i)).join("")}${endPane}</div>
          <a class="kh-go${n ? "" : " is-end"}" href="${esc(sl[0].href)}" data-cursor="Buka" aria-label="${esc(`${sl[0].label}: ${sl[0].name}`)}"><span>${esc(sl[0].label)}</span><i aria-hidden="true">${I("arrow-up-right-bold")}</i></a>
        </div>
      </div>
    </div>
    <p class="kh-live sr" aria-live="polite"></p>
    ${total > n ? `<p class="sr">${total} aset siap dilelang dalam waktu dekat. Hero ini menampilkan ${n} jadwal terdekat, katalog lengkap ada di halaman aset.</p>` : ""}
  </div>`;
}
function pageHome() {
  const up = upcoming().slice(0, HERO_N);
  const steps = KJ.procedure.reduce((t, s) => t + s.items.length, 0);
  const ns = news();
  const proc = KJ.procedure;
  const starts = proc.reduce((a, s, i) => (a.push(i ? a[i - 1] + proc[i - 1].items.length : 0), a), []);
  const yrs = new Date().getFullYear() - 1999;
  const cities = (xs => xs.length > 1 ? `${xs.slice(0, -1).join(", ")}, dan ${xs[xs.length - 1]}` : xs.join(""))([...new Set(C.offices.map(o => o.city.replace(/ (Selatan|Utara|Barat|Timur|Pusat)$/, "")))]);
  const today = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  return `
  <section class="hs" id="tentang" aria-label="Jadwal lelang terdekat dan profil Kompas Jaya" style="--u:${(up.length + 1 + 1.25).toFixed(2)}">
    <div class="hs-pin">
      ${editorialHero(up)}
      <div class="trav" aria-hidden="true"><img src="${PH.justice}" srcset="${srcsetOf(PH.justice)}" sizes="100vw" alt=""></div>
      <div class="hs-paper" id="profil">
        <article class="paper" data-paper aria-labelledby="about-h">
          <header class="mast">
            <div class="mast-top"><span>${esc(today)}</span><span>Untuk Publik</span></div>
            <p class="mast-title"><span>NEWS -</span> KOMPAS JAYA</p>
            <div class="mast-bot"><span>Balai Lelang Swasta Berizin Kementerian Keuangan</span><span>${esc(C.license)}</span></div>
          </header>
          <div class="np">
            <div class="np-lead">
              <p class="np-kicker">Tentang Kompas Jaya</p>
              <h2 id="about-h" class="np-h">Balai Lelang Terdepan dan Terpercaya</h2>
              <p class="np-deck">Ruang lingkup wilayah kerja kami meliputi seluruh wilayah Indonesia.</p>
              <div class="np-cols">
                <p class="dropcap">${esc(C.name)} berdiri pada ${C.founded} dan berizin resmi sebagai balai lelang dari Kementerian Keuangan.</p>
                <p>Manajemen kami berpengalaman di bidang pelelangan sejak 1999, melayani bank, lembaga keuangan bukan bank, dan perorangan.</p>
                <p>Setiap aset diteliti dokumennya, disurvei, dan dinilai sebelum diumumkan, sehingga penawaran berjalan transparan dan sesuai aturan.</p>
              </div>
              <div class="np-svc"><p class="np-kicker">Layanan kami</p><ul>${C.services.map((x, i) => `<li><b>${pad(i + 1)}</b><strong>${esc(x.t)}</strong><span>${esc(x.d)}</span></li>`).join("")}</ul></div>
              <a class="np-more" href="#profile">Baca profil perusahaan ${I("arrow-up-right-bold")}</a>
            </div>
            <figure class="np-fig">
              <div class="np-ph" data-slot><img src="assets/img/paper.jpg" alt="Patung timbangan keadilan"></div>
              <figcaption>Timbangan keadilan, simbol lelang yang adil dan transparan.</figcaption>
            </figure>
            <aside class="np-side">
              <div class="np-box"><p class="np-kicker">Visi</p><p class="np-q">“${esc(C.vision)}”</p></div>
              <div class="np-box np-mis"><p class="np-kicker">Misi</p><ol>${C.mission.map(m => `<li>${esc(m)}</li>`).join("")}</ol></div>
              <div class="np-stampw"><div class="np-stamp" aria-label="Izin resmi ${esc(C.license)}"><span>Izin Resmi</span><b>${esc(C.license)}</b><small>${C.licenseDate}</small></div></div>
            </aside>
          </div>
          <footer class="np-foot"><span class="np-kicker">Mitra kami</span><p class="np-partners">${C.partners.map(p => `<span>${esc(p.name)}</span>`).join("")}</p></footer>
        </article>
      </div>
    </div>
    <span class="hs-anchor" aria-hidden="true"></span>
  </section>
  ${marquee()}

  <section class="pr" id="prosedur" aria-labelledby="proc-h" style="--steps:${steps}">
    <div class="wrap pr-top">
      <header class="pr-head">
        <div>
          <p class="label br">Prosedur lelang · PMK No. 122 Tahun 2023</p>
          <h2 id="proc-h" class="pr-title" data-split>${L("Tiga tahap,")}${L(`${steps} langkah.`, "mute")}</h2>
        </div>
        <p class="pr-lead" data-blur>Dari pemeriksaan dokumen aset sampai serah terima kepada pemenang. Gulir perlahan, setiap langkah muncul berurutan.</p>
      </header>
    </div>
    <div class="pr-pin">
      <div class="wrap pr-stage">
        <div class="pr-nav" role="group" aria-label="Lompat ke tahap">${proc.map((s, i) => `
          <button type="button" class="pr-chip${i ? "" : " on"}" data-stage="${i}"${i ? "" : ' aria-current="step"'}>
            <span class="pc-n">${s.n}</span>
            <span class="pc-t"><b>${esc(s.title)}</b><small>${s.items.length} langkah</small></span>
            <i class="pc-bar" aria-hidden="true"><em></em></i>
          </button>`).join("")}
        </div>
        <div class="pr-view">
          <figure class="pr-ph" aria-hidden="true">${proc.map((s, i) => `<img class="${i ? "" : "on"}" src="assets/img/step-${i + 1}.jpg" alt="" loading="lazy" decoding="async" width="1200" height="900">`).join("")}
            <figcaption><span class="pr-phn">${proc.map((s, i) => `<em class="${i ? "" : "on"}">Tahap ${s.n}</em>`).join("")}</span></figcaption>
          </figure>
          <div class="pr-panes">${proc.map((s, i) => `
            <article class="pp${i ? "" : " on"}" data-pp="${i}" aria-labelledby="pp-h-${i}">
              <p class="pp-k"><span>Tahap ${s.n}</span>${esc(s.sub)}</p>
              <h3 class="pp-h" id="pp-h-${i}">${esc(s.title)}</h3>
              <p class="pp-d">${esc(s.desc)}</p>
              <ol class="pp-list" start="${starts[i] + 1}" style="--rows:${Math.ceil(s.items.length / 2)}">${s.items.map((it, k) => { const g = starts[i] + k; return `
                <li class="ps" data-step="${g}"><span class="ps-n">${pad(g + 1)}</span><span class="ps-b"><b>${esc(it[0])}</b><small>${esc(it[1])}</small></span></li>`; }).join("")}
              </ol>
            </article>`).join("")}
          </div>
        </div>
        <div class="pr-foot">
          <p class="pf-now" aria-hidden="true"><b>${esc(proc[0].items[0][0])}</b><span>${esc(proc[0].items[0][1])}</span></p>
        </div>
      </div>
    </div>
  </section>

  <section class="nm2" aria-labelledby="nums-h">
    <div class="wrap">
      <header class="n2-head">
        <div class="n2-copy">
          <p class="label br">Kompas Jaya dalam angka</p>
          <h2 id="nums-h" data-split>${L(`${yrs} tahun menjaga`)}${L("lelang tetap adil.", "mute")}</h2>
          <p class="n2-lead" data-blur>Sejak 1999 manajemen kami memimpin lelang untuk bank, lembaga keuangan bukan bank, dan perorangan. Angka di bawah ini dihitung dari data perusahaan.</p>
          <p class="n2-lic">${I("seal-check-fill")}<span><small>Izin balai lelang Kementerian Keuangan</small><b>${esc(C.license)}</b></span></p>
        </div>
        <figure class="n2-ill" aria-hidden="true">
          <svg viewBox="0 0 400 340" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <defs><linearGradient id="n2g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7A35C"/><stop offset=".45" stop-color="#F26A1B"/><stop offset="1" stop-color="#B8360E"/></linearGradient></defs>
            <circle class="n2-orb" cx="200" cy="176" r="150" pathLength="1"/>
            <circle class="n2-orb n2-orb2" cx="200" cy="176" r="112" pathLength="1"/>
            <path class="n2-dr" d="M60 300H340" pathLength="1"/>
            <rect class="n2-dr n2-blk" x="118" y="246" width="164" height="42" rx="12" pathLength="1"/>
            <path class="n2-dr" d="M134 266H266" pathLength="1"/>
            <g class="n2-hit">
              <path d="M104 236 82 222" pathLength="1"/><path d="M118 224 104 200" pathLength="1"/><path d="M296 236 318 222" pathLength="1"/><path d="M282 224 296 200" pathLength="1"/>
            </g>
            <g class="n2-gav">
              <path class="n2-dr n2-hdl" d="M229 158 352 215" pathLength="1"/>
              <rect class="n2-head2" x="168" y="70" width="64" height="150" rx="16" transform="rotate(24.8 200 145)" pathLength="1"/>
              <path class="n2-dr n2-band" d="M190 91 248 117" pathLength="1"/><path class="n2-dr n2-band" d="M152 173 210 199" pathLength="1"/>
            </g>
          </svg>
          <figcaption>Sejak <b>1999</b>, setiap ketukan palu dicatat dalam risalah lelang.</figcaption>
        </figure>
      </header>
      <ul class="n2-grid">
        <li class="n2-hl"><small>Tahun pengalaman</small><b><span data-count="${yrs}" data-from="0">${yrs}</span></b><p>Manajemen berkiprah di bidang pelelangan sejak 1999.</p></li>
        <li><small>Kantor layanan</small><b><span data-count="${C.offices.length}" data-from="0">${C.offices.length}</span></b><p>Di ${esc(cities)}.</p></li>
        <li><small>Mitra lembaga keuangan</small><b><span data-count="${C.partners.length}" data-from="0">${C.partners.length}</span></b><p>${esc(C.partners.map(p => p.name).join(", "))}.</p></li>
        <li><small>Langkah prosedur</small><b><span data-count="${steps}" data-from="0">${steps}</span></b><p>Dalam ${proc.length} tahap, mengikuti PMK No. 122 Tahun 2023.</p></li>
      </ul>
      <div class="n2-time">
        <p class="label">Perjalanan kami</p>
        <ol class="n2-tl">
          <li><b>1999</b><span>Manajemen mulai menangani pelelangan aset.</span></li>
          <li><b>${esc(C.founded)}</b><span>${esc(C.name)} resmi berdiri.</span></li>
          <li><b>${esc(C.licenseDate)}</b><span>Izin balai lelang ${esc(C.license)} terbit.</span></li>
          <li class="n2-now"><b>Hari ini</b><span>${C.offices.length} kantor melayani lelang di seluruh Indonesia.</span></li>
        </ol>
        <i class="n2-line" aria-hidden="true"><em></em></i>
      </div>
      <div class="n2-acts"><a class="btn btn-light" href="#aset">Lihat Katalog Aset ${AR}</a><a class="n2-link" href="#profile">Profil perusahaan ${I("arrow-up-right-bold")}</a></div>
    </div>
  </section>

  <section class="sec" id="berita-home" aria-labelledby="news-h">
    <div class="wrap">
      <div class="shead left">
        <h2 id="news-h" data-split>${L("Berita")}${L("Terbaru", "mute")}</h2>
        <div class="side" style="justify-self:end"><p class="label br">Berita Kompas Jaya Lelang</p><p>Kerja sama, kegiatan, dan artikel seputar lelang.</p></div>
      </div>
      ${ns.length ? bento(ns) : `<p class="mute">Belum ada berita.</p>`}
      ${ns.length ? (() => { const more = ns.length - Math.min(ns.length, 6); return `<div class="nb-more"><p>Lihat semua berita</p><a href="#berita" aria-label="Lihat semua berita, ${ns.length} artikel">${more > 0 ? `+${more} artikel` : `${ns.length} artikel`}<i aria-hidden="true">${I("arrow-up-right-bold")}</i></a></div>`; })() : ""}
    </div>
  </section>

  ${ctaSection()}`;
}

function emptyUpcoming(lr) {
  return `<div class="empty" data-reveal>
    <div>
      <p class="label gold">Belum ada jadwal terdekat</p>
      <h3>Jadwal lelang berikutnya sedang disiapkan.</h3>
      <p>Belum ada jadwal lelang baru yang dipublikasikan. Lihat katalog atau tanyakan langsung ke tim kami.</p>
      <div class="acts">
        <a class="btn btn-dark" href="#aset">Lihat Katalog Aset ${AR}</a>
        <a class="btn btn-ghost on-light" href="${waLink("Halo Balai Lelang Kompas Jaya Properti, saya ingin menanyakan jadwal lelang aset berikutnya.")}" target="_blank" rel="noopener">Tanya Jadwal via WhatsApp</a>
      </div>
      <p style="margin-top:18px;font-size:13px">Meninjau desain? <button class="clear" type="button" data-demo-on>Tampilkan pratinjau dengan data contoh</button></p>
    </div>
    ${lr ? `<div class="empty-last"><p class="label">Lelang terakhir</p>${card(lr)}</div>` : ""}
  </div>`;
}
function ctaSection() {
  const hq = C.offices[0];
  const needs = ["Membeli aset lelang", "Melelang aset", "Informasi lain"];
  return `<section class="contact sec" id="kontak" aria-labelledby="cta-h">
    <div class="wrap ct-grid">
      <div class="ct-left">
        <p class="label br">Kontak</p>
        <h2 id="cta-h" data-split>${L("Hubungi")}${L("Kami", "mute")}</h2>
        <p class="lead">Pertanyaan soal aset atau layanan lelang? Tim kami siap membantu.</p>
        <a class="ct-mail" href="mailto:${C.email}"><span>${C.email}</span><i aria-hidden="true">${I("arrow-up-right-bold")}</i></a>
        <div class="ct-mini">
          <div><small>Telepon kantor</small><a href="tel:02182850836">${C.phone}</a></div>
          <div><small>Kantor pusat</small><a href="${hq.map}" target="_blank" rel="noopener">Tebet, Jakarta Selatan</a></div>
        </div>
      </div>
      <form class="ct-form" id="ctForm" novalidate>
        <p class="ct-step">Kirim pertanyaan · balasan via WhatsApp</p>
        <div class="fld"><label for="ctName">Nama Anda <em>*</em></label><input id="ctName" autocomplete="name" placeholder="Nama lengkap"></div>
        <fieldset class="ct-needs"><legend>Kebutuhan</legend>${needs.map((n, i) => `<label><input type="radio" name="need" value="${n}" ${i === 0 ? "checked" : ""}><span>${n}</span></label>`).join("")}</fieldset>
        <div class="fld"><label for="ctMsg">Pesan</label><textarea id="ctMsg" placeholder="Contoh: Saya tertarik aset tanah di Semarang."></textarea></div>
        <p class="ct-err" id="ctErr" role="alert"></p>
        <a class="btn btn-gold ct-send" id="ctSend" href="${waLink()}" target="_blank" rel="noopener">Kirim via WhatsApp</a>
        <small class="ct-note">Membuka WhatsApp ke ${C.waLabel} dengan pesan yang sudah terisi.</small>
      </form>
    </div>
  </section>`;
}
function locations(cat) {
  const m = new Map();
  allAssets().filter(a => !cat || a.category === cat).forEach(a => {
    [[a.city, a.province], [a.province, ""]].forEach(([name, sub]) => {
      if (!name || name === "Contoh") return;
      const k = name.toLowerCase(); const v = m.get(k) || { name, sub, n: 0, act: 0 };
      v.n++; if (isActive(a)) v.act++; m.set(k, v);
    });
  });
  return [...m.values()].sort((a, b) => b.act - a.act || b.n - a.n || a.name.localeCompare(b.name));
}
function bindHeroSearch() {
  const f = $("#hxSearch"); if (!f) return;
  const inp = $("#hxQ"), list = $("#hxList");
  let cat = "", idx = -1, items = [];
  const norm = t => t.toLowerCase().replace(/^(kota|kab\.?|kabupaten)\s+/, "");
  const draw = () => {
    const q = inp.value.trim().toLowerCase();
    items = locations(cat).filter(l => !q || l.name.toLowerCase().includes(q) || norm(l.name).startsWith(q)).slice(0, 6);
    list.innerHTML = items.length
      ? items.map((l, i) => `<li role="option" id="hxo-${i}" aria-selected="${i === idx}" data-i="${i}">${I("map-pin")}<span><b>${esc(l.name)}</b>${l.sub ? `<small>${esc(l.sub)}</small>` : ""}</span><em class="${l.act ? "on" : ""}">${l.act ? l.act + " aktif" : l.n + " aset"}</em></li>`).join("")
      : `<li class="hx-none" role="option" aria-disabled="true">${I("info")}<span><b>Belum ada aset di “${esc(inp.value.trim())}”</b><small>Coba kota lain atau lihat semua aset</small></span></li>`;
    list.hidden = false; inp.setAttribute("aria-expanded", "true");
    inp.setAttribute("aria-activedescendant", idx >= 0 ? "hxo-" + idx : "");
  };
  const close = () => { list.hidden = true; idx = -1; inp.setAttribute("aria-expanded", "false"); };
  const go = q => { Object.assign(LS, { owner: "all", cat, prov: "", stat: "", q: q || "", shown: 12 }); close(); location.hash = "aset"; };
  $$("[data-hxcat]", f).forEach(b => b.onclick = () => { cat = b.dataset.hxcat; $$("[data-hxcat]", f).forEach(x => x.setAttribute("aria-pressed", x === b)); if (!list.hidden) draw(); });
  inp.addEventListener("focus", () => { idx = -1; draw(); });
  inp.addEventListener("input", () => { idx = -1; draw(); });
  inp.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (list.hidden) draw(); idx = Math.max(-1, Math.min(items.length - 1, idx + (e.key === "ArrowDown" ? 1 : -1))); draw(); }
    else if (e.key === "Enter" && idx >= 0 && items[idx]) { e.preventDefault(); go(items[idx].name); }
    else if (e.key === "Escape") close();
  });
  list.addEventListener("mousedown", e => { const li = e.target.closest("[data-i]"); if (li) { e.preventDefault(); go(items[Number(li.dataset.i)].name); } });
  document.addEventListener("click", e => { if (!e.target.closest(".hx-combo")) close(); });
  f.addEventListener("submit", e => { e.preventDefault(); go(inp.value.trim()); });
}
function bindContact() {
  const f = $("#ctForm"); if (!f) return;
  const build = () => {
    const name = $("#ctName").value.trim(), need = (f.querySelector("input[name=need]:checked") || {}).value || "", msg = $("#ctMsg").value.trim();
    $("#ctSend").href = waLink(`Halo Balai Lelang Kompas Jaya Properti, saya ${name || "-"}. Kebutuhan: ${need}.${msg ? " " + msg : ""}`);
    return name;
  };
  f.addEventListener("input", build); f.addEventListener("change", build); build();
  f.addEventListener("submit", e => e.preventDefault());
  $("#ctSend").addEventListener("click", e => { if (!build()) { e.preventDefault(); $("#ctErr").textContent = "Mohon isi nama Anda terlebih dahulu."; $("#ctName").focus(); } else $("#ctErr").textContent = ""; });
}

/* ---------- Profile ---------- */
function pageProfile() {
  const o = KJ.org;
  const nPos = 3 + o.divisions.reduce((n, d) => n + 1 + d.subs.length, 0);
  const person = (p, role, cls = "") => `<article class="sx-card ${cls}"><span class="sx-ph">${p.photo ? `<img src="${esc(p.photo)}" alt="Foto ilustrasi ${esc(p.pos)}" loading="lazy">` : ""}</span><span class="sx-t"><small>${esc(role)}</small><b>${esc(p.pos)}</b></span></article>`;
  const yrs = new Date().getFullYear() - 1999;
  const misIco = ["seal-check", "handshake", "users-three", "globe", "shield-check"], svcIco = ["file-text", "gavel", "house-line"];
  return `
  <section class="phero">
    <img src="assets/img/org-hero.jpg" alt="" data-hero-img>
    <div class="wrap">
      <nav class="crumb" aria-label="Breadcrumb"><a href="#home">Beranda</a><span>/</span><span aria-current="page">Profile</span></nav>
      <h1 data-split>${L("Profil")}${L("Perusahaan", "mute")}</h1>
      <p class="lead" data-rv>${esc(C.tagline)}. ${esc(C.motto)}.</p>
    </div>
  </section>

  <section class="ab" id="tentang" aria-labelledby="ab-h">
    <div class="wrap">
      <div class="ab-top"><p class="label br">Tentang Kami</p><p class="ab-est">Berdiri ${esc(C.founded)}</p></div>
      <h2 id="ab-h" class="ab-h" data-split>${L("Kompas Jaya")}${L("Properti", "mute")}</h2>
      <div class="ab-grid">
        <figure class="ab-ph"><img src="assets/img/k-jkt.jpg" alt="Kantor pusat Kompas Jaya Properti di Jakarta Selatan" loading="lazy" data-ab-img><figcaption>${I("map-pin")}Kantor pusat, Jakarta Selatan</figcaption></figure>
        <div class="ab-copy">
          <p class="ab-state" data-scrub>${esc(C.about[0])} ${esc(C.about[1])}</p>
          <p class="ab-note" data-blur>${esc(C.about[2])}</p>
        </div>
      </div>
      <ul class="ab-facts">
        <li><b><span data-count="2019" data-from="1999">2019</span></b><span>Tahun berdiri</span></li>
        <li><b><span data-count="${yrs}" data-from="0">${yrs}</span><sup>th</sup></b><span>Pengalaman lelang sejak 1999</span></li>
        <li><b><span data-count="${C.offices.length}" data-from="0">${C.offices.length}</span></b><span>Kantor layanan</span></li>
        <li><b><span data-count="${C.partners.length}" data-from="0">${C.partners.length}</span></b><span>Mitra lembaga keuangan</span></li>
      </ul>
    </div>
  </section>

  <section class="vx" id="visi-misi" aria-labelledby="vx-h" style="--n:${C.mission.length}">
    <div class="vx-stage">
      <span class="vx-big" aria-hidden="true">01</span>
      <div class="wrap vx-in">
        <h2 id="vx-h" class="sr">Visi dan Misi</h2>
        <div class="vx-vis">
          <p class="label br gold">Visi</p>
          <p class="vx-q" data-vq>${esc(C.vision)}</p>
          <p class="vx-sp">${I("star-four-fill")}<span>Semangat kami: <b>${esc(C.spirit)}</b></span></p>
        </div>
        <div class="vx-mis">
          <div class="vx-head"><p class="label br gold">Misi</p><p class="vx-count" aria-hidden="true"><b>01</b>/${pad(C.mission.length)}</p></div>
          <ol class="vx-list">${C.mission.map((m, i) => `<li class="vx-it${i ? "" : " on"}" data-vi="${i}"><span class="vx-n">${pad(i + 1)}</span><span class="vx-ico" aria-hidden="true">${I(misIco[i] || "check")}</span><p>${esc(m)}</p></li>`).join("")}</ol>
          <div class="vx-seg" aria-hidden="true">${C.mission.map(() => `<i><em></em></i>`).join("")}</div>
        </div>
      </div>
      <p class="vx-hint" aria-hidden="true">${I("arrow-down")} Gulir untuk misi berikutnya</p>
    </div>
  </section>

  <section class="sec sv" aria-labelledby="sv-h">
    <div class="wrap">
      <div class="sv-head">
        <div><p class="label br">Layanan Kami</p><h2 id="sv-h" data-split>${L("Satu pintu,")}${L("tiga tahap.", "mute")}</h2></div>
        <p class="sv-lead" data-blur>Kami mendampingi pemilik aset dan pembeli lelang dari persiapan dokumen sampai bantuan balik nama.</p>
      </div>
      <ol class="sv-list">${C.services.map((s, i) => `<li class="sv-row"><i class="sv-ln" aria-hidden="true"></i><span class="sv-n">${pad(i + 1)}</span><h3>${(([a, ...b]) => b.length ? `${esc(a)}<br>${esc(b.join(" "))}` : esc(a))(s.t.split(" "))}</h3><p>${esc(s.d)}</p><span class="sv-ico" aria-hidden="true">${I(svcIco[i] || "check")}</span></li>`).join("")}</ol>
    </div>
  </section>

  <section class="sec sx" id="struktur" aria-labelledby="sx-h">
    <div class="wrap">
      <div class="sx-head">
        <div><p class="label br">Struktur Organisasi</p><h2 id="sx-h" data-split>${L("Struktur")}${L("Organisasi", "mute")}</h2></div>
        <p class="sx-lead" data-blur>${nPos} posisi dalam ${o.divisions.length} divisi utama, dipimpin Direktur dan diawasi Dewan Komisaris.</p>
      </div>
      <div class="sx-body">
        <i class="sx-rail" aria-hidden="true"><em></em></i>
        <div class="sx-lv"><p class="sx-tag"><span>01</span>Pengawasan</p><div class="sx-row">${person({ pos: o.board, photo: o.boardPhoto }, "Mengawasi jalannya perusahaan", "hl")}</div></div>
        <div class="sx-lv"><p class="sx-tag"><span>02</span>Pimpinan</p><div class="sx-row">${person(o.director, "Memimpin perusahaan")}</div></div>
        <div class="sx-lv"><p class="sx-tag"><span>03</span>Operasional</p><div class="sx-row">${person(o.gm, "Koordinator operasional")}<div class="sx-staff"><small>Fungsi pendukung</small>${o.staff.map(x => `<span>${I("seal-check-fill")}${esc(x)}</span>`).join("")}</div></div></div>
        <div class="sx-lv"><p class="sx-tag"><span>04</span>Divisi</p><div class="sx-divs">${o.divisions.map((d, i) => `<div class="sx-div">
          ${person(d, "Divisi " + pad(i + 1))}
          <ul>${d.subs.map(x => `<li>${x.photo ? `<img src="${esc(x.photo)}" alt="" loading="lazy">` : "<i></i>"}<span><b>${esc(x.pos)}</b><small>${x.chain ? "Membawahi jabatan berikutnya" : "Melapor ke kepala divisi"}</small></span></li>`).join("")}</ul>
        </div>`).join("")}</div></div>
      </div>
      <p class="sx-note">Foto ilustrasi. Foto dan nama personel resmi menyusul dari perusahaan.</p>
    </div>
  </section>

  <section class="lgx" aria-labelledby="lg-h">
    <div class="wrap">
      <div class="lgx-head">
        <div><p class="label br gold">Legalitas</p><h2 id="lg-h" data-split>${L("Berizin &amp;")}${L("terpercaya.", "mute")}</h2></div>
        <p class="lgx-lead" data-blur>Kompas Jaya Properti memperoleh izin operasional sebagai balai lelang dari Kementerian Keuangan Republik Indonesia, dengan wilayah kerja seluruh Indonesia.</p>
      </div>
      <div class="lgx-cert">
        <div class="lgx-doc">
          <p class="lgx-k">${I("certificate")}Izin operasional balai lelang</p>
          <p class="lgx-no">${esc(C.license)}</p>
          <dl><div><dt>Ditetapkan</dt><dd>${esc(C.licenseDate)}</dd></div><div><dt>Diterbitkan oleh</dt><dd>Kementerian Keuangan RI</dd></div><div><dt>Wilayah kerja</dt><dd>Seluruh Indonesia</dd></div></dl>
        </div>
        <span class="lgx-seal" aria-hidden="true">
          <svg viewBox="0 0 200 200"><defs><path id="lgxc" d="M100 100m-74 0a74 74 0 1 1 148 0a74 74 0 1 1-148 0"/></defs><circle cx="100" cy="100" r="94"/><circle cx="100" cy="100" r="56"/><text><textPath href="#lgxc">KOMPAS JAYA PROPERTI · BALAI LELANG BERIZIN ·</textPath></text></svg>
          ${I("seal-check-fill")}
        </span>
      </div>
      <ol class="lgx-time"><i class="lgx-line" aria-hidden="true"><em></em></i>${C.legal.map((l, i) => `<li><span class="lgx-dot">${pad(i + 1)}</span><small>${esc(l.t)}</small><b>${esc(l.n)}</b><span>${esc(l.s)}</span></li>`).join("")}</ol>
    </div>
  </section>

  <section class="sec office-sec">
    <div class="wrap">
      <div class="of-head">
        <div><p class="label br">Kantor Kami</p><h2 data-split>${L("Lima kantor,")}${L("satu layanan.", "mute")}</h2></div>
        <p class="of-lead" data-blur>Klik nama kantor untuk melihat alamat lengkap, nomor telepon, dan petunjuk arah.</p>
      </div>
      <div class="ofl" id="ofl">
        ${C.offices.map((x, i) => { const last = x.label ? x.label.replace(/^Kantor\s+/i, "") : x.city; return `<div class="ofl-row" data-oi="${i}">
          <button class="ofl-btn" type="button" aria-expanded="false" aria-controls="ofp-${i}" data-cursor="Lihat alamat"><span class="ofl-n">${pad(i + 1)}</span><span class="ofl-c">Kantor <em>${esc(last)}</em>${i === 0 ? `<span class="ofl-tag">Pusat</span>` : ""}</span><span class="ofl-m"><b>${esc(x.city)}</b>${esc(x.type)}</span><span class="ofl-pl" aria-hidden="true">${I("plus")}</span></button>
          <div class="ofl-p" id="ofp-${i}" role="region"><div><div class="ofl-in">
            <div class="ofl-ph">${x.photo ? `<img src="${esc(x.photo)}" alt="" loading="lazy">` : ""}</div>
            <div class="ofl-addr"><span>${I("map-pin")}${esc(x.addr)}</span><span>${I("phone")}${esc(x.tel)}</span></div>
            <a class="btn btn-dark" href="${esc(safeUrl(x.map))}" target="_blank" rel="noopener">Buka di Google Maps ${AR}</a>
          </div></div></div>
        </div>`; }).join("")}
      </div>
      <div class="ofl-float" id="oflFloat" aria-hidden="true">${C.offices.map(x => x.photo ? `<img src="${esc(x.photo)}" alt="">` : "<img alt=''>").join("")}</div>
    </div>
  </section>
  ${ctaSection()}`;
}
function bindProfile() {
  const rows = $$(".ofl-row"); if (!rows.length) return;
  rows.forEach(r => $(".ofl-btn", r).onclick = () => {
    const open = !r.classList.contains("open");
    rows.forEach(x => { x.classList.remove("open"); $(".ofl-btn", x).setAttribute("aria-expanded", "false"); });
    if (open) { r.classList.add("open"); $(".ofl-btn", r).setAttribute("aria-expanded", "true"); }
    setTimeout(() => window.ScrollTrigger && ScrollTrigger.refresh(), 600);
  });
  /* floating photo follows the pointer over the list (desktop only) */
  const fl = $("#oflFloat"), list = $("#ofl");
  if (!fl || !window.gsap || !matchMedia("(hover: hover) and (pointer: fine)").matches || innerWidth < 768) return;
  const qx = gsap.quickTo(fl, "x", { duration: .5, ease: "power3" }), qy = gsap.quickTo(fl, "y", { duration: .5, ease: "power3" }), qr = gsap.quickTo(fl, "rotate", { duration: .6, ease: "power3" });
  let lx = 0, shown = false;
  const X = e => e.clientX + 28, Y = e => e.clientY - 140;
  /* the photo waits hidden at the page corner, so jump it to the pointer before it fades in instead of sliding over from there */
  const place = e => { if (shown) return; shown = true; gsap.set(fl, { x: X(e), y: Y(e), rotate: 0 }); qx(X(e), X(e)); qy(Y(e), Y(e)); qr(0, 0); lx = e.clientX; };
  list.addEventListener("pointermove", e => { if (!shown) return place(e); qx(X(e)); qy(Y(e)); qr(gsap.utils.clamp(-8, 8, (e.clientX - lx) * .4)); lx = e.clientX; });
  rows.forEach((r, i) => {
    r.addEventListener("pointerenter", e => { place(e); $$("img", fl).forEach((im, k) => im.classList.toggle("on", k === i)); gsap.to(fl, { opacity: 1, scale: 1, duration: .4, ease: "power3.out", overwrite: "auto" }); });
  });
  list.addEventListener("pointerleave", () => { shown = false; gsap.to(fl, { opacity: 0, scale: .85, duration: .3, overwrite: "auto" }); });
}
/* ---------- List Asset ---------- */
const LS = { owner: "all", cat: "", prov: "", stat: "", sort: "near", shown: 12, q: "" };
function pageList() {
  return `
  <section class="phero">
    <img src="assets/img/list-hero.jpg" alt="" data-hero-img>
    <div class="wrap">
      <nav class="crumb" aria-label="Breadcrumb"><a href="#home">Beranda</a><span>/</span><span aria-current="page">Aset</span></nav>
      <h1 data-split>${L("Lelang")}${L("Online", "mute")}</h1>
      <p class="lead" data-reveal>Informasi aset lelang dari Bank BRI, Bank KB Bukopin, PT Murni Aldana Manajemen, dan mitra lainnya.</p>
    </div>
  </section>
  <div class="cat-wrap">
    <div class="filters" id="filters"><div class="wrap" id="filtersIn">
      <div class="ftop">
        <form class="fsrch" role="search" id="fsrch" onsubmit="return false">
          <label class="vh" for="fq">Cari aset menurut nama, kota, atau pemilik</label>${I("magnifying-glass")}
          <input id="fq" type="search" placeholder="Cari aset atau kota" autocomplete="off" enterkeyhint="search" spellcheck="false" value="${esc(LS.q)}">
          <button type="button" class="fq-x" id="fqx" aria-label="Hapus kata kunci" ${LS.q ? "" : "hidden"}>${I("x")}</button>
        </form>
        <button class="ftoggle" type="button" id="ftog" aria-haspopup="dialog" aria-expanded="false"></button>
      </div>
      <div class="fbot">
        <div class="fchips-w"><div class="fchips" id="fchips" role="group" aria-label="Pemilik aset"></div></div>
        <div class="fsum" id="fsum" aria-live="polite" hidden></div>
      </div>
    </div></div>
    <section class="cat-sec"><div class="wrap"><div id="results"></div></div></section>
  </div>
  ${ctaSection()}`;
}
function renderFilters() {
  const all = allAssets();
  const owners = [...new Set(all.map(a => a.owner))].sort((a, b) => a === "Lainnya" ? 1 : b === "Lainnya" ? -1 : a.localeCompare(b));
  const cnt = o => all.filter(a => a.owner === o).length;
  const chips = $("#fchips"), n = fpActive(LS);
  chips.innerHTML = `<button class="fchip" type="button" data-owner="all" aria-pressed="${LS.owner === "all"}">Semua <small>${all.length}</small></button>
      ${owners.map(o => `<button class="fchip" type="button" data-owner="${esc(o)}" aria-pressed="${LS.owner === o}">${esc(o)} <small>${cnt(o)}</small></button>`).join("")}`;
  const t = $("#ftog");
  t.innerHTML = `${I("funnel")}<span class="ftog-l">Filter <span>&amp; urutkan</span></span>${n ? `<span class="fbadge" aria-hidden="true">${n}</span>` : ""}`;
  t.setAttribute("aria-label", n ? `Filter dan urutkan, ${n} aktif` : "Filter dan urutkan");
  const on = $("#fchips [aria-pressed=true]");
  if (on && chips.scrollWidth > chips.clientWidth) chips.scrollLeft = Math.max(0, on.offsetLeft - chips.offsetLeft - 24);
  fchipsEdge();
}
const fchipsEdge = () => { const c = $("#fchips"); if (!c) return; const w = c.parentElement; w.classList.toggle("f-l", c.scrollLeft > 4); w.classList.toggle("f-r", c.scrollLeft + c.clientWidth < c.scrollWidth - 4); };
const toResults = () => { const f = $("#filters"), r = $("#fsum") && $("#fsum").parentElement; if (!f || !r) return; const gap = r.getBoundingClientRect().top - f.getBoundingClientRect().bottom - 12; if (gap < 0) scrollBy({ top: gap, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
const fBusy = () => LS.owner !== "all" || fpActive(LS) > 0 || !!LS.q.trim();
function fSummary(n) {
  const el = $("#fsum"); if (!el) return;
  if (!fBusy()) { el.hidden = true; el.innerHTML = ""; return; }
  const q = LS.q.trim().replace(/\s+/g, " ");
  el.hidden = false;
  el.innerHTML = `<p><b>${n}</b> aset ditemukan${q ? ` untuk <q>${esc(q)}</q>` : ""}</p><span class="fsum-dot" aria-hidden="true"></span><button class="clear" type="button" id="fclear">Reset</button>`;
}
const fpActive = st => [st.cat, st.prov, st.stat, st.sort !== "near"].filter(Boolean).length;
const fNorm = v => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const matchAssets = st => { const words = fNorm(st.q).split(/\s+/).filter(Boolean); return allAssets().filter(a => { if (!((st.owner === "all" || a.owner === st.owner) && (!st.cat || a.category === st.cat) && (!st.prov || a.province === st.prov) && (!st.stat || status(a).k === st.stat))) return false; if (!words.length) return true; const hay = fNorm([a.title, a.name, a.address, a.city, a.province, a.owner, a.category, a.code].join(" ")); return words.every(w => hay.includes(w)); }); };
function renderResults() {
  let list = matchAssets(LS);
  fSummary(list.length);
  const box = $("#results");
  if (!list.length) { box.innerHTML = `<div class="noresult fadein"><h3>Tidak ada aset yang cocok.</h3><p>${LS.q.trim() ? "Periksa ejaan atau coba kata lain, misalnya nama kota." : "Coba ubah atau reset filter."}</p></div>`; return; }
  let html = "";
  const more = n => n > LS.shown ? `<div class="loadmore"><button class="btn btn-ghost on-light" type="button" id="more">Muat lebih banyak (${n - LS.shown})</button></div>` : "";
  if (LS.sort === "latest") {
    list.sort(byDateDesc);
    html = `<div class="cards fadein">${list.slice(0, LS.shown).map(a => card(a)).join("")}</div>${more(list.length)}`;
  } else {
    const act = list.filter(isActive).sort(byStartAsc);
    const tba = list.filter(a => status(a).k === "tba");
    const ended = list.filter(a => status(a).k === "ended").sort(byDateDesc);
    const head = act.concat(tba);
    let budget = LS.shown;
    const take = arr => { const r = arr.slice(0, Math.max(0, budget)); budget -= r.length; return r; };
    const h1 = take(head), h2 = take(ended);
    html += `<div class="cat-group"><h2>Jadwal mendatang <small>${head.length} aset</small></h2>${h1.length ? `<div class="cards fadein">${h1.map(a => card(a)).join("")}</div>` : `<p class="mute" style="max-width:60ch">Belum ada jadwal lelang mendatang yang dipublikasikan untuk filter ini. <a class="link" href="${waLink("Halo Balai Lelang Kompas Jaya Properti, saya ingin menanyakan jadwal lelang berikutnya.")}" target="_blank" rel="noopener">Tanya tim kami <span>${I("arrow-up-right-bold")}</span></a></p>`}</div>`;
    if (ended.length) html += `<div class="cat-group"><h2>Telah berakhir <small>${ended.length} aset · arsip</small></h2>${h2.length ? `<div class="cards c4 fadein">${h2.map(a => card(a)).join("")}</div>` : ""}</div>`;
    html += more(list.length);
  }
  box.innerHTML = html;
}
function bindList() {
  renderFilters(); renderResults();
  const qi = $("#fq"), qx = $("#fqx");
  let qt;
  const setQ = (v, now) => { clearTimeout(qt); qx.hidden = !v; const go = () => { if (LS.q === v) return; LS.q = v; LS.shown = 12; renderResults(); toResults(); }; now ? go() : (qt = setTimeout(go, 180)); };
  qi.addEventListener("input", () => setQ(qi.value));
  qi.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); setQ(qi.value, true); qi.blur(); } else if (e.key === "Escape" && qi.value) { e.preventDefault(); qi.value = ""; setQ("", true); } });
  qx.addEventListener("click", () => { qi.value = ""; setQ("", true); qi.focus(); });
  $("#fchips").addEventListener("scroll", fchipsEdge, { passive: true });
  addEventListener("resize", fchipsEdge, { passive: true });
  $("#filters").addEventListener("click", e => {
    const b = e.target.closest("[data-owner]");
    if (b) { LS.owner = b.dataset.owner; LS.shown = 12; renderFilters(); renderResults(); toResults(); return; }
    if (e.target.closest("#ftog")) fpOpen();
  });
  $("#fsum").addEventListener("click", e => { if (!e.target.closest("#fclear")) return; clearTimeout(qt); Object.assign(LS, { owner: "all", cat: "", prov: "", stat: "", sort: "near", q: "", shown: 12 }); qi.value = ""; qx.hidden = true; renderFilters(); renderResults(); toResults(); qi.focus({ preventScroll: true }); });
  $("#results").addEventListener("click", e => { if (e.target.closest("#more")) { LS.shown += 12; renderResults(); } });
}

/* ---------- Filter & urutkan: pop up (centred on desktop, bottom sheet on phones) ---------- */
const FP = { el: null, d: null, ret: null, t: null };
function fpGroup(name, label, cur, opts) {
  return `<fieldset class="flt-g"><legend>${label}</legend><div>${opts.map(([v, t]) => `<label><input type="radio" name="flt-${name}" value="${esc(v)}" ${v === cur ? "checked" : ""}><span>${esc(t)}</span></label>`).join("")}</div></fieldset>`;
}
function fpBody() {
  const all = allAssets(), d = FP.d;
  const cats = [...new Set(all.map(a => a.category))].sort();
  const provs = [...new Set(all.map(a => a.province).filter(Boolean))].sort();
  return fpGroup("sort", "Urutkan", d.sort, [["near", "Tanggal terdekat"], ["latest", "Tanggal terbaru"]])
    + fpGroup("stat", "Status lelang", d.stat, [["", "Semua status"]].concat(["soon", "upcoming", "live", "ended", "tba"].map(k => [k, ST[k]])))
    + fpGroup("cat", "Jenis aset", d.cat, [["", "Semua jenis"]].concat(cats.map(c => [c, c])))
    + fpGroup("prov", "Lokasi", d.prov, [["", "Semua lokasi"]].concat(provs.map(c => [c, c])));
}
function fpSync() {
  const n = matchAssets(FP.d).length, go = $("#fltGo"), rs = $("#fltReset");
  go.textContent = n ? `Tampilkan ${n} aset` : "Tidak ada aset yang cocok";
  go.disabled = !n;
  rs.disabled = !fpActive(FP.d);
}
function fpOpen() {
  if (FP.el) return;
  FP.d = { ...LS }; FP.ret = document.activeElement;
  const el = document.createElement("div");
  el.className = "flt"; el.id = "flt";
  el.innerHTML = `<div class="flt-scrim" data-fpx></div>
  <div class="flt-card" role="dialog" aria-modal="true" aria-labelledby="fltT" tabindex="-1">
    <header class="flt-top"><span class="flt-grip" aria-hidden="true"></span><h2 id="fltT">Filter &amp; urutkan</h2><button type="button" class="flt-x" data-fpx aria-label="Tutup filter">${I("x")}</button></header>
    <div class="flt-body" id="fltBody">${fpBody()}</div>
    <footer class="flt-foot"><button type="button" class="flt-reset" id="fltReset">Reset</button><button type="button" class="btn btn-dark flt-go" id="fltGo"></button></footer>
  </div>`;
  document.body.appendChild(el); FP.el = el;
  const sb = innerWidth - document.documentElement.clientWidth;
  document.documentElement.style.setProperty("--sbw", sb + "px");
  document.documentElement.classList.add("flt-open");
  $("#ftog") && $("#ftog").setAttribute("aria-expanded", "true");
  fpSync();
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
  setTimeout(() => { const f = $("input:checked", el) || $(".flt-x", el); f && f.focus({ preventScroll: true }); }, reduce ? 0 : 80);
  el.addEventListener("click", e => {
    if (e.target.closest("[data-fpx]")) return fpClose();
    if (e.target.closest("#fltReset")) { Object.assign(FP.d, { cat: "", prov: "", stat: "", sort: "near" }); $("#fltBody").innerHTML = fpBody(); fpSync(); $("#fltGo").focus(); return; }
    if (e.target.closest("#fltGo")) { Object.assign(LS, { cat: FP.d.cat, prov: FP.d.prov, stat: FP.d.stat, sort: FP.d.sort, shown: 12 }); fpClose(); renderFilters(); renderResults(); toResults(); const t = $("#ftog"); t && t.focus({ preventScroll: true }); }
  });
  el.addEventListener("change", e => { const m = /^flt-(\w+)$/.exec(e.target.name || ""); if (!m) return; FP.d[m[1]] = e.target.value; fpSync(); });
  /* drag the sheet's header down to close it on phones */
  const top = $(".flt-top", el), card = $(".flt-card", el);
  let y0 = null, dy = 0;
  top.addEventListener("pointerdown", e => { if (e.pointerType === "mouse" || e.target.closest("button")) return; y0 = e.clientY; dy = 0; card.style.transition = "none"; top.setPointerCapture(e.pointerId); });
  top.addEventListener("pointermove", e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); card.style.transform = `translateY(${dy}px)`; });
  const end = () => { if (y0 == null) return; y0 = null; card.style.transition = ""; card.style.transform = ""; if (dy > 90) fpClose(); };
  top.addEventListener("pointerup", end); top.addEventListener("pointercancel", end);
}
function fpClose(now) {
  const el = FP.el; if (!el) return;
  FP.el = null;
  document.documentElement.classList.remove("flt-open");
  const t = $("#ftog"); t && t.setAttribute("aria-expanded", "false");
  const r = FP.ret; FP.ret = null;
  if (now || reduce) el.remove(); else { el.classList.remove("on"); setTimeout(() => el.remove(), 380); }
  if (!now && r && document.contains(r)) r.focus({ preventScroll: true });
}
function fpTrap(e) {
  const f = $$("button:not([disabled]),input:checked", FP.el).filter(x => x.offsetParent !== null);
  if (!f.length) return;
  const a = f[0], z = f[f.length - 1];
  if (e.shiftKey && (document.activeElement === a || document.activeElement === $(".flt-card", FP.el))) { e.preventDefault(); z.focus(); }
  else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
}

/* ---------- Asset detail ---------- */
let cdTimer = null;
const ASK_TOPICS = [["Jadwal & cara ikut", "jadwal dan cara mengikuti lelangnya"], ["Dokumen & kondisi", "dokumen dan kondisi asetnya"], ["Nilai limit & jaminan", "nilai limit dan uang jaminannya"], ["Lainnya", ""]];
const askMsg = (a, i) => `Halo Balai Lelang Kompas Jaya Properti, saya ingin menanyakan aset "${a.title}"${a.lot ? ` (kode lot ${a.lot})` : ""} di website Kompas Jaya Properti.${ASK_TOPICS[i][1] ? ` Saya ingin tahu ${ASK_TOPICS[i][1]}.` : ""}`;
function pageAsset(a) {
  const s = status(a), t = times(a);
  const p = a.date ? parts(a.date) : null;
  const isProp = /tanah|bangunan|rumah|ruko|apartemen|gudang|properti/i.test(a.category);
  const spec = [];
  const SI = { "Jenis properti": "house-line", "Kategori": "tag", "Luas tanah": "ruler", "Luas bangunan": "arrows-out", "Jumlah lantai": "buildings", "Kamar tidur": "house-line", "Bukti kepemilikan": "certificate", "Bank / PT": "briefcase", "Alamat": "map-pin", "Keterangan": "info", "Merek / tipe": "tag", "Tahun": "calendar-blank" };
  const add = (k, v, wide) => { if (v) spec.push(`<div class="${wide ? "wide" : ""}"><dt>${I(SI[k] || "info")}${k}</dt><dd>${esc(v)}</dd></div>`); };
  add(isProp ? "Jenis properti" : "Kategori", a.category);
  if (isProp) { add("Luas tanah", a.landArea); add("Luas bangunan", a.buildingArea); add("Jumlah lantai", a.floors); add("Kamar tidur", a.bedrooms); add("Bukti kepemilikan", a.certificate); }
  else { add("Merek / tipe", a.brand); add("Tahun", a.year); add("Bukti kepemilikan", a.certificate); }
  add("Bank / PT", ownerLabel(a)); add("Alamat", [a.address, a.city, a.province].filter(Boolean).join(", "), true);
  if (a.description) add("Keterangan", a.description, true);
  const docs = (a.docs || []).filter(d => d.img || safeUrl(d.url));
  const msg = `Halo Balai Lelang Kompas Jaya Properti, saya ingin menanyakan aset "${a.title}"${a.lot ? ` (kode lot ${a.lot})` : ""} di website Kompas Jaya Properti.`;
  const rel = allAssets().filter(x => x.id !== a.id).map(x => ({ x, w: (x.owner === a.owner ? 3 : 0) + (x.category === a.category ? 2 : 0) + (isActive(x) ? 1 : 0) })).sort((m, n) => n.w - m.w || byDateDesc(m.x, n.x)).slice(0, 3).map(m => m.x);
  const kv = [["Metode", a.method, "gavel"], ["Penyelenggara", a.organizer, "buildings"], ["Platform", a.platform, "globe"], ["Batas setor jaminan", a.depositDeadline ? fmtDate(a.depositDeadline) : "", "wallet"], ["Kode lot", a.lot, "hash"], ["Status", s.label, "info"]].filter(r => r[1]);
  const q = encodeURIComponent([a.address, a.city, a.province].filter(Boolean).join(", "));
  return `
  <section class="dhero ${s.k === "ended" ? "ended" : ""}">
    <img src="${esc(a.photos?.[0] || "assets/img/papan.jpg")}"${srcsetOf(a.photos?.[0]) ? ` srcset="${srcsetOf(a.photos[0])}" sizes="100vw"` : ""} alt="" data-hero-img>
    <div class="wrap">
      <nav class="crumb" aria-label="Breadcrumb"><a href="#home">Beranda</a><span>/</span><a href="#aset">Aset</a><span>/</span><span aria-current="page">Detail Aset</span></nav>
      <h1 data-reveal>${esc(a.title)}</h1>
      <div class="dmeta" data-reveal>
        <div><span class="label">Kategori</span><b>${esc(a.category)}</b></div>
        <div><span class="label">Bank / PT</span><b>${esc(ownerLabel(a))}</b></div>
        <div><span class="label">Lokasi</span><b>${esc(locLabel(a) || a.address || "—")}</b></div>
        <div class="dmeta-st"><span class="label">Status</span><span class="badge s-${s.k}">${s.label}</span></div>
      </div>
    </div>
  </section>

  <section class="sec" style="padding-top:clamp(28px,4vw,56px)"><div class="wrap dmain">
    <div>
      <div class="gal-main">
        <div class="gal-track" id="galTrack" tabindex="0" aria-label="Galeri foto aset, gunakan panah kiri dan kanan">
          ${a.photos.map((ph, i) => `<button type="button" data-open="${i}" aria-label="Perbesar foto ${i + 1}"><img src="${esc(IMG(ph, 1920))}"${srcsetOf(ph) ? ` srcset="${srcsetOf(ph)}" sizes="(min-width: 1100px) 66vw, 100vw"` : ""} alt="Foto ${i + 1}: ${esc(a.title)}" ${i ? 'loading="lazy"' : ""}></button>`).join("")}
        </div>
        ${a.photos.length > 1 ? `<div class="gal-ctrl"><button type="button" data-g="-1" aria-label="Foto sebelumnya">${I("caret-left")}</button><span id="galN">1 / ${a.photos.length}</span><button type="button" data-g="1" aria-label="Foto berikutnya">${I("caret-right")}</button></div>` : ""}
      </div>
      ${a.photos.length > 1 ? `<div class="gal-thumbs">${a.photos.map((ph, i) => `<button type="button" data-thumb="${i}" aria-label="Foto ${i + 1}" aria-current="${i === 0}"><img src="${esc(IMG(ph, 480))}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}
    </div>
    <aside class="ainfo" aria-label="Informasi lelang">
      <p class="label">Jadwal lelang</p>
      ${p ? `<div class="adate"><b>${pad(p.d)}</b><div>${MONL[p.m - 1]} ${p.y}<small>${I("clock")} ${DAY[p.wd]} · ${esc(timeStr(a))}</small></div></div>` : `<div class="adate"><b>—</b><div>Jadwal belum dikonfirmasi<small>Tanggal akan diumumkan</small></div></div>`}
      <div id="cd"></div>
      <dl class="kv">${kv.map(r => `<div><dt>${I(r[2])}${r[0]}</dt><dd>${esc(r[1])}</dd></div>`).join("")}</dl>
      <div class="price"><span class="label">Nilai limit</span>${a.limit ? `<b>${rupiah(a.limit)}</b>${a.deposit ? `<small>Uang jaminan ${rupiah(a.deposit)}</small>` : ""}` : `<b style="font-size:18px;white-space:normal">Diumumkan bersama pengumuman resmi</b>`}</div>
      <a class="btn btn-gold btn-plain" href="${waLink(msg)}" target="_blank" rel="noopener">Tanya Aset via WhatsApp</a>
    </aside>
  </div></section>

  <section class="dsec"><div class="wrap dsec-g">
    <div><p class="label br">Informasi Aset</p><h2 data-split style="margin-top:14px">${L("Detail")}${L("Aset")}</h2></div>
    <dl class="specs" data-reveal>${spec.join("")}</dl>
  </div></section>

  <section class="dsec"><div class="wrap dsec-g">
    <div><p class="label br">Lokasi</p><h2 data-split style="margin-top:14px">${L("Lokasi")}</h2></div>
    <div class="locbox" data-reveal>
      <div class="specs" style="grid-template-columns:1fr">
        <div><dt>Alamat</dt><dd>${esc(a.address || "—")}</dd></div>
        <div><dt>Kota / kabupaten</dt><dd>${esc(a.city || "—")}</dd></div>
        <div><dt>Provinsi</dt><dd>${esc(a.province || "—")}</dd></div>
      </div>
      <div class="locmap">
        <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="gp" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M26 0H0V26" fill="none" stroke="#d3d3cf" stroke-width="1"/></pattern></defs><rect width="400" height="260" fill="url(#gp)"/><path d="M-10 190 C80 150 140 210 230 160 S360 90 420 120" fill="none" stroke="#c9c9c4" stroke-width="10"/><path d="M120 -10 L170 280" stroke="#c9c9c4" stroke-width="6"/><circle cx="200" cy="112" r="34" fill="rgba(185,154,98,.18)"/><path d="M200 132s-18-16-18-30a18 18 0 0 1 36 0c0 14-18 30-18 30z" fill="#080A0B"/><circle cx="200" cy="102" r="6" fill="#B99A62"/></svg>
        <a class="link" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">Cari alamat di Google Maps <span>${UP}</span></a>
        <p>Peta tampil setelah koordinat lokasi diverifikasi.</p>
      </div>
    </div>
  </div></section>

  <section class="dsec"><div class="wrap dsec-g">
    <div><p class="label br">Dokumen</p><h2 data-split style="margin-top:14px">${L("Dokumen &amp;")}${L("Persyaratan")}</h2></div>
    <div data-reveal>
      ${docs.length ? `<div class="docs">${docs.map((d, i) => d.img ? `<button type="button" class="doc" data-doc="${i}"><i>${I("image")}</i><div><b>${esc(d.label)}</b><span>Lihat dokumen resmi yang dipublikasikan</span></div></button>` : `<a class="doc" href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener"><i>${I("file-text")}</i><div><b>${esc(d.label)}</b><span>Buka tautan resmi</span></div></a>`).join("")}</div>`
        : `<p class="body mute">Dokumen belum dipublikasikan. Hubungi tim kami untuk informasinya.</p>`}
      <div class="req">
        <div><b>Uang jaminan</b><p>Wajib disetor${a.depositDeadline ? ` paling lambat ${fmtDate(a.depositDeadline)}` : " sesuai pengumuman"}.</p></div>
        <div><b>Kondisi apa adanya</b><p>Periksa fisik dan dokumen aset sebelum menawar.</p></div>
        <div><b>Pajak &amp; bea</b><p>Mengikuti ketentuan. Daftar via ${esc(a.platform || "lelang.go.id")}.</p></div>
      </div>
    </div>
  </div></section>

  <section class="sec ask" aria-labelledby="ask-h"><div class="wrap ct-grid">
    <div class="ct-left">
      <p class="label br">Tanya Aset</p>
      <h2 id="ask-h" data-split>${L("Tertarik dengan")}${L("aset ini?", "mute")}</h2>
      <p class="lead">Tim kami bantu menjelaskan jadwal, dokumen, dan cara ikut lelang untuk aset ini.</p>
      <ol class="ask-steps">
        <li><b>01</b><span>Pilih hal yang ingin ditanyakan</span></li>
        <li><b>02</b><span>Kirim pesan lewat WhatsApp</span></li>
        <li><b>03</b><span>Tim kami membalas pertanyaan Anda</span></li>
      </ol>
      <div class="ct-mini">
        <div><small>WhatsApp</small><a href="${waLink()}" target="_blank" rel="noopener">${C.waLabel}</a></div>
        <div><small>Telepon kantor</small><a href="tel:02182850836">${C.phone}</a></div>
      </div>
    </div>
    <div class="ct-form ask-card">
      <div class="ask-asset">
        <img src="${esc(IMG(a.photos?.[0] || "assets/img/papan.jpg", 480))}" alt="" loading="lazy">
        <div><small>Aset yang ditanyakan</small><b>${esc(a.title)}</b><span>${esc([locLabel(a), p ? fmtDate(a.date) : "Jadwal menyusul"].filter(Boolean).join(" · "))}</span></div>
      </div>
      <fieldset class="ct-needs ask-topics"><legend>Yang ingin ditanyakan</legend>${ASK_TOPICS.map((n, i) => `<label><input type="radio" name="askTopic" value="${i}" ${i === 0 ? "checked" : ""}><span>${n[0]}</span></label>`).join("")}</fieldset>
      <a class="btn btn-gold btn-plain" id="askSend" href="${waLink(askMsg(a, 0))}" target="_blank" rel="noopener">Tanya Aset via WhatsApp</a>
      <small class="ct-note">Membuka WhatsApp ke ${C.waLabel} dengan pesan yang sudah terisi.${a.contact ? ` Kontak pada brosur: ${esc(a.contact)}.` : ""}</small>
      <small class="ct-note">Website ini tidak menerima penawaran atau pembayaran.</small>
    </div>
  </div></section>

  ${rel.length ? `<section class="sec gray"><div class="wrap">
    <div class="shead"><div class="side"><p class="label br">Aset Terkait</p><p>Dari Bank/PT atau kategori yang sama.</p></div><h2 data-split>${L("Lihat Juga")}</h2></div>
    <div class="cards c3" data-stagger>${rel.map(x => card(x)).join("")}</div>
    <div class="more-row"><p class="mute">Lihat seluruh aset di katalog</p><a class="btn btn-dark" href="#aset">Kembali ke Aset ${AR}</a></div>
  </div></section>` : ""}`;
}
function bindAsset(a) {
  const track = $("#galTrack"), n = a.photos.length;
  let idx = 0;
  const go = i => { idx = (i + n) % n; track.scrollTo({ left: track.clientWidth * idx, behavior: reduce ? "auto" : "smooth" }); };
  const sync = () => { const i = Math.round(track.scrollLeft / track.clientWidth); idx = i; const g = $("#galN"); if (g) g.textContent = `${i + 1} / ${n}`; $$("[data-thumb]").forEach((b, k) => b.setAttribute("aria-current", k === i)); };
  track.addEventListener("scroll", () => { clearTimeout(track._t); track._t = setTimeout(sync, 80); });
  track.addEventListener("keydown", e => { if (e.key === "ArrowRight") { e.preventDefault(); go(idx + 1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(idx - 1); } });
  $$("[data-g]").forEach(b => b.onclick = () => go(idx + Number(b.dataset.g)));
  $$("[data-thumb]").forEach(b => b.onclick = () => go(Number(b.dataset.thumb)));
  $$("[data-open]").forEach(b => b.onclick = () => lightbox(a.photos.map((src, i) => ({ src, cap: `${a.title} — foto ${i + 1} dari ${n}` })), Number(b.dataset.open), b));
  const docs = (a.docs || []).filter(d => d.img || safeUrl(d.url));
  $$("[data-doc]").forEach(b => b.onclick = () => { const d = docs[Number(b.dataset.doc)]; lightbox([{ src: d.img, cap: d.label }], 0, b); });
  const cd = $("#cd");
  const tick = () => {
    const s = status(a), t = times(a);
    if (s.k === "tba" || !t) { cd.innerHTML = `<div class="cd-state">Jadwal belum dikonfirmasi. Hitung mundur tampil setelah tanggal lelang ditetapkan.</div>`; return stop(); }
    if (s.k === "ended") { cd.innerHTML = `<div class="cd-state"><b>Lelang telah berakhir</b> pada ${fmtDate(a.date, true)}. Hubungi kami untuk informasi aset serupa.</div>`; return stop(); }
    if (s.k === "live") { const [hh, mi] = (a.timeEnd || a.time || "00:00").split(":").map(Number); const em = a.timeEnd ? hh * 60 + mi : hh * 60 + mi + 60; cd.innerHTML = `<div class="cd-state"><b>Lelang sedang berlangsung</b>${a.time ? ` hingga sekitar ${pad(Math.floor(em / 60) % 24)}:${pad(em % 60)} WIB` : ""}.</div>`; return; }
    let d = Math.max(0, t.start - Date.now());
    const D = Math.floor(d / 864e5); d -= D * 864e5; const H = Math.floor(d / 36e5); d -= H * 36e5; const M = Math.floor(d / 6e4); const S = Math.floor((d - M * 6e4) / 1000);
    cd.innerHTML = `<div class="cd" role="timer" aria-label="Hitung mundur menuju lelang">${[[D, "Hari"], [H, "Jam"], [M, "Menit"], [S, "Detik"]].map(x => `<div><b>${pad(x[0])}</b><span>${x[1]}</span></div>`).join("")}</div>`;
  };
  const stop = () => { clearInterval(cdTimer); cdTimer = null; };
  tick(); if (!["ended", "tba"].includes(status(a).k)) cdTimer = setInterval(tick, 1000);
  const send = $("#askSend");
  $$("input[name=askTopic]").forEach(r => r.onchange = () => { send.href = waLink(askMsg(a, Number(r.value))); });
}

/* ---------- Berita ---------- */
function pageNews() {
  const ns = news();
  return `
  <section class="phero">
    <img src="assets/img/news-hero.jpg" alt="" data-hero-img>
    <div class="wrap">
      <nav class="crumb" aria-label="Breadcrumb"><a href="#home">Beranda</a><span>/</span><span aria-current="page">Berita</span></nav>
      <h1 data-split>${L("Berita")}${L("Kompas Jaya", "mute")}</h1>
      <p class="lead" data-reveal>Kerja sama, kegiatan, dan artikel seputar lelang.</p>
    </div>
  </section>
  <section class="sec"><div class="wrap">
    ${ns.length ? `${bento(ns)}
    ${ns.length > 6 ? `<div class="cat-group" style="margin-top:clamp(40px,5vw,72px)"><h2>Arsip berita <small>${ns.length - 6} artikel</small></h2><div class="cards c3" data-stagger>${ns.slice(6).map(n => ncard(n)).join("")}</div></div>` : ""}` : `<p class="mute">Belum ada berita.</p>`}
  </div></section>
  ${ctaSection()}`;
}
function pageArticle(n) {
  const ns = news();
  const rel = ns.filter(x => x.id !== n.id).sort((a, b) => (b.category === n.category) - (a.category === n.category)).slice(0, 3);
  return `
  <section class="art-hero"><div class="wrap">
    <nav class="crumb" aria-label="Breadcrumb"><a href="#home">Beranda</a><span>/</span><a href="#berita">Berita</a><span>/</span><span aria-current="page">Artikel</span></nav>
    <h1 data-split>${esc(n.title)}</h1>
    <div class="ncard"><div class="meta"><span class="label">${esc(n.category || "Artikel")}</span><span class="label">${fmtDate(n.date, true)}</span></div></div>
  </div></section>
  <div class="wrap">${n.logo ? `<div class="art-img ph-type" data-clip><span>${esc(n.partner || "Kemitraan")}</span><small>Kemitraan</small></div>` : `<div class="art-img" data-clip><img src="${esc(n.thumb || "assets/img/papan.jpg")}" alt="Foto kegiatan"></div>`}</div>
  <div class="wrap"><div class="art-body">
    <aside class="art-side">
      <a class="link back" href="#berita"><span>${I("arrow-left-bold")}</span> Kembali ke Berita</a>
      <div><p class="label">Diterbitkan</p><p>${fmtDate(n.date, true)}</p></div>
      <div><p class="label">Kategori</p><p>${esc(n.category || "Artikel")}</p></div>
    </aside>
    <article class="prose">${String(n.body || n.excerpt || "").split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join("")}
      ${safeUrl(n.source) ? `<p class="src">Ringkasan artikel resmi Kompas Jaya Properti. <a href="${esc(n.source)}" target="_blank" rel="noopener">Baca artikel asli ${UP}</a></p>` : ""}
    </article>
    <div></div>
  </div></div>
  ${rel.length ? `<section class="sec gray"><div class="wrap">
    <div class="shead"><div class="side"><p class="label br">Berita Terkait</p></div><h2 data-split>${L("Berita Lainnya")}</h2></div>
    <div class="cards c3" data-stagger>${rel.map(x => ncard(x)).join("")}</div>
    <div class="more-row"><p class="mute">${ns.length} artikel</p><a class="btn btn-ghost on-light" href="#berita">Lihat Semua Berita</a></div>
  </div></section>` : ""}
  ${ctaSection()}`;
}

/* ---------- 404 ---------- */
const page404 = () => `<section class="phero"><div class="wrap"><p class="label br gold">404</p><h1>Halaman tidak ditemukan</h1><p class="lead">Aset atau halaman ini mungkin sudah dihapus.</p><div style="margin-top:28px;display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-light" href="#home">Ke Beranda ${AR}</a><a class="btn btn-ghost" href="#aset">Lihat Aset</a></div></div></section>`;

/* =========================================================
   DASHBOARD INTERNAL (#internal) — prototipe, data tersimpan di browser ini
   ========================================================= */
const DT = { tab: "overview", q: "", stat: "", owner: "", showDel: false, theme: store.get("kjl.v2.theme", "light"), dirty: false };
/* [key, label, icon, route, plain description shown under the page title, sidebar group] */
const DTABS = [
  ["overview", "Ringkasan", "squares-four", "", "Gambaran website hari ini dan jalan pintas pekerjaan harian.", "Utama"],
  ["assets", "Aset Lelang", "house-line", "aset", "Tambah, ubah, atau sembunyikan aset yang tampil di website.", "Isi website"],
  ["news", "Berita", "newspaper", "berita", "Tulis dan kelola berita di halaman Berita.", "Isi website"],
  ["profile", "Profil Perusahaan", "tree-structure", "profil", "Ubah tentang kami, struktur organisasi, legalitas, dan alamat kantor.", "Isi website"],
  ["settings", "Kontak & Beranda", "sliders-horizontal", "pengaturan", "Ubah nomor WhatsApp, email, telepon, dan teks pembuka beranda.", "Pengaturan"],
  ["data", "Cadangan & Demo", "database", "data", "Unduh cadangan data dan atur aset contoh untuk presentasi.", "Pengaturan"]
];
const dHash = (tab, extra = "") => "#internal" + ((DTABS.find(t => t[0] === tab) || [])[3] ? "/" + DTABS.find(t => t[0] === tab)[3] : "") + extra;
/* sign-in gate for the internal dashboard. Prototype only: checked in the browser, not on a server. */
const AUTH_KEY = "kjl.v2.auth";
const auth = {
  get() { try { return JSON.parse(sessionStorage.getItem(AUTH_KEY) || "null") || store.get(AUTH_KEY, null); } catch (e) { return store.get(AUTH_KEY, null); } },
  set(email, remember) { const v = { email, at: Date.now() }; try { sessionStorage.setItem(AUTH_KEY, JSON.stringify(v)); } catch (e) {} if (remember) store.set(AUTH_KEY, v); },
  clear() { try { sessionStorage.removeItem(AUTH_KEY); } catch (e) {} try { localStorage.removeItem(AUTH_KEY); } catch (e) {} }
};
function dashLogin(sub = "") {
  killAnim(); clearInterval(cdTimer); cdTimer = null;
  if (document.body.classList.contains("menu-open")) toggleMenu(false);
  document.body.classList.add("is-dash", "is-login");
  document.documentElement.dataset.dash = DT.theme;
  document.title = "Masuk — Dashboard Internal — " + TITLE;
  const live = DB.assets.filter(a => !a.deleted && !a.demo).length, news = DB.news.filter(n => !n.deleted).length;
  $("#app").innerHTML = `<div class="lg">
    <section class="lg-side">
      <header class="lg-head">
        <a class="lg-brand" href="#home"><img src="assets/img/mark.svg" alt="" width="36" height="36"><span><b>Kompas Jaya</b><small>Dashboard Internal</small></span></a>
        <button type="button" class="db-theme" id="dbTheme" aria-label="Ganti mode terang atau gelap"><span class="dt-knob">${I("sun", "dt-sun")}${I("moon", "dt-moon")}</span></button>
      </header>
      <div class="lg-box">
        <h1>Masuk ke dashboard</h1>
        <p class="lg-sub">Kelola aset lelang, berita, dan kontak yang tampil di website.</p>
        <form class="lg-form" id="lgForm" novalidate>
          <div class="lg-f"><label for="lgEmail">Email</label><div class="lg-in">${I("envelope-simple")}<input id="lgEmail" type="email" inputmode="email" autocomplete="username" placeholder="nama@email.com" aria-describedby="lgErr"></div></div>
          <div class="lg-f"><label for="lgPass">Kata sandi</label><div class="lg-in">${I("lock")}<input id="lgPass" type="password" autocomplete="current-password" placeholder="Masukkan kata sandi" aria-describedby="lgErr"><button type="button" class="lg-eye" id="lgEye" aria-label="Tampilkan kata sandi" aria-pressed="false">${I("eye", "lg-show")}${I("eye-slash", "lg-hide")}</button></div></div>
          <p class="lg-err" id="lgErr" role="alert" hidden></p>
          <label class="lg-chk"><input type="checkbox" id="lgRem"><span>Ingat saya di perangkat ini</span></label>
          <button type="submit" class="dbtn lg-btn" id="lgBtn"><span>Masuk</span>${I("arrow-right")}</button>
        </form>
        <p class="lg-note">${I("lock")}<span>Khusus tim Kompas Jaya Properti. Lupa kata sandi? Hubungi pengelola website.</span></p>
      </div>
      <a class="lg-back" href="#home">${I("arrow-left")}Kembali ke website</a>
    </section>
    <aside class="lg-art" aria-hidden="true">
      <img src="assets/img/hero.jpg" alt="">
      <div class="lg-cap">
        <span class="lg-chip">Balai Lelang Kompas Jaya Properti</span>
        <p>Satu tempat untuk mengatur jadwal lelang, berita, dan kontak di website.</p>
        <div class="lg-mini"><div><b>${live}</b><small>Aset tercatat</small></div><div><b>${news}</b><small>Berita terbit</small></div></div>
      </div>
    </aside>
  </div>`;
  $("#dbTheme").onclick = e => switchTheme(e);
  const f = $("#lgForm"), em = $("#lgEmail"), pw = $("#lgPass"), err = $("#lgErr"), btn = $("#lgBtn");
  /* the message sits right under the field it is about; server messages sit under the password */
  const show = (msg, el) => { err.textContent = msg; err.hidden = !msg; [em, pw].forEach(x => x.removeAttribute("aria-invalid")); (el || pw).closest(".lg-f").appendChild(err); if (el) { el.setAttribute("aria-invalid", "true"); el.focus(); } };
  $("#lgEye").onclick = e => { const on = pw.type === "password"; pw.type = on ? "text" : "password"; e.currentTarget.setAttribute("aria-pressed", on); e.currentTarget.setAttribute("aria-label", on ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"); pw.focus(); };
  [em, pw].forEach(x => x.addEventListener("input", () => { if (!err.hidden) show(""); }));
  f.onsubmit = e => {
    e.preventDefault();
    const mail = em.value.trim();
    if (!mail) return show("Masukkan email Anda.", em);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) return show("Format email belum benar, contoh nama@email.com.", em);
    if (!pw.value) return show("Masukkan kata sandi Anda.", pw);
    const rem = $("#lgRem").checked, label = btn.querySelector("span");
    const busy = on => { btn.disabled = on; btn.classList.toggle("is-busy", on); label.textContent = on ? "Memeriksa…" : "Masuk"; };
    show(""); busy(true);
    fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ email: mail, password: pw.value, remember: rem }) })
      .then(r => r.json().catch(() => ({})).then(j => ({ status: r.status, j })))
      .then(({ status, j }) => {
        if (status === 200) { pw.value = ""; auth.set(j.email || mail, rem); document.body.classList.remove("is-login"); enterDash(sub); toast("Selamat datang kembali."); return; }
        busy(false);
        if (status === 401) { pw.value = ""; return show("Email atau kata sandi salah.", pw); }
        if (status === 503) return show("Login belum aktif karena kata sandi admin belum diatur di server.");
        show("Tidak bisa terhubung ke server. Coba lagi sebentar lagi.");
      })
      .catch(() => { busy(false); show("Tidak bisa terhubung ke server. Periksa internet Anda lalu coba lagi."); });
  };
  window.scrollTo(0, 0);
  if (window.gsap && !reduce) {
    gsap.from(".lg-box > *, .lg-head, .lg-back", { y: 12, opacity: 0, duration: .5, stagger: .05, ease: "power2.out", clearProps: "all" });
    gsap.from(".lg-art img", { scale: 1.06, duration: 1.4, ease: "power2.out", clearProps: "all" });
  }
  setTimeout(() => em.focus({ preventScroll: true }), reduce ? 0 : 300);
}
/* the browser flag only decides what to show first; the server cookie decides who stays in */
function dashVerify(sub) {
  if (!window.fetch) return;
  fetch("/api/session", { credentials: "same-origin", cache: "no-store" }).then(r => {
    if (r.status === 401 && document.body.classList.contains("is-dash") && !document.body.classList.contains("is-login")) {
      auth.clear(); DT.dirty = false; dashLogin(sub); toast("Sesi Anda sudah berakhir. Silakan masuk lagi.");
    }
  }).catch(() => {});
}
function dashLogout() {
  const go = () => { DT.dirty = false; auth.clear(); try { fetch("/api/logout", { method: "POST", credentials: "same-origin" }).catch(() => {}); } catch (e) {} history.replaceState(null, "", "#internal"); route._last = "#internal"; dashLogin(""); toast("Anda sudah keluar."); };
  if (DT.dirty) return confirmBox("Keluar dari dashboard?", "Perubahan yang belum disimpan akan hilang.", "Keluar", go);
  go();
}
function enterDash(sub = "") {
  killAnim(); clearInterval(cdTimer); cdTimer = null;
  if (document.body.classList.contains("menu-open")) toggleMenu(false);
  const fresh = !document.body.classList.contains("is-dash") || !$(".db");
  document.body.classList.add("is-dash"); document.body.classList.remove("is-login");
  document.documentElement.dataset.dash = DT.theme;
  document.title = "Dashboard Internal — " + TITLE;
  const me = (auth.get() || {}).email || "";
  /* sub-route: "", "aset", "aset/baru", "aset/edit/<id>", "berita", ... */
  const [sec, act, id] = sub.split("/");
  const tab = (DTABS.find(t => t[3] === (sec || "")) || DTABS[0])[0];
  DT.tab = tab; DT.view = act === "baru" ? "new" : act === "edit" ? "edit" : "list"; DT.id = id ? decodeURIComponent(id) : null;
  if (fresh) {
    dashVerify(sub);
    $("#app").innerHTML = `<div class="db">
      <aside class="db-side" id="dbSide" aria-label="Menu dashboard">
        <a class="db-brand" href="#internal"><img src="assets/img/mark.svg" alt="" width="36" height="36"><span><b>Kompas Jaya</b><small>Dashboard Internal</small></span></a>
        <nav class="db-nav" aria-label="Menu dashboard">${[...new Set(DTABS.map(t => t[5]))].map(g => `<p class="db-sec">${g}</p>${DTABS.filter(t => t[5] === g).map(t => `<a href="${dHash(t[0])}" data-dt="${t[0]}">${I(t[2])}<span>${t[1]}</span></a>`).join("")}`).join("")}</nav>
        <div class="db-side-foot"><a class="db-site" href="#home" target="_blank" rel="noopener">${I("arrow-square-out")}<span>Lihat website</span></a></div>
      </aside>
      <div class="db-scrim" id="dbScrim" hidden></div>
      <div class="db-main">
        <header class="db-top">
          <button type="button" class="db-ico db-menu" id="dbMenu" aria-label="Buka menu dashboard" aria-expanded="false" aria-controls="dbSide">${I("list")}</button>
          <div class="db-title"><small id="dbCrumb">Dashboard</small><h1 id="dbH">Ringkasan</h1><p class="db-desc" id="dbDesc"></p></div>
          <label class="db-search">${I("magnifying-glass")}<input id="dbGlobal" type="search" placeholder="Cari aset atau berita…" aria-label="Cari di dashboard"></label>
          <div class="db-top-r">
            <button type="button" class="db-theme" id="dbTheme" aria-label="Ganti mode terang atau gelap"><span class="dt-knob">${I("sun", "dt-sun")}${I("moon", "dt-moon")}</span></button>
            <div class="db-user" title="${esc(me)}"><span>AD</span><div><b>Admin</b><small>${esc(me || "Kompas Jaya")}</small></div></div>
            <button type="button" class="db-theme db-out" id="dbOut" aria-label="Keluar dari dashboard" title="Keluar">${I("sign-out")}</button>
          </div>
        </header>
        <div class="db-body" id="dbBody" tabindex="-1"></div>
        <footer class="db-foot"><span>© ${new Date().getFullYear()} ${esc(C.name)}</span><span>Prototipe · data tersimpan di browser ini</span></footer>
      </div>
    </div>`;
    $("#dbTheme").onclick = e => switchTheme(e);
    $("#dbOut").onclick = dashLogout;
    $("#dbMenu").onclick = () => dashSide(!$(".db").classList.contains("side-open"));
    $("#dbScrim").onclick = () => dashSide(false);
    $("#dbGlobal").addEventListener("keydown", e => { if (e.key === "Enter") { DT.q = e.target.value; location.hash = dHash("assets"); } });
  }
  dashSide(false);
  window.scrollTo(0, 0);
  dashRender();
}
/* light ↔ dark: circular reveal from the toggle (View Transitions), soft fade as fallback */
function switchTheme(e) {
  const next = DT.theme === "dark" ? "light" : "dark";
  const apply = () => { DT.theme = next; store.set("kjl.v2.theme", next); document.documentElement.dataset.dash = next; };
  const b = $("#dbTheme").getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
  if (document.startViewTransition && !reduce) {
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(apply);
    vt.ready.then(() => document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 700, easing: "cubic-bezier(.77,0,.18,1)", pseudoElement: "::view-transition-new(root)" })).catch(() => {});
  } else {
    document.documentElement.classList.add("theme-fade"); apply();
    setTimeout(() => document.documentElement.classList.remove("theme-fade"), 650);
  }
}
function dashSide(open) {
  const d = $(".db"); if (!d) return;
  const was = d.classList.contains("side-open");
  d.classList.toggle("side-open", open); $("#dbScrim").hidden = !open;
  $("#dbMenu").setAttribute("aria-expanded", open);
  document.documentElement.classList.toggle("db-lock", open);
  if (open && !was) setTimeout(() => { const a = $("#dbSide [aria-current=page]") || $("#dbSide a"); a && a.focus({ preventScroll: true }); }, 60);
  if (!open && was && $("#dbSide").contains(document.activeElement)) $("#dbMenu").focus({ preventScroll: true });
}
function leaveDash() {
  if (!document.body.classList.contains("is-dash")) return;
  document.body.classList.remove("is-dash", "is-login"); delete document.documentElement.dataset.dash; document.documentElement.classList.remove("db-lock");
  renderFooter(); syncContact();
}
const dCard = (label, val, sub, ic, tone = "", bars = null) => `<div class="dc-stat ${tone}"><div class="dc-top"><span class="dc-ic">${I(ic)}</span><small>${label}</small></div><b>${val}</b>${sub ? `<em>${sub}</em>` : ""}${bars ? `<span class="dc-spark" aria-hidden="true">${bars.map(v => `<i style="--h:${Math.max(8, v)}%"></i>`).join("")}</span>` : ""}</div>`;
const dBadge = a => `<span class="dbadge s-${status(a).k}">${status(a).label}</span>`;
function dashRender() {
  const t = DTABS.find(x => x[0] === DT.tab) || DTABS[0];
  $$("[data-dt]").forEach(b => b.setAttribute("aria-current", b.dataset.dt === t[0] ? "page" : "false"));
  const isForm = DT.view !== "list" && (t[0] === "assets" || t[0] === "news");
  $("#dbH").textContent = isForm ? `${DT.view === "new" ? "Tambah" : "Edit"} ${t[0] === "assets" ? "Aset" : "Berita"}` : t[1];
  $("#dbCrumb").innerHTML = isForm ? `<a href="${dHash(t[0])}">${t[1]}</a> / ${DT.view === "new" ? "Baru" : "Edit"}` : "Dashboard";
  $("#dbDesc").textContent = isForm ? "Isi kolom di bawah, lalu simpan. Pratinjau di samping menunjukkan tampilan di website." : t[4];
  const B = $("#dbBody");
  B.onclick = null; DT.dirty = false;
  if (isForm) { const list = t[0] === "assets" ? DB.assets : DB.news; const x = DT.view === "edit" ? list.find(y => y.id === DT.id) : null; if (DT.view === "edit" && !x) { B.innerHTML = `<div class="dpanel dempty">${I("warning-circle")}<p>Data tidak ditemukan. Mungkin sudah dihapus permanen.</p><a class="dbtn" href="${dHash(t[0])}">Kembali ke daftar</a></div>`; return; }
    if (x && x.deleted) { B.innerHTML = `<div class="dpanel dempty">${I("trash")}<p>“${esc(x.title)}” sudah dihapus. Pulihkan dulu agar bisa diedit.</p><div class="dtools"><a class="dbtn ghost" href="${dHash(t[0])}">Kembali ke daftar</a><button type="button" class="dbtn" id="dRestoreOne">${I("arrow-counter-clockwise")}Pulihkan</button></div></div>`; $("#dRestoreOne").onclick = () => commit(() => { delete (t[0] === "assets" ? DB.assets : DB.news).find(y => y.id === x.id).deleted; }, "Data dipulihkan.").then(ok => ok && dashRender()); return; } (t[0] === "assets" ? assetPage : newsPage)(B, x); }
  else ({ overview: dashOverview, assets: dashList, news: dashList, profile: dashProfile, settings: dashSettings, data: dashData })[t[0]](B);
  if (window.gsap && !reduce) gsap.fromTo(B.querySelectorAll(":scope > *, :scope > .ov > *"), { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: .45, stagger: .04, ease: "power2.out", clearProps: "transform" });
}
function dashOverview(B) {
  const real = DB.assets.filter(a => !a.deleted);
  const act = real.filter(isActive), ended = real.filter(a => status(a).k === "ended");
  const nextUp = upcoming().slice(0, 5);
  const owners = {}; real.forEach(a => owners[a.owner] = (owners[a.owner] || 0) + 1);
  const ow = Object.entries(owners).sort((a, b) => b[1] - a[1]); const max = Math.max(1, ...ow.map(x => x[1]));
  const ns = news().slice(0, 4);
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "numeric", hour12: false }).format(now));
  const greet = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";
  const today = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  const checks = [
    { ok: !demo, t: demo ? "Aset contoh masih tampil" : "Hanya data resmi yang tampil", d: demo ? "Matikan aset contoh sebelum website diluncurkan." : "Aset contoh sudah disembunyikan.", href: dHash("data"), cta: "Atur" },
    { ok: act.length > 0, t: act.length ? `${act.length} jadwal lelang resmi aktif` : "Belum ada jadwal lelang resmi", d: act.length ? "Jadwal ini tampil di beranda." : "Tambahkan aset dengan jadwal lelang terbaru.", href: act.length ? dHash("assets") : dHash("assets", "/baru"), cta: act.length ? "Lihat" : "Tambah" },
    { ok: true, t: `WhatsApp ${C.waLabel}`, d: "Nomor tujuan semua tombol kontak.", href: dHash("settings"), cta: "Ubah" }
  ];
  const todo = checks.filter(c => !c.ok).length;
  const quick = [
    ["house-line", "Tambah aset lelang", "Isi foto, harga limit, dan jadwal lelang.", dHash("assets", "/baru")],
    ["newspaper", "Tulis berita", "Bagikan kegiatan atau kerja sama terbaru.", dHash("news", "/baru")],
    ["phone", "Ubah kontak", "Nomor WhatsApp, email, dan telepon kantor.", dHash("settings")],
    ["arrow-square-out", "Lihat website", "Cek tampilan seperti yang dilihat pengunjung.", "#home", true]
  ];
  B.innerHTML = `
    <section class="ov">
      <header class="ov-head">
        <div><p class="ov-hi">${greet}, Admin</p><h2>Ringkasan website</h2><p class="ov-sub">${today}</p></div>
        <div class="ov-cta"><a class="dbtn ghost" href="${dHash("news", "/baru")}">${I("plus")}Tulis berita</a><a class="dbtn" href="${dHash("assets", "/baru")}">${I("plus")}Tambah aset</a></div>
      </header>
      <div class="ov-kpi">
        ${dCard("Lelang aktif", act.length, `dari ${real.length} aset resmi`, "calendar-check", "or")}
        ${dCard("Lelang selesai", ended.length, "Tetap tampil sebagai arsip", "clock")}
        ${dCard("Berita terbit", news().length, "Di halaman Berita", "newspaper")}
        ${dCard("Kantor layanan", C.offices.length, "Di seluruh Indonesia", "buildings")}
      </div>
      <div class="dpanel ov-quick"><header><div><h3>Mulai dari sini</h3><p>Pekerjaan yang paling sering dilakukan.</p></div></header>
        <div class="qk">${quick.map(q => `<a href="${q[3]}"${q[4] ? ' target="_blank" rel="noopener"' : ""}><span class="qk-ic">${I(q[0])}</span><b>${q[1]}${I("arrow-right")}</b><small>${q[2]}</small></a>`).join("")}</div>
      </div>
      <div class="ov-grid">
        <div class="dpanel"><header><div><h3>Jadwal lelang terdekat</h3><p>Urut dari tanggal paling dekat.</p></div><a class="dlink" href="${dHash("assets")}">Semua aset ${I("arrow-right")}</a></header>
          ${nextUp.length ? `<ul class="dw-sched">${nextUp.map(a => { const p = a.date ? parts(a.date) : null; return `<li><span class="dw-date">${p ? `<b>${pad(p.d)}</b><small>${MON[p.m - 1]}</small>` : "<b>—</b>"}</span><span class="dw-t"><b>${esc(a.title)}</b><small>${esc(ownerLabel(a))} · ${esc(timeStr(a))}${a.demo ? " · contoh" : ""}</small></span>${dBadge(a)}<a class="dib" href="${dHash("assets", "/edit/" + encodeURIComponent(a.id))}" aria-label="Edit ${esc(a.title)}" title="Edit">${I("pencil-simple")}<span aria-hidden="true">Edit</span></a></li>`; }).join("")}</ul>`
          : `<div class="dempty">${I("calendar-blank")}<p>Belum ada jadwal lelang mendatang.</p><a class="dbtn" href="${dHash("assets", "/baru")}">${I("plus")}Tambah aset</a></div>`}
        </div>
        <div class="dpanel"><header><div><h3>Perlu perhatian</h3><p>${todo ? `${todo} hal perlu dicek` : "Semua aman"}</p></div></header>
          <ul class="dw-check">${checks.map(c => `<li class="${c.ok ? "ok" : "warn"}">${I(c.ok ? "check-circle" : "warning-circle")}<span><b>${esc(c.t)}</b><small>${c.d}</small></span><a class="dlink" href="${c.href}">${c.cta}</a></li>`).join("")}</ul>
        </div>
      </div>
      <div class="ov-grid b">
        <div class="dpanel"><header><div><h3>Berita terbaru</h3><p>Klik untuk mengubah.</p></div><a class="dlink" href="${dHash("news")}">Semua berita ${I("arrow-right")}</a></header>
          <ul class="dw-news">${ns.map(n => `<li><a href="${dHash("news", "/edit/" + encodeURIComponent(n.id))}">${n.logo ? `<span class="dw-th tx">${esc((n.partner || "K").slice(0, 2))}</span>` : `<img class="dw-th" src="${esc(n.thumb || "assets/img/papan.jpg")}" alt="">`}<span><b>${esc(n.title)}</b><small>${fmtDate(n.date)} · ${esc(n.category || "Artikel")}</small></span>${I("pencil-simple")}</a></li>`).join("")}</ul>
        </div>
        <div class="dpanel"><header><div><h3>Aset per bank / PT</h3><p>Jumlah aset dari tiap pemilik.</p></div></header>
          <ul class="dw-bars">${ow.map(([k, v]) => `<li><span>${esc(k)}</span><i style="--w:${v / max * 100}%"></i><b>${v}</b></li>`).join("")}</ul>
        </div>
      </div>
    </section>`;
}
function dashList(B) {
  const isA = DT.tab === "assets", list = isA ? DB.assets : DB.news;
  const owners = [...new Set(DB.assets.filter(a => !a.deleted).map(a => a.owner))].sort();
  const getRows = () => { const q = DT.q.toLowerCase(); return list.filter(x => (DT.showDel || !x.deleted) && (!q || [x.title, x.owner, x.city, x.lot, x.category].join(" ").toLowerCase().includes(q)) && (!isA || ((!DT.stat || status(x).k === DT.stat) && (!DT.owner || x.owner === DT.owner)))).slice().sort(byDateDesc); };
  const rows = getRows();
  const live = list.filter(x => !x.deleted);
  const rowHTML = rs => rs.map(x => `<div class="dtr ${x.deleted ? "del" : ""}" role="row">
          <span class="dt-main" role="cell">${isA ? `<img src="${esc(IMG(x.photos?.[0], 320) || "assets/img/papan.jpg")}" alt="">` : x.logo ? `<span class="dw-th tx">${esc((x.partner || "K").slice(0, 2))}</span>` : `<img src="${esc(x.thumb || "assets/img/papan.jpg")}" alt="">`}<span><b>${esc(x.title)}</b><small>${isA ? esc(x.owner) + (x.city ? " · " + esc(x.city) : "") + (x.lot ? " · " + esc(x.lot) : "") : esc(x.excerpt || "").slice(0, 80)}</small></span></span>
          <span role="cell" class="dt-c"><em>${isA ? "Jadwal" : "Tanggal"}</em>${isA ? (x.date ? fmtDate(x.date) + `<small>${esc(timeStr(x))}</small>` : "Menunggu jadwal") : fmtDate(x.date)}</span>
          <span role="cell" class="dt-c"><em>${isA ? "Status" : "Kategori"}</em>${isA ? dBadge(x) : `<span class="dbadge">${esc(x.category || "Artikel")}</span>`}</span>
          <span role="cell" class="dt-act">${x.deleted ? `<button type="button" class="dib" data-restore="${esc(x.id)}" title="Pulihkan">${I("arrow-counter-clockwise")}<span>Pulihkan</span></button><button type="button" class="dib danger" data-purge="${esc(x.id)}" title="Hapus permanen">${I("trash")}<span>Hapus permanen</span></button>` : `<a class="dib" href="#${isA ? "asset" : "berita"}-${esc(x.id)}" target="_blank" rel="noopener" title="Lihat di website">${I("eye")}<span class="sr">Lihat</span></a><a class="dib" href="${edit(x.id)}" title="Edit">${I("pencil-simple")}<span>Edit</span></a><button type="button" class="dib danger" data-del="${esc(x.id)}" title="Hapus">${I("trash")}<span class="sr">Hapus</span></button>`}</span>
        </div>`).join("") || `<div class="dempty">${I("magnifying-glass")}<p>Tidak ada data yang cocok.</p></div>`;
  const add = dHash(DT.tab, "/baru"), edit = id => dHash(DT.tab, "/edit/" + encodeURIComponent(id));
  B.innerHTML = `
    ${isA ? `<section class="dw-stats sm">
      ${dCard("Total aset", live.length, "", "house-line")}
      ${dCard("Aktif", live.filter(isActive).length, "", "calendar-check", "or")}
      ${dCard("Menunggu jadwal", live.filter(a => status(a).k === "tba").length, "", "timer")}
      ${dCard("Berakhir", live.filter(a => status(a).k === "ended").length, "", "clock")}
    </section>` : ""}
    <div class="dpanel">
      <div class="dtools">
        <label class="dsearch">${I("magnifying-glass")}<input type="search" id="dQ" placeholder="${isA ? "Cari judul, bank/PT, kota, kode lot" : "Cari judul berita"}" value="${esc(DT.q)}" aria-label="Cari"></label>
        ${isA ? `<select id="dStat" aria-label="Filter status"><option value="">Semua status</option>${["soon", "upcoming", "live", "ended", "tba"].map(k => `<option value="${k}" ${DT.stat === k ? "selected" : ""}>${ST[k]}</option>`).join("")}</select>
        <select id="dOwn" aria-label="Filter bank/PT"><option value="">Semua bank/PT</option>${owners.map(o => `<option ${DT.owner === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>` : ""}
        <label class="dchk"><input type="checkbox" id="dDel" ${DT.showDel ? "checked" : ""}> Tampilkan terhapus</label>
        <a class="dbtn" href="${add}">${I("plus")}Tambah ${isA ? "Aset" : "Berita"}</a>
      </div>
      <p class="dcount" id="dCount" aria-live="polite">${rows.length} ${isA ? "aset" : "berita"}</p>
      <div class="dtable" role="table" aria-label="Daftar ${isA ? "aset" : "berita"}">
        <div class="dtr dth" role="row"><span role="columnheader">${isA ? "Aset" : "Judul"}</span><span role="columnheader">${isA ? "Jadwal" : "Tanggal"}</span><span role="columnheader">${isA ? "Status" : "Kategori"}</span><span role="columnheader"><span class="sr">Aksi</span></span></div>
        <div id="dRows">${rowHTML(rows)}</div>
      </div>
    </div>`;
  $("#dQ").oninput = e => { DT.q = e.target.value; const r = getRows(); $("#dCount").textContent = `${r.length} ${isA ? "aset" : "berita"}`; $("#dRows").innerHTML = rowHTML(r); };
  if (isA) { $("#dStat").onchange = e => { DT.stat = e.target.value; dashRender(); }; $("#dOwn").onchange = e => { DT.owner = e.target.value; dashRender(); }; }
  $("#dDel").onchange = e => { DT.showDel = e.target.checked; dashRender(); };
  B.onclick = e => {
    const dl = e.target.closest("[data-del]"), rs = e.target.closest("[data-restore]"), pg = e.target.closest("[data-purge]");
    const arr = () => isA ? DB.assets : DB.news, find = id => arr().find(y => y.id === id);
    if (dl) { const x = find(dl.dataset.del); if (!x) return; confirmBox(`Hapus “${x.title}”?`, "Data disembunyikan dari website. Anda masih bisa memulihkannya lewat “Tampilkan terhapus”.", "Hapus", () => commit(() => { find(x.id).deleted = true; }, "Data dihapus. Pulihkan lewat “Tampilkan terhapus” bila perlu.").then(dashRender)); }
    if (rs) { const id = rs.dataset.restore; commit(() => { delete find(id).deleted; }, "Data dipulihkan dan tampil lagi di website.").then(dashRender); }
    if (pg) { const x = find(pg.dataset.purge); if (!x) return; confirmBox(`Hapus permanen “${x.title}”?`, "Data dan fotonya dihapus dari browser ini dan tidak bisa dipulihkan.", "Hapus permanen", () => commit(() => { const a = arr(); a.splice(a.findIndex(y => y.id === x.id), 1); }, "Data dihapus permanen.").then(dashRender)); }
  };
}
const dfld = (id, label, val = "", type = "text", extra = "", full = false, hint = "") => fld(id, label, val, type, extra, full, hint);
const lines = v => String(v || "").split("\n").map(x => x.trim()).filter(Boolean);
function photoPick(id, cur, icon = "user") { return `<div class="dph-pick"><span class="dph" id="${id}-pv">${cur ? `<img src="${esc(cur)}" alt="">` : I(icon)}</span><label class="dbtn ghost sm">${I("upload-simple")}Ganti foto<input type="file" accept="image/*" id="${id}" hidden></label></div>`; }
function dashProfile(B) {
  const o = KJ.org;
  /* offices and divisions are edited on working copies with stable keys, so rows can be added or removed before saving */
  let kn = 0; const key = () => "r" + (++kn);
  const W = { offs: C.offices.map(x => ({ ...clone(x), _k: key() })), divs: o.divisions.map(d => ({ ...clone(d), _k: key() })) };
  const ph = {};
  const pv = (id, cur) => ph[id] !== undefined ? ph[id] : cur;
  const offHTML = () => W.offs.map((x, i) => `<fieldset class="dorg-div" data-k="${x._k}"><legend>${i === 0 ? "Kantor pusat" : esc(x.label || x.city || "Kantor baru")}</legend>
      <div class="dorg-p">${photoPick(`of-${x._k}-ph`, pv(`of-${x._k}-ph`, x.photo), "buildings")}<div class="fgrid">
        ${dfld(`of-${x._k}-label`, "Nama tampilan", x.label || "")}${dfld(`of-${x._k}-type`, "Jenis kantor", x.type || "", "text", 'placeholder="Kantor Cabang"')}
        ${dfld(`of-${x._k}-city`, "Kota <em>*</em>", x.city || "")}${dfld(`of-${x._k}-tel`, "Telepon", x.tel || "", "tel")}
      </div></div>
      <div class="fgrid">${dfld(`of-${x._k}-addr`, "Alamat", x.addr || "", "text", "", true)}${dfld(`of-${x._k}-map`, "Tautan Google Maps", x.map || "", "url", 'placeholder="https://…"', true)}</div>
      <div class="drow-acts">${i ? `<button type="button" class="dbtn ghost sm" data-hq="${x._k}">${I("arrow-up")}Jadikan kantor pusat</button>` : ""}<button type="button" class="dbtn ghost sm dbtn-del" data-rm-off="${x._k}" ${W.offs.length < 2 ? "disabled" : ""}>${I("trash")}Hapus kantor</button></div>
    </fieldset>`).join("") + `<button type="button" class="dbtn ghost dadd" id="addOff">${I("plus")}Tambah kantor</button>`;
  const divHTML = () => W.divs.map((d, i) => `<fieldset class="dorg-div" data-k="${d._k}"><legend>Divisi ${pad(i + 1)}</legend>
      <div class="dorg-p">${photoPick(`od-${d._k}-ph`, pv(`od-${d._k}-ph`, d.photo))}${dfld(`od-${d._k}`, "Nama divisi <em>*</em>", d.pos || "")}</div>
      ${dfld(`od-${d._k}-s`, "Jabatan di bawahnya", d._subs !== undefined ? d._subs : d.subs.map(x => x.pos).join("\n"), "textarea", 'style="min-height:70px"', true, "Satu jabatan per baris.")}
      <div class="drow-acts"><button type="button" class="dbtn ghost sm dbtn-del" data-rm-div="${d._k}" ${W.divs.length < 2 ? "disabled" : ""}>${I("trash")}Hapus divisi</button></div>
    </fieldset>`).join("") + `<button type="button" class="dbtn ghost dadd" id="addDiv">${I("plus")}Tambah divisi</button>`;
  B.innerHTML = `
    <form class="dform" id="pfForm" novalidate>
      <div class="dpanel"><header><h3>Tentang perusahaan</h3><p>Tampil di halaman Profile.</p></header>
        <div class="fgrid">
          ${dfld("p-about", "Paragraf tentang kami <em>*</em>", C.about.join("\n\n"), "textarea", 'style="min-height:140px"', true, "Pisahkan paragraf dengan satu baris kosong.")}
          ${dfld("p-vis", "Visi", C.vision, "textarea", 'style="min-height:80px"', true)}
          ${dfld("p-mis", "Misi", C.mission.join("\n"), "textarea", 'style="min-height:130px"', true, "Satu misi per baris.")}
          ${dfld("p-svc", "Layanan", C.services.map(x => `${x.t} | ${x.d}`).join("\n"), "textarea", 'style="min-height:100px"', true, "Format: Nama layanan | deskripsi singkat.")}
        </div>
      </div>
      <div class="dpanel"><header><h3>Struktur organisasi</h3><p>Nama jabatan dan foto. Foto dikompres otomatis.</p></header>
        <div class="dorg">
          <div class="dorg-row">${dfld("o-board", "Pengawas", o.board)}</div>
          <div class="dorg-row two">
            <div class="dorg-p">${photoPick("o-dir-ph", o.director.photo)}${dfld("o-dir", "Pimpinan", o.director.pos)}</div>
            <div class="dorg-p">${photoPick("o-gm-ph", o.gm.photo)}${dfld("o-gm", "Koordinator operasional", o.gm.pos)}</div>
          </div>
          ${dfld("o-staff", "Fungsi pendukung", o.staff.join("\n"), "textarea", 'style="min-height:70px"', true, "Satu fungsi per baris.")}
          <div class="dlist" id="pfDivs">${divHTML()}</div>
        </div>
      </div>
      <div class="dpanel"><header><h3>Legalitas</h3></header>
        <div class="fgrid">
          ${dfld("l-lic", "Nomor izin operasional", C.license)}${dfld("l-licd", "Tanggal izin", C.licenseDate)}
          ${dfld("l-list", "Linimasa legalitas", C.legal.map(x => `${x.t} | ${x.n} | ${x.s}`).join("\n"), "textarea", 'style="min-height:110px"', true, "Format: Judul | Nomor | Keterangan. Satu baris per dokumen.")}
        </div>
      </div>
      <div class="dpanel"><header><h3>Kantor</h3><p>Urutan pertama tampil sebagai kantor pusat.</p></header>
        <div class="doff dlist" id="pfOffs">${offHTML()}</div>
      </div>
      <div class="dsave"><span id="pfState">Perubahan tampil di website setelah disimpan.</span><button type="button" class="dbtn ghost" id="pfReset">Kembalikan awal</button><button type="submit" class="dbtn">${I("check")}Simpan Perubahan</button></div>
    </form>`;
  const F = $("#pfForm"), val = id => { const el = $("#" + id); return el ? el.value.trim() : ""; };
  const mark = () => { DT.dirty = true; $("#pfState").textContent = "Ada perubahan belum disimpan."; $("#pfState").classList.add("dirty"); };
  const sync = () => {
    W.offs.forEach(x => ["label", "type", "city", "tel", "addr", "map"].forEach(f => { const el = $(`#of-${x._k}-${f}`); if (el) x[f] = el.value.trim(); }));
    W.divs.forEach(d => { const a = $(`#od-${d._k}`), b = $(`#od-${d._k}-s`); if (a) d.pos = a.value.trim(); if (b) d._subs = b.value; });
  };
  const redraw = (which, focusSel) => { sync(); if (which === "off") $("#pfOffs").innerHTML = offHTML(); else $("#pfDivs").innerHTML = divHTML(); mark(); const f = focusSel && $(focusSel); f && f.focus(); };
  F.addEventListener("input", mark);
  F.addEventListener("change", async e => {
    const inp = e.target; if (inp.type !== "file") return; const f = inp.files[0]; if (!f) return;
    try { ph[inp.id] = await compress(f, 900); $("#" + inp.id + "-pv").innerHTML = `<img src="${ph[inp.id]}" alt="">`; mark(); } catch (er) { toast("Gagal memproses foto."); }
    inp.value = "";
  });
  F.addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.id === "addOff") { sync(); const k = key(); W.offs.push({ _k: k, label: "", type: "Kantor Cabang", city: "", tel: "", addr: "", map: "", photo: "" }); redraw("off", `#of-${k}-city`); }
    else if (t.id === "addDiv") { sync(); const k = key(); W.divs.push({ _k: k, pos: "", photo: "", subs: [], _subs: "" }); redraw("div", `#od-${k}`); }
    else if (t.dataset.rmOff) { sync(); const x = W.offs.find(y => y._k === t.dataset.rmOff); W.offs = W.offs.filter(y => y !== x); redraw("off", "#addOff"); toast(`${x.label || x.city || "Kantor"} dihapus dari daftar. Tekan Simpan untuk menerapkan.`); }
    else if (t.dataset.rmDiv) { sync(); const d = W.divs.find(y => y._k === t.dataset.rmDiv); W.divs = W.divs.filter(y => y !== d); redraw("div", "#addDiv"); toast(`Divisi ${d.pos || "baru"} dihapus dari daftar. Tekan Simpan untuk menerapkan.`); }
    else if (t.dataset.hq) { sync(); const x = W.offs.find(y => y._k === t.dataset.hq); W.offs = [x, ...W.offs.filter(y => y !== x)]; redraw("off"); toast(`${x.label || x.city} kini kantor pusat. Tekan Simpan untuk menerapkan.`); }
  });
  $("#pfReset").onclick = () => confirmBox("Kembalikan profil ke data awal?", "Tentang, struktur organisasi, legalitas, dan kantor kembali seperti semula.", "Kembalikan", () => commit(() => { ["about", "vision", "mission", "services", "legal", "offices", "license", "licenseDate"].forEach(k => C[k] = clone(SITE0[k])); applyData({ org: clone(ORG0) }); }, "Profil dikembalikan.").then(() => { DT.dirty = false; renderFooter(); dashRender(); }));
  F.onsubmit = e => {
    e.preventDefault(); sync();
    clearErrs(F);
    const need = (sel, msg) => { toast(msg); fieldErr(sel, msg); };
    if (!val("p-about")) return need("#p-about", "Paragraf tentang kami wajib diisi.");
    const noCity = W.offs.find(x => !x.city); if (noCity) return need(`#of-${noCity._k}-city`, "Kota setiap kantor wajib diisi.");
    const badMap = W.offs.find(x => x.map && !safeUrl(x.map)); if (badMap) return need(`#of-${badMap._k}-map`, "Tautan Google Maps harus diawali https://");
    const noDiv = W.divs.find(d => !d.pos); if (noDiv) return need(`#od-${noDiv._k}`, "Nama setiap divisi wajib diisi.");
    commit(() => {
      C.about = val("p-about").split(/\n\s*\n/).map(x => x.replace(/\s+/g, " ").trim()).filter(Boolean);
      C.vision = val("p-vis"); C.mission = lines(val("p-mis"));
      C.services = lines(val("p-svc")).map(l => { const [t, ...d] = l.split("|"); return { t: t.trim(), d: d.join("|").trim() }; });
      C.license = val("l-lic"); C.licenseDate = val("l-licd");
      C.legal = lines(val("l-list")).map(l => { const [t, n, st] = l.split("|").map(x => (x || "").trim()); return { t, n, s: st }; });
      C.offices = W.offs.map(({ _k, ...x }) => ({ ...x, label: x.label || x.city, photo: pv(`of-${_k}-ph`, x.photo || "") }));
      o.board = val("o-board"); o.director.pos = val("o-dir"); o.gm.pos = val("o-gm"); o.staff = lines(val("o-staff"));
      if (ph["o-dir-ph"]) o.director.photo = ph["o-dir-ph"]; if (ph["o-gm-ph"]) o.gm.photo = ph["o-gm-ph"];
      o.divisions = W.divs.map(({ _k, _subs, ...d }) => { const names = lines(_subs !== undefined ? _subs : d.subs.map(x => x.pos).join("\n")); return { ...d, photo: pv(`od-${_k}-ph`, d.photo || ""), subs: names.map((n, k) => ({ ...(d.subs[k] || {}), pos: n })) }; });
    }, "Profil & organisasi disimpan dan tampil di website.").then(ok => { if (ok) { DT.dirty = false; $("#pfState").textContent = "Semua perubahan tersimpan."; $("#pfState").classList.remove("dirty"); renderFooter(); } });
  };
}
function dashSettings(B) {
  B.innerHTML = `
    <form class="dform" id="stForm" novalidate>
      <div class="dpanel"><header><h3>Kontak utama</h3><p>Dipakai tombol WhatsApp, navbar, form kontak, dan footer.</p></header>
        <div class="fgrid">
          ${dfld("s-wa", "Nomor WhatsApp (format 62…)", C.wa, "tel", 'inputmode="numeric"', false, "Tanpa spasi atau tanda +, contoh 628112667100.")}
          ${dfld("s-wal", "Nomor WhatsApp yang ditampilkan", C.waLabel)}
          ${dfld("s-mail", "Email", C.email, "email")}${dfld("s-tel", "Telepon kantor", C.phone, "tel")}
        </div>
      </div>
      <div class="dpanel"><header><h3>Hero beranda</h3><p>Judul pembuka website. Buat singkat agar tidak terpotong di HP.</p></header>
        <div class="fgrid">
          ${dfld("s-h1", "Judul baris 1", C.heroL1, "text", 'maxlength="28"')}${dfld("s-h2", "Judul baris 2 (warna oranye)", C.heroL2, "text", 'maxlength="28"')}
          ${dfld("s-sub", "Deskripsi", C.heroSub, "textarea", 'maxlength="220" style="min-height:90px"', true, "Maksimal 220 karakter.")}
          ${dfld("s-tag", "Tagline", C.tagline)}${dfld("s-motto", "Motto", C.motto)}
        </div>
      </div>
      <div class="dsave"><span>Perubahan tampil di website setelah disimpan.</span><button type="button" class="dbtn ghost" id="stReset">Kembalikan awal</button><button type="submit" class="dbtn">${I("check")}Simpan Pengaturan</button></div>
    </form>`;
  $("#stReset").onclick = () => confirmBox("Kembalikan pengaturan awal?", "Kontak dan teks hero kembali seperti semula.", "Kembalikan", () => commit(() => { ["wa", "waLabel", "email", "phone", "heroL1", "heroL2", "heroSub", "tagline", "motto"].forEach(k => C[k] = clone(SITE0[k])); }, "Pengaturan dikembalikan.").then(() => { syncContact(); renderFooter(); dashRender(); }));
  $("#stForm").onsubmit = e => {
    e.preventDefault();
    const v = id => $("#" + id).value.trim();
    const wa = v("s-wa").replace(/\D/g, "");
    clearErrs($("#stForm"));
    const bad = (id, msg) => { fieldErr("#" + id, msg); toast(msg); };
    if (!/^62\d{8,13}$/.test(wa)) return bad("s-wa", "Nomor WhatsApp harus diawali 62, contoh 628112667100.");
    if (v("s-mail") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("s-mail"))) return bad("s-mail", "Format email belum benar, contoh nama@domain.com.");
    if (v("s-tel") && !/^[0-9 +()\-]{6,20}$/.test(v("s-tel"))) return bad("s-tel", "Telepon hanya boleh angka, spasi, +, -, dan tanda kurung.");
    if (!v("s-h1")) return bad("s-h1", "Judul baris 1 wajib diisi.");
    if (!v("s-h2")) return bad("s-h2", "Judul baris 2 wajib diisi.");
    commit(() => Object.assign(C, { wa, waLabel: v("s-wal") || wa, email: v("s-mail"), phone: v("s-tel"), heroL1: v("s-h1"), heroL2: v("s-h2"), heroSub: v("s-sub"), tagline: v("s-tag"), motto: v("s-motto") }), "Pengaturan disimpan dan tampil di website.").then(ok => { if (ok) { DT.dirty = false; syncContact(); renderFooter(); } });
  };
  $("#stForm").addEventListener("input", () => { DT.dirty = true; });
}
function dashData(B) {
  const json = JSON.stringify({ assets: DB.assets, news: DB.news, site: Object.fromEntries(SITE_KEYS.map(k => [k, C[k]])), org: KJ.org }, null, 1);
  B.innerHTML = `
    <div class="dpanel"><header><h3>Data demo</h3><p>Semua aset resmi dari website lama sudah lewat tanggal lelang. Data demo hanya untuk presentasi desain.</p></header>
      <label class="dswitch"><input type="checkbox" id="dDemo" ${demo ? "checked" : ""}><span class="dsw" aria-hidden="true"></span><span><b>Tampilkan aset demo di website</b><small>${demo ? "Aktif. Matikan sebelum peluncuran." : "Nonaktif. Hanya data resmi yang tampil."}</small></span></label>
    </div>
    <div class="dpanel"><header><h3>Ekspor &amp; impor</h3><p>Cadangkan seluruh data (aset, berita, profil, pengaturan) atau pindahkan ke browser lain.</p></header>
      <div class="dtools"><button type="button" class="dbtn" id="dExp">${I("download-simple")}Unduh cadangan JSON</button><label class="dbtn ghost">${I("upload-simple")}Impor JSON<input type="file" id="dImp" accept="application/json" hidden></label><button type="button" class="dbtn ghost" id="dCpy">${I("copy")}Salin JSON</button></div>
      <textarea class="copybox" id="dJson" readonly aria-label="Data JSON">${esc(json)}</textarea>
    </div>
    <div class="dpanel danger"><header><h3>Reset</h3><p>Hapus semua perubahan di browser ini dan kembali ke data awal.</p></header>
      <button type="button" class="dbtn danger" id="dRst">${I("arrows-clockwise")}Kembalikan semua data awal</button>
    </div>`;
  $("#dDemo").onchange = e => { demo = e.target.checked; try { sessionStorage.setItem("kjl.demo", demo ? "1" : "0"); } catch (er) {} toast(demo ? "Aset demo ditampilkan." : "Aset demo disembunyikan."); dashRender(); };
  $("#dExp").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([json], { type: "application/json" })); a.download = "kompas-jaya-data.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  $("#dCpy").onclick = async () => { try { await navigator.clipboard.writeText(json); toast("JSON disalin."); } catch (e) { $("#dJson").select(); toast("Tekan Ctrl/Cmd + C untuk menyalin."); } };
  $("#dImp").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const d = JSON.parse(await f.text()); if (!Array.isArray(d.assets) || !Array.isArray(d.news)) throw 0;
      confirmBox("Impor data ini?", `${d.assets.length} aset dan ${d.news.length} berita akan menggantikan data di browser ini.`, "Impor", () => commit(() => applyData(d), "Data diimpor.").then(() => { e.target.value = ""; syncContact(); renderFooter(); dashRender(); }));
    } catch (er) { e.target.value = ""; toast("File JSON tidak valid. Pakai file cadangan yang diunduh dari halaman ini."); }
  };
  $("#dRst").onclick = () => confirmBox("Kembalikan semua data awal?", "Aset, berita, profil, dan pengaturan yang diubah di browser ini akan hilang.", "Kembalikan", () => commit(() => applyData({ assets: clone(KJ.assets), news: clone(KJ.news), site: clone(SITE0), org: clone(ORG0) }), "Semua data dikembalikan.").then(() => { syncContact(); renderFooter(); dashRender(); }));
}
const fld = (id, label, val = "", type = "text", extra = "", full = false, hint = "") => `<div class="fld ${full ? "full" : ""}"><label for="${id}">${label}</label>${type === "textarea" ? `<textarea id="${id}" ${extra}>${esc(val)}</textarea>` : `<input id="${id}" type="${type}" value="${esc(val ?? "")}" ${extra}>`}${hint ? `<small>${hint}</small>` : ""}</div>`;
const slug = t => String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) + "-" + Math.random().toString(36).slice(2, 6);
function compress(file, max = 1400, q = .78) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => { const s = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement("canvas"); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL("image/jpeg", q)); }; im.onerror = rej; im.src = r.result; }; r.onerror = rej; r.readAsDataURL(file); });
}
/* ---------- form pages (not pop-ups): live preview, then review & confirm before saving ---------- */
function formShell(B, { kind, isNew, sections, preview }) {
  B.innerHTML = `<form class="fp" id="fp" novalidate>
    <div class="fp-main">
      <nav class="fp-steps" aria-label="Bagian formulir">${sections.map((s, i) => `<a href="#fs-${i}" data-fs="${i}"><span>${pad(i + 1)}</span>${esc(s.t)}</a>`).join("")}</nav>
      ${sections.map((s, i) => `<section class="dpanel fp-sec" id="fs-${i}"><header><span class="fp-n">${pad(i + 1)}</span><div><h3>${esc(s.t)}</h3>${s.d ? `<p>${esc(s.d)}</p>` : ""}</div></header><div class="fgrid">${s.html}</div></section>`).join("")}
    </div>
    <aside class="fp-side">
      <div class="fp-prev"><div class="fpv-top"><span class="fpv-dot"></span><span class="fpv-dot"></span><span class="fpv-dot"></span><small>Pratinjau di website</small></div><div class="fpv-body" id="fpPrev">${preview}</div></div>
      <p class="fp-hint">${I("info")} Perubahan belum tersimpan sampai Anda menekan <b>Tinjau &amp; Simpan</b> lalu mengonfirmasi.</p>
    </aside>
    <div class="fp-bar"><span class="fp-state" id="fpState">${isNew ? "Draf baru" : "Belum ada perubahan"}</span><a class="dbtn ghost" href="${dHash(kind)}" id="fpCancel">Batal</a><button type="submit" class="dbtn">${I("eye")}Tinjau &amp; Simpan</button></div>
  </form>`;
  const io = "IntersectionObserver" in window && new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) $$("[data-fs]").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + en.target.id)); }), { rootMargin: "-40% 0px -55% 0px" });
  io && $$(".fp-sec", B).forEach(s => io.observe(s));
  $$("[data-fs]", B).forEach(a => a.onclick = e => { e.preventDefault(); $(a.getAttribute("href")).scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); });
  $("#fpCancel").onclick = e => { if (!DT.dirty) return; e.preventDefault(); confirmBox("Buang perubahan?", "Perubahan yang belum disimpan akan hilang.", "Buang", () => { DT.dirty = false; location.hash = dHash(kind); }); };
}
function reviewBox(rows, isNew, ok) {
  const ch = rows.filter(r => isNew ? r[2] !== "" : r[1] !== r[2]);
  if (!ch.length) { toast("Belum ada perubahan untuk disimpan."); return; }
  modal(`<div class="rv"><span class="rv-ic">${I("check-square-offset")}</span><h3>${isNew ? "Tinjau data baru" : "Tinjau perubahan"}</h3><p class="mute">Periksa sekali lagi. Data baru tampil di website setelah Anda mengonfirmasi.</p>
    <ul class="rv-list">${ch.map(([label, from, to]) => `<li><small>${esc(label)}</small>${isNew ? "" : `<s>${esc(String(from || "—")).slice(0, 140)}</s>`}<b>${esc(String(to || "—")).slice(0, 180)}</b></li>`).join("")}</ul>
    <div class="acts"><button class="btn btn-ghost on-light" type="button" data-close>Kembali edit</button><button class="btn btn-dark" type="button" id="rvOk">Konfirmasi &amp; Simpan</button></div></div>`, () => { $("#rvOk").onclick = () => { closeModal(); ok(); }; }, "modal-rv");
}
function assetPage(B, x) {
  const a = x ? clone(x) : { photos: [], docs: [], category: "Tanah & Bangunan", platform: "lelang.go.id" };
  const orig = clone(a);
  const owners = [...new Set(DB.assets.map(y => y.owner))];
  const cats = ["Tanah", "Tanah & Bangunan", "Tanah, Bangunan & Barang Bergerak", "Kendaraan", "Barang Bergerak", "Lainnya"];
  if (!cats.includes(a.category)) cats.push(a.category);
  const docsTxt = (a.docs || []).filter(d => d.url).map(d => `${d.label} | ${d.url}`).join("\n");
  const F = [["f-title", "title", "Judul"], ["f-cat", "category", "Kategori"], ["f-owner", "owner", "Bank / PT"], ["f-addr", "address", "Alamat"], ["f-city", "city", "Kota"], ["f-prov", "province", "Provinsi"], ["f-date", "date", "Tanggal lelang"], ["f-dep", "depositDeadline", "Batas setor jaminan"], ["f-time", "time", "Jam mulai"], ["f-tend", "timeEnd", "Jam selesai"], ["f-method", "method", "Metode"], ["f-org", "organizer", "Penyelenggara"], ["f-plat", "platform", "Platform"], ["f-lot", "lot", "Kode lot"], ["f-limit", "limit", "Nilai limit"], ["f-depo", "deposit", "Uang jaminan"], ["f-stat", "statusOverride", "Status"], ["f-land", "landArea", "Luas tanah"], ["f-bld", "buildingArea", "Luas bangunan"], ["f-floor", "floors", "Lantai"], ["f-bed", "bedrooms", "Kamar tidur"], ["f-brand", "brand", "Merek/tipe"], ["f-year", "year", "Tahun"], ["f-cert", "certificate", "Bukti kepemilikan"], ["f-desc", "description", "Keterangan"], ["f-contact", "contact", "Kontak khusus"]];
  formShell(B, { kind: "assets", isNew: !x, preview: "", sections: [
    { t: "Informasi utama", d: "Judul tampil di kartu dan halaman detail aset.", html: `
      ${fld("f-title", "Judul aset <em>*</em>", a.title, "text", 'required maxlength="120"', true)}
      <div class="fld"><label for="f-cat">Kategori <em>*</em></label><select id="f-cat">${cats.map(c => `<option ${c === a.category ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
      ${fld("f-owner", "Bank / PT <em>*</em>", a.owner, "text", 'list="ownl" required', false, "Pilih yang ada atau ketik nama baru.")}<datalist id="ownl">${owners.map(o => `<option value="${esc(o)}">`).join("")}</datalist>` },
    { t: "Foto aset", d: "Foto pertama menjadi foto utama. Foto dikompres otomatis.", html: `<div class="fld full"><label class="fdrop" for="f-ph">${I("upload-simple")}<b>Pilih atau seret foto ke sini</b><small>JPG atau PNG, beberapa sekaligus</small><input id="f-ph" type="file" accept="image/*" multiple></label><div class="phs" id="phs"></div></div>` },
    { t: "Lokasi", html: `${fld("f-addr", "Alamat", a.address, "text", "", true)}${fld("f-city", "Kota / kabupaten", a.city)}${fld("f-prov", "Provinsi", a.province)}` },
    { t: "Jadwal lelang", d: "Kosongkan tanggal bila jadwal belum dikonfirmasi.", html: `
      ${fld("f-date", "Tanggal lelang", a.date, "date")}${fld("f-dep", "Batas setor jaminan", a.depositDeadline, "date")}
      ${fld("f-time", "Jam mulai (WIB)", a.time, "time")}${fld("f-tend", "Jam selesai (WIB)", a.timeEnd, "time")}
      ${fld("f-method", "Metode penawaran", a.method, "text", 'placeholder="Open Bidding / Close Bidding"')}${fld("f-org", "Penyelenggara", a.organizer, "text", 'placeholder="KPKNL …"')}
      ${fld("f-plat", "Platform / lokasi lelang", a.platform)}${fld("f-lot", "Kode lot", a.lot)}
      ${fld("f-limit", "Nilai limit (Rp)", a.limit ?? "", "number", 'min="0" step="1"')}${fld("f-depo", "Uang jaminan (Rp)", a.deposit ?? "", "number", 'min="0" step="1"')}
      <div class="fld"><label for="f-stat">Status</label><select id="f-stat">${[["", "Otomatis dari jadwal"], ["soon", ST.soon], ["upcoming", ST.upcoming], ["live", ST.live], ["ended", ST.ended]].map(o => `<option value="${o[0]}" ${o[0] === (a.statusOverride || "") ? "selected" : ""}>${o[1]}</option>`).join("")}</select><small>Biarkan otomatis kecuali ada perubahan jadwal resmi.</small></div>` },
    { t: "Detail aset", html: `
      ${fld("f-land", "Luas tanah", a.landArea, "text", 'placeholder="mis. 138 m²"')}${fld("f-bld", "Luas bangunan", a.buildingArea)}
      ${fld("f-floor", "Jumlah lantai", a.floors)}${fld("f-bed", "Kamar tidur", a.bedrooms)}
      ${fld("f-brand", "Merek / tipe (non-properti)", a.brand)}${fld("f-year", "Tahun (non-properti)", a.year)}
      ${fld("f-cert", "Bukti kepemilikan", a.certificate, "text", "", true)}
      ${fld("f-desc", "Keterangan", a.description, "textarea", "", true)}
      ${fld("f-contact", "Kontak khusus (opsional)", a.contact, "text", "", true, "Mis. nomor PIC pada brosur. WhatsApp utama tetap dipakai untuk tombol.")}
      ${fld("f-docs", "Tautan dokumen resmi", docsTxt, "textarea", 'placeholder="Label | https://…"', true, "Satu dokumen per baris, format: Label | URL")}` }
  ] });
  const v = id => $("#" + id).value.trim();
  const read = () => { const o = {}; F.forEach(([id, k]) => o[k] = v(id)); o.limit = o.limit === "" ? null : Number(o.limit); o.deposit = o.deposit === "" ? null : Number(o.deposit); return o; };
  const draw = () => {
    const d = { ...a, ...read(), id: a.id || "pratinjau" }; if (!d.photos.length) d.photos = ["assets/img/papan.jpg"]; if (!d.title) d.title = "Judul aset";
    $("#fpPrev").innerHTML = `${card(d, 'tabindex="-1" onclick="return false"')}<dl class="fpv-dl"><div><dt>Nilai limit</dt><dd>${rupiah(d.limit) || "—"}</dd></div><div><dt>Jaminan</dt><dd>${rupiah(d.deposit) || "—"}</dd></div><div><dt>Lokasi</dt><dd>${esc(locLabel(d) || d.address || "—")}</dd></div><div><dt>Status</dt><dd>${status(d).label}</dd></div></dl>`;
  };
  const drawPh = () => { $("#phs").innerHTML = a.photos.map((p, i) => `<div><img src="${esc(IMG(p, 480))}" alt="Foto ${i + 1}">${i === 0 ? "<span>Utama</span>" : ""}<button type="button" data-rm="${i}" aria-label="Hapus foto ${i + 1}">${I("x")}</button></div>`).join(""); draw(); };
  const mark = () => { DT.dirty = true; $("#fpState").textContent = "Ada perubahan belum disimpan"; $("#fpState").classList.add("dirty"); };
  drawPh();
  $("#fp").addEventListener("input", () => { mark(); draw(); }); $("#fp").addEventListener("change", draw);
  $("#phs").onclick = e => { const b = e.target.closest("[data-rm]"); if (b) { a.photos.splice(Number(b.dataset.rm), 1); mark(); drawPh(); } };
  $("#f-ph").onchange = async e => { for (const f of e.target.files) { try { a.photos.push(await compress(f)); } catch (er) { toast("Gagal memproses " + f.name); } } e.target.value = ""; mark(); drawPh(); };
  $("#fp").onsubmit = e => {
    e.preventDefault();
    clearErrs($("#fp"));
    const miss = [["f-title", "Judul aset wajib diisi."], ["f-owner", "Bank / PT wajib diisi."]].filter(([id]) => !v(id));
    if (miss.length) { miss.forEach(([id, m], i) => fieldErr("#" + id, m, i === 0)); toast(miss.length > 1 ? "Lengkapi kolom yang ditandai." : miss[0][1]); return; }
    const nv = read();
    const bad = (id, msg) => { fieldErr("#" + id, msg); toast(msg); };
    if (v("f-title").length < 5) return bad("f-title", "Judul aset terlalu pendek, minimal 5 karakter.");
    if (nv.year && !/^(19|20)\d{2}$/.test(nv.year)) return bad("f-year", "Tahun harus 4 angka, contoh 2018.");
    if (nv.date && nv.depositDeadline && nv.depositDeadline > nv.date) return bad("f-dep", "Batas setor jaminan harus sebelum atau sama dengan tanggal lelang.");
    if (nv.time && nv.timeEnd && nv.timeEnd <= nv.time) return bad("f-tend", "Jam selesai harus setelah jam mulai.");
    if (nv.limit !== null && (!isFinite(nv.limit) || nv.limit < 0)) return bad("f-limit", "Nilai limit harus angka dan tidak boleh minus.");
    if (nv.deposit !== null && (!isFinite(nv.deposit) || nv.deposit < 0)) return bad("f-depo", "Uang jaminan harus angka dan tidak boleh minus.");
    const badDoc = v("f-docs").split("\n").map(l => l.trim()).filter(Boolean).find(l => { const q = l.split("|"); return q.length < 2 || !safeUrl(q.slice(1).join("|").trim()); });
    if (badDoc) return bad("f-docs", `Tautan dokumen “${badDoc.slice(0, 40)}” tidak valid. Pakai format Label | https://…`);
    const docs = (a.docs || []).filter(d => d.img).concat(v("f-docs").split("\n").map(l => l.split("|")).filter(p => p.length > 1 && safeUrl(p.slice(1).join("|").trim())).map(p => ({ label: p[0].trim() || "Dokumen", url: p.slice(1).join("|").trim() })));
    const rows = F.map(([, k, label]) => [label, orig[k] ?? "", nv[k] ?? ""]).map(r => [r[0], String(r[1]), String(r[2])]);
    if (a.photos.join() !== (orig.photos || []).join()) rows.push(["Foto", `${(orig.photos || []).length} foto`, `${a.photos.length} foto`]);
    if (docsTxt !== v("f-docs")) rows.push(["Dokumen", docsTxt, v("f-docs")]);
    reviewBox(rows, !x, () => {
      const rec = { ...clone(a), ...nv, docs };
      if (!rec.photos.length) rec.photos = ["assets/img/papan.jpg"];
      commit(() => {
        if (x) { const id = x.id, cur = DB.assets.find(y => y.id === id); if (!cur) throw new Error("hilang"); Object.keys(cur).forEach(k => delete cur[k]); Object.assign(cur, rec, { id }); }
        else { rec.id = slug(rec.title); DB.assets.unshift(rec); }
      }, x ? "Aset diperbarui." : "Aset ditambahkan dan tampil di website.").then(ok => { if (ok) { DT.dirty = false; location.hash = dHash("assets"); } });
    });
  };
}
function newsPage(B, x) {
  const n = x ? clone(x) : { category: "Kemitraan", date: new Date().toLocaleDateString("sv-SE") };
  const orig = clone(n);
  const F = [["n-title", "title", "Judul"], ["n-date", "date", "Tanggal terbit"], ["n-cat", "category", "Kategori"], ["n-ex", "excerpt", "Ringkasan"], ["n-body", "body", "Isi artikel"], ["n-src", "source", "Tautan sumber"]];
  formShell(B, { kind: "news", isNew: !x, preview: "", sections: [
    { t: "Judul & ringkasan", d: "Judul dan ringkasan tampil maksimal dua baris di kartu berita.", html: `
      ${fld("n-title", "Judul <em>*</em>", n.title, "text", 'required maxlength="140"', true)}
      ${fld("n-date", "Tanggal terbit <em>*</em>", n.date, "date", "required")}${fld("n-cat", "Kategori", n.category, "text", 'list="ncl"')}<datalist id="ncl"><option value="Kemitraan"><option value="Edukasi"><option value="Pengumuman"><option value="Kegiatan"></datalist>
      ${fld("n-ex", "Ringkasan <em>*</em>", n.excerpt, "textarea", 'required maxlength="260" style="min-height:90px"', true)}` },
    { t: "Thumbnail", html: `<div class="fld full"><label class="fdrop" for="n-th">${I("image")}<b>Pilih gambar thumbnail</b><small>Rasio lanskap disarankan</small><input id="n-th" type="file" accept="image/*"></label><div class="phs" id="nth"></div></div>` },
    { t: "Isi artikel", html: `${fld("n-body", "Isi artikel", n.body, "textarea", 'style="min-height:240px"', true, "Pisahkan paragraf dengan satu baris kosong.")}${fld("n-src", "Tautan sumber (opsional)", n.source, "url", "", true)}` }
  ] });
  const v = id => $("#" + id).value.trim();
  const read = () => { const o = {}; F.forEach(([id, k]) => o[k] = v(id)); return o; };
  const draw = () => { const d = { ...n, ...read(), id: n.id || "pratinjau" }; if (!d.title) d.title = "Judul berita"; if (!d.excerpt) d.excerpt = "Ringkasan berita tampil di sini."; $("#fpPrev").innerHTML = ncard(d, "feat").replace("<a ", '<a tabindex="-1" onclick="return false" '); };
  const mark = () => { DT.dirty = true; $("#fpState").textContent = "Ada perubahan belum disimpan"; $("#fpState").classList.add("dirty"); };
  const drawTh = () => { $("#nth").innerHTML = n.thumb && !n.logo ? `<div><img src="${esc(n.thumb)}" alt="Thumbnail"><button type="button" data-rmth aria-label="Hapus thumbnail">${I("x")}</button></div>` : ""; draw(); };
  drawTh();
  $("#fp").addEventListener("input", () => { mark(); draw(); });
  $("#nth").onclick = e => { if (e.target.closest("[data-rmth]")) { n.thumb = ""; mark(); drawTh(); toast("Thumbnail dihapus. Website memakai gambar bawaan sampai Anda memilih yang baru."); } };
  $("#n-th").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { n.thumb = await compress(f, 1400); n.logo = false; e.target.value = ""; mark(); drawTh(); } catch (er) { toast("Gagal memproses gambar."); } };
  $("#fp").onsubmit = e => {
    e.preventDefault();
    clearErrs($("#fp"));
    const miss = [["n-title", "Judul berita wajib diisi."], ["n-date", "Tanggal terbit wajib diisi."], ["n-ex", "Ringkasan wajib diisi."]].filter(([id]) => !v(id));
    if (miss.length) { miss.forEach(([id, m], i) => fieldErr("#" + id, m, i === 0)); toast(miss.length > 1 ? "Lengkapi kolom yang ditandai." : miss[0][1]); return; }
    const bad = (id, msg) => { fieldErr("#" + id, msg); toast(msg); };
    if (v("n-title").length < 5) return bad("n-title", "Judul berita terlalu pendek, minimal 5 karakter.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v("n-date")) || isNaN(new Date(v("n-date")))) return bad("n-date", "Tanggal terbit belum benar.");
    if (v("n-src") && !safeUrl(v("n-src"))) return bad("n-src", "Tautan sumber harus diawali https://");
    const nv = read();
    const rows = F.map(([, k, label]) => [label, String(orig[k] ?? ""), String(nv[k] ?? "")]);
    if ((n.thumb || "") !== (orig.thumb || "")) rows.push(["Thumbnail", orig.thumb ? "Gambar lama" : "", n.thumb ? "Gambar baru" : "Dihapus, memakai gambar bawaan"]);
    reviewBox(rows, !x, () => {
      const rec = { ...clone(n), ...nv };
      commit(() => {
        if (x) { const id = x.id, cur = DB.news.find(y => y.id === id); if (!cur) throw new Error("hilang"); Object.keys(cur).forEach(k => delete cur[k]); Object.assign(cur, rec, { id }); }
        else { rec.id = slug(rec.title); DB.news.unshift(rec); }
      }, x ? "Berita diperbarui." : "Berita ditambahkan dan tampil di website.").then(ok => { if (ok) { DT.dirty = false; location.hash = dHash("news"); } });
    });
  };
}

/* =========================================================
   UI: modal, confirm, toast, lightbox
   ========================================================= */
let lastFocus = null;
function modal(html, bind, cls = "") {
  lastFocus = document.activeElement;
  const mc = $("#modalCard"); mc.className = "modal-card" + (cls ? " " + cls : ""); mc.innerHTML = html; $("#modal").dataset.kind = cls;
  const h = $("h3", mc); if (h) { h.id = "modalTitle"; $("#modal").setAttribute("aria-labelledby", "modalTitle"); } else $("#modal").removeAttribute("aria-labelledby");
  $("#modal").hidden = false; document.body.style.overflow = "hidden";
  bind && bind();
  const f = $("#modalCard input, #modalCard button, #modalCard select"); f && f.focus();
}
function closeModal() { $("#modal").hidden = true; document.body.style.overflow = ""; lastFocus && lastFocus.focus && lastFocus.focus(); }
$("#modal").addEventListener("click", e => { if (e.target.id === "modal" || e.target.closest("[data-close]")) closeModal(); });
function confirmBox(title, text, okLabel, ok, danger = /^(Hapus|Buang|Keluar)/.test(okLabel)) {
  modal(`<h3>${esc(title)}</h3><p class="mute">${esc(text)}</p><div class="acts"><button class="btn btn-ghost on-light" type="button" data-close>Batal</button><button class="btn btn-dark${danger ? " btn-danger" : ""}" type="button" id="okb">${esc(okLabel)}</button></div>`, () => { $("#okb").onclick = () => { closeModal(); ok(); }; }, "modal-cf");
}
/* inline form errors: message under the field, aria-invalid, focus; cleared as soon as the field changes */
function fieldErr(target, msg, focus = true) {
  const el = typeof target === "string" ? $(target) : target; if (!el) return;
  const box = el.closest(".fld") || el.parentElement; const id = (el.id || "f") + "-err";
  let p = document.getElementById(id); if (!p) { p = document.createElement("p"); p.className = "ferr"; p.id = id; p.setAttribute("role", "alert"); box.appendChild(p); }
  p.textContent = msg; el.setAttribute("aria-invalid", "true");
  const d = (el.getAttribute("aria-describedby") || "").split(" ").filter(x => x && x !== id); el.setAttribute("aria-describedby", d.concat(id).join(" "));
  if (focus) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } el.scrollIntoView && el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }); }
}
function clearErr(el) {
  if (!el || !el.hasAttribute || !el.hasAttribute("aria-invalid")) return;
  el.removeAttribute("aria-invalid"); const id = el.id + "-err"; const p = document.getElementById(id); p && p.parentNode.removeChild(p);
  const d = (el.getAttribute("aria-describedby") || "").split(" ").filter(x => x && x !== id); d.length ? el.setAttribute("aria-describedby", d.join(" ")) : el.removeAttribute("aria-describedby");
}
function clearErrs(root) { root && $$("[aria-invalid]", root).forEach(clearErr); }
["input", "change"].forEach(t => document.addEventListener(t, e => { const el = e.target; if (el && el.closest && el.closest(".db, .modal")) clearErr(el); }));
let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2800); }
const LB = { items: [], i: 0, from: null };
function lightbox(items, i, from) {
  Object.assign(LB, { items, i, from }); drawLb(); $("#lb").hidden = false; document.body.style.overflow = "hidden"; $(".lb-x").focus();
  $$(".lb-nav").forEach(b => b.hidden = items.length < 2);
}
function drawLb() { const it = LB.items[LB.i]; const im = $("#lbImg"); im.src = it.src; im.alt = it.cap || ""; $("#lbCap").textContent = it.cap || ""; if (window.gsap && !reduce) gsap.fromTo(im, { opacity: 0, scale: .98 }, { opacity: 1, scale: 1, duration: .5, ease: "power3.out" }); }
function closeLb() { $("#lb").hidden = true; document.body.style.overflow = ""; LB.from && LB.from.focus(); }
$("#lb").addEventListener("click", e => {
  const a = e.target.closest("[data-lb]")?.dataset.lb;
  if (a === "close" || e.target.id === "lb") closeLb();
  if (a === "prev") { LB.i = (LB.i - 1 + LB.items.length) % LB.items.length; drawLb(); }
  if (a === "next") { LB.i = (LB.i + 1) % LB.items.length; drawLb(); }
});
document.addEventListener("keydown", e => {
  if (!$("#lb").hidden) {
    if (e.key === "Escape") closeLb();
    if (e.key === "ArrowRight" && LB.items.length > 1) { LB.i = (LB.i + 1) % LB.items.length; drawLb(); }
    if (e.key === "ArrowLeft" && LB.items.length > 1) { LB.i = (LB.i - 1 + LB.items.length) % LB.items.length; drawLb(); }
  } else if (!$("#modal").hidden && e.key === "Escape") closeModal();
  else if (FP.el) { if (e.key === "Escape") fpClose(); else if (e.key === "Tab") fpTrap(e); }
  else if (e.key === "Escape" && $(".db.side-open")) dashSide(false);
  else if (!$("#mnav").hidden && e.key === "Escape") toggleMenu(false);
});

/* =========================================================
   FOOTER, NAV, ANIMATION, ROUTER
   ========================================================= */
function renderFooter() {
  const cities = C.offices.map(o => o.city).filter((v, i, a) => a.indexOf(v) === i);
  $("#footer").innerHTML = `<div class="fcard">
    <div class="f-ghost" aria-hidden="true">KOMPAS JAYA</div>
    <div class="f-hero">
      <p class="f-note">Transparansi dalam<br>penawaran harga.</p>
      <div class="f-mid">
        <span class="hero-tag">${esc(C.license)} · Sejak 2019</span>
        <p class="f-h">Balai Lelang Terdepan<br><span>dan Terpercaya</span></p>
        <div class="f-acts"><a class="btn btn-light" href="#aset">Lihat Semua Aset ${AR}</a><a class="btn btn-ghost" href="#home" data-go="prosedur">Prosedur Lelang</a></div>
      </div>
      <p class="f-note r">Pra lelang, pelaksanaan,<br>dan pasca lelang.</p>
    </div>
    <div class="f-rule"><i></i><i></i></div>
    <div class="f-cols">
      <nav aria-label="Navigasi footer"><p>Navigasi</p><a href="#home">Beranda</a><a href="#profile">Profile</a><a href="#aset">Aset</a><a href="#berita">Berita</a></nav>
      <div><p>Layanan</p><a href="#home" data-go="prosedur">Pra Lelang</a><a href="#home" data-go="prosedur">Pelaksanaan Lelang</a><a href="#home" data-go="prosedur">Pasca Lelang</a><a href="#aset">Katalog Aset</a></div>
      <div><p>Hubungi</p><a href="${waLink()}" target="_blank" rel="noopener">WhatsApp ${esc(C.waLabel)}</a><a href="mailto:${esc(C.email)}">${esc(C.email)}</a><a href="tel:${esc(C.phone.replace(/\D/g, ""))}">${esc(C.phone)}</a></div>
      <div><p>Kantor</p>${cities.map(c => `<span>${esc(c)}</span>`).join("")}</div>
    </div>
    <div class="f-rule"><i></i><i></i></div>
    <div class="f-bar2">
      <span class="fb-l">© ${new Date().getFullYear()} ${esc(C.name)}</span>
      <button type="button" class="fb-top" id="toTop">Kembali ke atas <i aria-hidden="true">${I("arrow-up-bold")}</i></button>
      <span class="fb-r" id="clock">Jakarta</span>
    </div>
  </div>`;
  $("#toTop").onclick = () => window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  $$("#footer [data-go]").forEach(a => a.addEventListener("click", e => { const id = a.dataset.go; const go = () => { const t = $("#" + id); t && t.scrollIntoView({ behavior: reduce ? "auto" : "smooth" }); }; if ((location.hash || "#home") === "#home") { e.preventDefault(); go(); } else { pendingScroll = id; } }));
  const tick = () => { const el = $("#clock"); if (!el) return; const f = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date()); el.textContent = `${f.replace(/\./g, ":")} WIB · Jakarta`; };
  tick(); clearInterval(renderFooter._t); renderFooter._t = setInterval(tick, 30000);
}
function syncContact() {
  $$('[data-c="wa"]').forEach(a => { a.href = waLink(); a.textContent = C.waLabel; });
  $$('[data-c="email"]').forEach(a => { a.href = "mailto:" + C.email; a.textContent = C.email; });
  $("#navWa").href = waLink();
}
let pendingScroll = null;
const nav = $("#nav");
let navCompact = null;
const onScroll = () => {
  if (document.body.classList.contains("is-dash")) return;
  const top = $(".phero, .dhero, .art-hero");
  const kh = $(".kh");
  /* home: the navbar stays open for the whole hero and folds once the photo is captured */
  const c = kh ? (heroEnd ? scrollY > heroEnd() : kh.getBoundingClientRect().bottom < 120) : top ? top.getBoundingClientRect().bottom < 120 : scrollY > 140;
  nav.classList.toggle("is-scrolled", scrollY > 24);
  if (c !== navCompact) { navCompact = c; nav.classList.toggle("is-compact", c); }
  nav.classList.toggle("on-hero", !!kh && !c);
};
addEventListener("scroll", onScroll, { passive: true });
addEventListener("scroll", () => { const f = $(".filters"); if (!f) return; const top = parseFloat(getComputedStyle(f).top) || 0; f.classList.toggle("stuck", f.getBoundingClientRect().top <= top + 1); }, { passive: true });
function toggleMenu(open) {
  const m = $("#mnav"), b = $("#burger");
  b.setAttribute("aria-expanded", open); b.setAttribute("aria-label", open ? "Tutup menu" : "Buka menu");
  document.body.classList.toggle("menu-open", open);
  document.body.style.overflow = open ? "hidden" : "";
  if (!window.gsap || reduce) { m.hidden = !open; return; }
  gsap.killTweensOf([m, "#mnav .mn-links a", "#mnav .mn-foot > *", "#mnav .mn-top"]);
  if (open) {
    m.hidden = false;
    gsap.fromTo(m, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: .7, ease: "expo.inOut" });
    gsap.fromTo("#mnav .mn-links a", { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .8, stagger: .06, ease: "power4.out", delay: .25 });
    gsap.fromTo("#mnav .mn-top, #mnav .mn-foot > *", { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: .6, stagger: .05, ease: "power3.out", delay: .4 });
  } else {
    gsap.to(m, { clipPath: "inset(0 0 100% 0)", duration: .55, ease: "expo.inOut", onComplete: () => { m.hidden = true; gsap.set(m, { clearProps: "clipPath" }); } });
  }
}
$("#burger").onclick = () => toggleMenu(!document.body.classList.contains("menu-open"));
$("#mnav").addEventListener("click", e => { if (e.target.closest("a[href^='#']")) toggleMenu(false); });
$("[data-skip]").addEventListener("click", e => { e.preventDefault(); $("#app").focus(); });
$("#demoOff").onclick = () => setDemo(false);
$("#demoBar").hidden = true;

/* ---------- reveal system: plays when an element enters the viewport (never gets stuck) ---------- */
let RV = [];
function revealSetup() {
  RV = [];
  const add = (el, from, to) => { gsap.set(el, from); RV.push({ el, to }); };
  $$("[data-rv], [data-reveal]").forEach(el => add(el, { y: 28, opacity: 0 }, () => gsap.to(el, { y: 0, opacity: 1, duration: .9, ease: "power3.out" })));
  $$("[data-stagger]").forEach(g => { const kids = [...g.children]; gsap.set(kids, { y: 36, opacity: 0 }); RV.push({ el: g, to: () => gsap.to(kids, { y: 0, opacity: 1, duration: .9, ease: "power3.out", stagger: .08 }) }); });
  $$("[data-clip]").forEach(el => add(el, { clipPath: "inset(10% 6% 10% 6% round 28px)" }, () => gsap.to(el, { clipPath: "inset(0% 0% 0% 0% round 28px)", duration: 1.3, ease: "expo.out", onComplete: () => gsap.set(el, { clearProps: "clipPath" }) })));
  revealCheck();
}
function revealCheck() {
  if (!RV.length) return;
  const lim = innerHeight * .92, atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 8;
  RV = RV.filter(r => { const t = r.el.getBoundingClientRect().top; if (t < lim || (atEnd && t < innerHeight * 1.2)) { r.to(); return false; } return true; });
}
let rvRaf = 0;
addEventListener("scroll", () => { if (!rvRaf) rvRaf = requestAnimationFrame(() => { rvRaf = 0; revealCheck(); }); }, { passive: true });
addEventListener("resize", () => revealCheck());

let mm = null, marqTl = null, flyMeasure = null, flyTick = null, ringRaf = null, riTimer = null, jhResize = null, heroEnd = null;
function splitWords(el) {
  if (el.dataset.done) return $$(".w", el);
  el.innerHTML = el.textContent.trim().split(/\s+/).map(w => `<span class="w">${esc(w)}</span>`).join(" ");
  el.dataset.done = "1"; return $$(".w", el);
}
/* split each heading line into words for the blur → sharp reveal */
function blurWords(el) {
  if (el.dataset.bw) return $$(".bw", el);
  $$(".line>span", el).forEach(sp => { sp.innerHTML = sp.innerHTML.split(/(\s+)/).map(t => /^\s+$/.test(t) || !t ? t : `<span class="bw">${t}</span>`).join(""); });
  el.dataset.bw = "1"; return $$(".bw", el);
}
/* the same for a plain paragraph */
function blurText(el) {
  if (el.dataset.bw) return $$(".bw", el);
  el.innerHTML = el.textContent.trim().split(/\s+/).map(w => `<span class="bw">${esc(w)}</span>`).join(" ");
  el.dataset.bw = "1"; return $$(".bw", el);
}
/* position of el inside an ancestor, ignoring transforms (offset chain) */
function relRect(el, anc) {
  let x = 0, y = 0, n = el;
  while (n && n !== anc) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}
/* shrink the newspaper typography until the paper fits one screen */
function fitPaper() {
  const wrap = $(".hs-paper"), p = $(".paper"); if (!wrap || !p) return;
  let k = 1; p.style.setProperty("--pk", 1);
  const avail = () => wrap.clientHeight;
  for (let i = 0; i < 9 && p.scrollHeight > avail() + 1 && k > .64; i++) { k -= .05; p.style.setProperty("--pk", k.toFixed(2)); }
}
function animate() {
  if (document.body.classList.contains("is-dash")) return;
  if (!window.gsap) { khSetup(true); prSetup(true); return; }
  gsap.registerPlugin(ScrollTrigger);
  gsap.fromTo("#prog", { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: .3 } });
  if (reduce) { $$("[data-words]").forEach(splitWords); khSetup(true); prSetup(true); return; }
  document.documentElement.classList.add("bl");

  /* ---- hero entrance: the photo opens up, the text follows. Wrappers only, so CSS transitions on the panes stay intact ---- */
  if ($(".kh")) {
    const tl = gsap.timeline({ defaults: { ease: "power4.out" } });
    tl.fromTo(".kh-frame", { clipPath: "inset(5% 5% 5% 5% round 32px)" }, { clipPath: "inset(0% 0% 0% 0% round 0px)", duration: 1.6, ease: "expo.out", clearProps: "clipPath" }, 0)
      .fromTo(".kh-slides", { scale: 1.05 }, { scale: 1, duration: 1.8, ease: "expo.out", clearProps: "transform" }, 0)
      .from(".kh-head", { opacity: 0, y: -14, duration: .9, clearProps: "opacity,transform" }, .45)
      .from(".kh-panes", { opacity: 0, y: 30, duration: 1.1, clearProps: "opacity,transform" }, .5)
      .from(".kh-go", { opacity: 0, y: 18, duration: 1, clearProps: "opacity,transform" }, .7);
  }

  /* ---- headings: words go from blur to sharp while scrolling ---- */
  $$("[data-split]").forEach(el => {
    const ws = blurWords(el);
    gsap.fromTo(ws, { opacity: .08, filter: "blur(14px)", yPercent: 18 }, { opacity: 1, filter: "blur(0px)", yPercent: 0, ease: "none", stagger: .22, scrollTrigger: { trigger: el, start: "top 92%", end: "top 52%", scrub: .6 } });
  });
  $$("[data-blur]").forEach(el => {
    const ws = blurText(el);
    gsap.fromTo(ws, { opacity: .1, filter: "blur(10px)", y: 8 }, { opacity: 1, filter: "blur(0px)", y: 0, ease: "none", stagger: .06, scrollTrigger: { trigger: el, start: "top 94%", end: "top 58%", scrub: .6 } });
  });
  $$("[data-words]").forEach(el => {
    const ws = splitWords(el);
    gsap.fromTo(ws, { color: "#CFC6BC" }, { color: "#0E0B09", stagger: .08, ease: "none", scrollTrigger: { trigger: el, start: "top 82%", end: "bottom 48%", scrub: true } });
  });
  revealSetup();

  /* ---- 1. hero: the three nearest auctions change on scroll, then the statue lands in the newspaper ---- */
  khSetup(false);
  /* ---- 2. procedure: tabs per stage, steps on a timeline ---- */
  prSetup(false);

  /* ---- news: the cards come in from their side, blurred to sharp, following the scroll both ways ---- */
  const amp0 = innerWidth < 768 ? .55 : 1;
  $$("[data-b]").forEach((el, i) => {
    const d = el.dataset.b; const from = d === "left" ? { x: -90 * amp0 } : d === "right" ? { x: 90 * amp0 } : { y: 110 * amp0 };
    gsap.fromTo(el, { ...from, opacity: 0, filter: "blur(12px)", rotate: d === "right" ? 2 : d === "left" ? -2 : 0 }, { x: 0, y: 0, rotate: 0, opacity: 1, filter: "blur(0px)", ease: "none", scrollTrigger: { trigger: el, start: amp0 < 1 ? "top 100%" : `top ${100 - i * 3}%`, end: amp0 < 1 ? "top 82%" : "top 58%", scrub: .7 } });
  });
  if ($(".b-list")) gsap.fromTo(".b-list a", { x: 40, opacity: 0, filter: "blur(6px)" }, { x: 0, opacity: 1, filter: "blur(0px)", ease: "none", stagger: .15, scrollTrigger: { trigger: ".b-list", start: "top 92%", end: amp0 < 1 ? "top 72%" : "top 55%", scrub: .6 } });
  $$("#berita-home .nb-more").forEach(el => gsap.fromTo(el, { y: 30, opacity: 0 }, { y: 0, opacity: 1, ease: "none", scrollTrigger: { trigger: el, start: "top 100%", end: "top 85%", scrub: .4 } }));
  /* ---- contact: the text sharpens line by line, the form rises and straightens ---- */
  if ($("#kontak")) {
    gsap.fromTo("#kontak .ct-left > :not(h2):not(.label)", { y: 40, opacity: 0, filter: "blur(10px)" }, { y: 0, opacity: 1, filter: "blur(0px)", ease: "none", stagger: .2, scrollTrigger: { trigger: "#kontak", start: "top 85%", end: "top 8%", scrub: .5 } });
    gsap.fromTo("#kontak .ct-form", { y: 160 * amp0, rotate: 4 * amp0, scale: .92, opacity: .25 }, { y: 0, rotate: 0, scale: 1, opacity: 1, ease: "none", scrollTrigger: { trigger: "#kontak", start: "top 95%", end: "top 8%", scrub: .5 } });
    gsap.fromTo("#kontak .ct-form > *", { y: 24, opacity: 0 }, { y: 0, opacity: 1, ease: "none", stagger: .1, scrollTrigger: { trigger: "#kontak", start: "top 70%", end: "top 8%", scrub: .5 } });
  }
  $$("[data-count]").filter(el => !el.closest(".nm2, .ab")).forEach(el => {
    const o = { v: Number(el.dataset.from || 0) }, to = Number(el.dataset.count);
    gsap.to(o, { v: to, duration: 1.8, ease: "power2.out", onUpdate: () => el.textContent = Math.round(o.v), scrollTrigger: { trigger: el, start: "top 92%", once: true } });
  });
  if ($(".stats")) gsap.from(".stats>div", { y: 60, opacity: 0, rotate: -4, duration: 1, ease: "back.out(1.4)", stagger: .12, scrollTrigger: { trigger: ".stats", start: "top 90%", once: true } });
  if ($(".nm2")) {
    const n2 = $(".nm2");
    /* the dark section opens from a rounded card to the full width */
    gsap.fromTo(n2, { clipPath: "inset(0% 4% 0% 4% round 48px)" }, { clipPath: "inset(0% 0% 0% 0% round 0px)", ease: "none", scrollTrigger: { trigger: n2, start: "top bottom", end: "top 20%", scrub: true } });
    gsap.fromTo(".n2-copy .label, .n2-lic", { y: 30, opacity: 0 }, { y: 0, opacity: 1, ease: "none", stagger: .3, scrollTrigger: { trigger: ".n2-head", start: "top 90%", end: "top 50%", scrub: .4 } });
    /* the gavel is drawn while scrolling, then strikes the block */
    if ($(".n2-ill")) {
      const it = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: ".n2-ill", start: "top 92%", end: "bottom 70%", scrub: .5 } });
      it.fromTo(".n2-orb", { rotation: -90, svgOrigin: "200 176", opacity: 0 }, { rotation: 0, svgOrigin: "200 176", opacity: 1, duration: 1.4, stagger: .15 }, 0)
        .fromTo(".n2-dr", { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .7, stagger: .1 }, 0)
        .fromTo(".n2-head2", { opacity: 0, scale: .4, svgOrigin: "200 145" }, { opacity: 1, scale: 1, svgOrigin: "200 145", duration: .5, ease: "back.out(1.6)" }, .45)
        .fromTo(".n2-gav", { rotation: 26, svgOrigin: "352 215" }, { rotation: 26, svgOrigin: "352 215", duration: .9 }, 0)
        .to(".n2-gav", { rotation: -10, svgOrigin: "352 215", duration: .28, ease: "power3.in" }, 1)
        .fromTo(".n2-hit path", { strokeDasharray: 1, strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: 0, opacity: 1, duration: .2, stagger: .03 }, 1.26)
        .to(".n2-gav", { rotation: -6, svgOrigin: "352 215", duration: .2, ease: "power2.out" }, 1.3)
        .fromTo(".n2-ill figcaption", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: .3 }, 1.3);
    }
    /* the numbers count up with the scroll and the columns rise one after another */
    /* every column is sharp and in line before the timeline below comes on screen */
    gsap.fromTo(".n2-grid li", { y: 70 * amp0, opacity: .15, filter: "blur(8px)" }, { y: 0, opacity: 1, filter: "blur(0px)", ease: "none", stagger: .12, scrollTrigger: { trigger: ".n2-grid", start: "top 96%", end: "top 62%", scrub: .4 } });
    $$(".nm2 [data-count]").forEach(el => {
      const o = { v: 0 }, to = Number(el.dataset.count);
      gsap.to(o, { v: to, ease: "none", onUpdate: () => el.textContent = Math.round(o.v), scrollTrigger: { trigger: ".n2-grid", start: "top 96%", end: "top 62%", scrub: .4 } });
    });
    gsap.fromTo(".n2-line em", { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: ".n2-time", start: "top 92%", end: "top 62%", scrub: .4 } });
    gsap.fromTo(".n2-tl li", { y: 30, opacity: 0, filter: "blur(6px)" }, { y: 0, opacity: 1, filter: "blur(0px)", ease: "none", stagger: .2, scrollTrigger: { trigger: ".n2-time", start: "top 92%", end: "top 62%", scrub: .4 } });
    /* on the way out: the section narrows back into a rounded card and its content steps back */
    gsap.fromTo(n2, { clipPath: "inset(0% 0% 0% 0% round 0px)" }, { clipPath: "inset(0% 4% 0% 4% round 48px)", ease: "none", immediateRender: false, scrollTrigger: { trigger: n2, start: "bottom 70%", end: "bottom 15%", scrub: .4 } });
    gsap.fromTo(".nm2>.wrap", { scale: 1, opacity: 1, filter: "blur(0px)" }, { scale: .94, opacity: .35, filter: "blur(4px)", ease: "none", immediateRender: false, scrollTrigger: { trigger: n2, start: "bottom 55%", end: "bottom 10%", scrub: .4 } });
    gsap.fromTo(".n2-acts", { y: 30, opacity: 0 }, { y: 0, opacity: 1, ease: "none", scrollTrigger: { trigger: ".n2-acts", start: "top 100%", end: "top 85%", scrub: .4 } });
  }

  /* ---- marquee reacts to scroll velocity ---- */
  const mt = $(".marq-t");
  if (mt) {
    mt.style.animation = "none";
    marqTl = gsap.to(mt, { xPercent: -50, ease: "none", duration: 32, repeat: -1 });
    const skew = gsap.quickTo(mt, "skewX", { duration: .4, ease: "power3" });
    ScrollTrigger.create({ start: 0, end: "max", onUpdate: self => {
      const v = self.getVelocity();
      gsap.to(marqTl, { timeScale: 1 + Math.min(Math.abs(v) / 260, 7), duration: .2, overwrite: true, onComplete: () => gsap.to(marqTl, { timeScale: 1, duration: 1.4, ease: "power2.out" }) });
      skew(gsap.utils.clamp(-10, 10, -v / 180)); clearTimeout(mt._t); mt._t = setTimeout(() => skew(0), 160);
    } });
  }

  /* ---- depth effects: all widths (lighter amplitude on small screens) ---- */
  const amp = innerWidth < 768 ? .55 : 1;
  const hs = $(".dhero, .phero");
  if (hs) {
    gsap.to(hs, { scale: 1 - .06 * amp, borderRadius: 40, ease: "none", transformOrigin: "50% 0%", scrollTrigger: { trigger: hs, start: "top top", end: "bottom top", scrub: true } });
    const hi = $("[data-hero-img]", hs); if (hi) gsap.to(hi, { yPercent: 16 * amp, ease: "none", scrollTrigger: { trigger: hs, start: "top top", end: "bottom top", scrub: true } });
  }
  if ($(".b-feat")) gsap.fromTo(".b-feat img", { scale: 1.18 }, { scale: 1, ease: "none", scrollTrigger: { trigger: ".b-feat", start: "top bottom", end: "bottom center", scrub: true } });
  $$(".cta, .inq").forEach(el => gsap.fromTo(el, { scale: .94, borderRadius: 48 }, { scale: 1, borderRadius: 28, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "top 40%", scrub: true } }));
  $$("[data-parallax]").forEach(img => gsap.fromTo(img, { yPercent: -9 * amp, scale: 1.12 }, { yPercent: 9 * amp, scale: 1.02, ease: "none", scrollTrigger: { trigger: img.parentElement, start: "top bottom", end: "bottom top", scrub: true } }));
  $$(".ncard.feat .ph img, .gal-main").forEach(el => gsap.fromTo(el, { scale: 1.12 }, { scale: 1, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "center center", scrub: true } }));
  if ($(".shead h2")) $$(".shead").forEach(sh => { const sd = $(".side", sh); sd && gsap.fromTo(sd, { y: 30 * amp }, { y: -16 * amp, ease: "none", scrollTrigger: { trigger: sh, start: "top bottom", end: "bottom top", scrub: true } }); });
  /* ---- profile: Tentang Kami → Legalitas use the same scroll language as the hero ---- */
  pfSetup();
  if ($(".ofl")) gsap.from(".ofl-row", { y: 40, opacity: 0, duration: .9, stagger: .08, ease: "power3.out", scrollTrigger: { trigger: ".ofl", start: "top 82%", once: true } });
  /* ---- footer: the card widens to full size, the big name spreads in, the columns rise; all on scroll ---- */
  if ($(".fcard")) {
    const fEnd = { trigger: "#footer", start: "top bottom", end: "bottom bottom", scrub: .7 };
    gsap.fromTo(".fcard", { clipPath: "inset(0% 5% 0% 5% round 56px)" }, { clipPath: "inset(0% 0% 0% 0% round 28px)", ease: "none", scrollTrigger: { trigger: "#footer", start: "top bottom", end: "top 35%", scrub: true } });
    gsap.fromTo(".f-ghost", { opacity: 0, letterSpacing: ".18em", filter: "blur(10px)" }, { opacity: 1, letterSpacing: "-.05em", filter: "blur(0px)", ease: "none", scrollTrigger: fEnd });
    gsap.fromTo(".f-note, .f-mid > *", { y: 50, opacity: 0, filter: "blur(10px)" }, { y: 0, opacity: 1, filter: "blur(0px)", ease: "none", stagger: .12, scrollTrigger: { trigger: ".f-hero", start: "top 95%", end: "top 35%", scrub: .7 } });
    gsap.fromTo(".f-rule", { scaleX: 0 }, { scaleX: 1, ease: "none", stagger: .2, scrollTrigger: { trigger: ".f-cols", start: "top 100%", end: "top 60%", scrub: .6 } });
    gsap.fromTo(".f-cols > *", { y: 50, opacity: 0 }, { y: 0, opacity: 1, ease: "none", stagger: .12, scrollTrigger: { trigger: ".f-cols", start: "top 100%", end: "bottom bottom", scrub: .6 } });
    gsap.fromTo(".f-bar2", { opacity: 0, y: 20 }, { opacity: 1, y: 0, ease: "none", scrollTrigger: { trigger: ".f-bar2", start: "top 100%", end: "bottom bottom", scrub: .5 } });
  }
}

/* profile page: blur → sharp words, a sticky Visi & Misi stage that changes on scroll like the hero, rails that fill */
function pfSetup() {
  if (!$(".ab, .vx, .sx, .lgx")) return;
  const amp = innerWidth < 768 ? .55 : 1, sharp = { opacity: 1, filter: "blur(0px)", y: 0, ease: "none" };
  /* Tentang Kami: the photo opens up, the statement sharpens word by word, the numbers count with the scroll */
  if ($(".ab")) {
    gsap.fromTo(".ab-ph", { clipPath: "inset(12% 10% 12% 10% round 28px)" }, { clipPath: "inset(0% 0% 0% 0% round 28px)", ease: "none", scrollTrigger: { trigger: ".ab-ph", start: "top 95%", end: "center 55%", scrub: .5 } });
    gsap.fromTo("[data-ab-img]", { scale: 1.22, yPercent: -5 }, { scale: 1.04, yPercent: 5, ease: "none", scrollTrigger: { trigger: ".ab-ph", start: "top bottom", end: "bottom top", scrub: true } });
    const st = $(".ab-state");
    if (st) gsap.fromTo(blurText(st), { opacity: .12, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", ease: "none", stagger: .1, scrollTrigger: { trigger: st, start: "top 85%", end: "bottom 50%", scrub: .5 } });
    const fT = { trigger: ".ab-facts", start: "top 98%", end: "top 60%", scrub: .5 };
    gsap.fromTo(".ab-facts li", { y: 60 * amp, opacity: .1, filter: "blur(8px)" }, { ...sharp, stagger: .15, scrollTrigger: fT });
    $$(".ab-facts [data-count]").forEach(el => { const o = { v: +el.dataset.from || 0 }; el.textContent = o.v; gsap.to(o, { v: +el.dataset.count, ease: "none", onUpdate: () => el.textContent = Math.round(o.v), scrollTrigger: fT }); });
  }
  /* Visi & Misi: the stage holds still while each mission takes its turn, the bar fills like the hero's */
  const vm = $(".vx");
  if (vm) {
    const its = $$(".vx-it", vm), segs = $$(".vx-seg em", vm), cnt = $(".vx-count b", vm), big = $(".vx-big", vm), N = its.length, tall = matchMedia("(min-height: 560px)");
    let cur = -1;
    const show = i => { if (i === cur) return; cur = i; its.forEach((el, k) => { el.classList.toggle("on", k === i); el.classList.toggle("was", k < i); }); if (cnt) cnt.textContent = pad(i + 1); if (big) big.textContent = pad(i + 1); };
    vm.classList.add("is-stage"); show(0);
    gsap.fromTo(vm, { clipPath: "inset(0% 3% 0% 3% round 48px)" }, { clipPath: "inset(0% 0% 0% 0% round 28px)", ease: "none", scrollTrigger: { trigger: vm, start: "top bottom", end: "top 30%", scrub: true } });
    gsap.fromTo(blurText($("[data-vq]", vm)), { opacity: .1, filter: "blur(12px)", yPercent: 14 }, { opacity: 1, filter: "blur(0px)", yPercent: 0, ease: "none", stagger: .12, scrollTrigger: { trigger: vm, start: "top 80%", end: "top 5%", scrub: .5 } });
    gsap.fromTo(".vx-sp, .vx-head", { y: 30 * amp, opacity: 0 }, { y: 0, opacity: 1, ease: "none", stagger: .15, scrollTrigger: { trigger: vm, start: "top 60%", end: "top 10%", scrub: .5 } });
    ScrollTrigger.create({ trigger: vm, start: "top top", end: "bottom bottom", onUpdate: self => {
      if (!tall.matches) return;
      const p = self.progress * N;
      segs.forEach((e, k) => gsap.set(e, { scaleX: Math.max(0, Math.min(1, p - k)) }));
      show(Math.min(N - 1, Math.floor(p))); vm.classList.toggle("is-end", self.progress > .97);
    } });
  }
  /* Layanan: a line draws across, then the row sharpens */
  $$(".sv-row").forEach(r => {
    const tl = gsap.timeline({ scrollTrigger: { trigger: r, start: "top 94%", end: "top 55%", scrub: .5 } });
    tl.fromTo($(".sv-ln", r), { scaleX: 0 }, { scaleX: 1, ease: "none" }, 0)
      .fromTo([...r.children].filter(c => !c.classList.contains("sv-ln")), { y: 40 * amp, opacity: .1, filter: "blur(10px)" }, { ...sharp, stagger: .12 }, 0);
  });
  /* Struktur Organisasi: the rail fills top to bottom, each level lights up and sharpens as it is reached */
  const sx = $(".sx-body");
  if (sx) {
    gsap.fromTo(".sx", { clipPath: "inset(0% 3% 0% 3% round 48px)" }, { clipPath: "inset(0% 0% 0% 0% round 28px)", ease: "none", scrollTrigger: { trigger: ".sx", start: "top bottom", end: "top 30%", scrub: true } });
    gsap.fromTo(".sx-rail em", { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { trigger: sx, start: "top 70%", end: "bottom 70%", scrub: .4 } });
    $$(".sx-lv", sx).forEach(lv => {
      ScrollTrigger.create({ trigger: lv, start: "top 70%", onEnter: () => lv.classList.add("on"), onLeaveBack: () => lv.classList.remove("on") });
      gsap.fromTo([$(".sx-tag", lv), ...$$(".sx-row > *, .sx-divs > *", lv)], { y: 50 * amp, opacity: .1, filter: "blur(10px)" }, { ...sharp, stagger: .1, scrollTrigger: { trigger: lv, start: "top 92%", end: "top 58%", scrub: .5 } });
    });
  }
  /* Legalitas: the licence slides up and straightens, the stamp lands, the paper trail fills */
  if ($(".lgx")) {
    const cT = { trigger: ".lgx-cert", start: "top 100%", end: "top 45%", scrub: .5 };
    gsap.fromTo(".lgx-doc", { y: 120 * amp, rotate: -3 * amp, opacity: .2 }, { y: 0, rotate: 0, opacity: 1, ease: "none", scrollTrigger: cT });
    gsap.fromTo(".lgx-doc > *", { y: 20, opacity: 0, filter: "blur(8px)" }, { ...sharp, stagger: .15, scrollTrigger: cT });
    gsap.fromTo(".lgx-seal", { scale: 2.4, rotate: -40, opacity: 0 }, { scale: 1, rotate: -8, opacity: 1, ease: "power2.in", scrollTrigger: { trigger: ".lgx-cert", start: "top 60%", end: "top 32%", scrub: .4 } });
    const tT = { trigger: ".lgx-time", start: "top 90%", end: "top 50%", scrub: .5 };
    gsap.fromTo(".lgx-line em", { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: tT });
    gsap.fromTo(".lgx-time li", { y: 50 * amp, opacity: .1, filter: "blur(10px)" }, { ...sharp, stagger: .2, scrollTrigger: tT });
    $$(".lgx-time li").forEach((li, i) => ScrollTrigger.create({ trigger: li, start: `top ${innerWidth >= 1024 ? 86 - i * 9 : 80}%`, onEnter: () => li.classList.add("on"), onLeaveBack: () => li.classList.remove("on") }));
  }
}

/* hero stage: the photo changes on scroll, then the statue flies into the newspaper */
function khSetup(staticMode) {
  const hs = $(".hs"), kh = $(".kh", hs || document); if (!hs || !kh) return;
  const slides = $$(".ks", kh), panes = $$(".kp", kh), segs = $$("[data-kgo]", kh), S = slides.length;
  const go = $(".kh-go", kh), goT = $("span", go), cnt = $(".kh-count b", kh), live = $(".kh-live", kh), anchor = $(".hs-anchor", hs);
  const clamp = (a, b, v) => Math.min(b, Math.max(a, v));

  /* live countdown for every schedule */
  const cds = $$(".kp-cd[data-cd]", kh).map(el => ({ a: findAsset(el.dataset.cd), t: $(".kp-time", el), lab: $("dt", el) }));
  const tick = () => cds.forEach(({ a, t: el, lab }) => {
    if (!a || !el) return;
    const t = times(a); if (!t) { el.innerHTML = "<em>Jadwal menyusul</em>"; return; }
    const now = Date.now();
    if (now >= t.start) { lab.textContent = "Status lelang"; el.innerHTML = `<em>${now < t.end ? "Sedang berlangsung" : "Telah berakhir"}</em>`; return; }
    let ms = t.start - now; const d = Math.floor(ms / 864e5); ms -= d * 864e5; const h = Math.floor(ms / 36e5); ms -= h * 36e5; const m = Math.floor(ms / 6e4); const s = Math.floor((ms - m * 6e4) / 1e3);
    el.innerHTML = [[d, "hari"], [h, "jam"], [m, "mnt"], [s, "dtk"]].map(([v, l]) => `<span><b>${pad(v)}</b><small>${l}</small></span>`).join("");
  });
  tick();
  clearInterval(riTimer); riTimer = setInterval(() => { if (!document.body.contains(kh)) { clearInterval(riTimer); return; } tick(); }, 1000);

  let cur = -1;
  const setActive = i => {
    if (i === cur) return; const announce = cur !== -1; cur = i;
    slides.forEach((s, k) => s.classList.toggle("on", k === i));
    panes.forEach((p, k) => { p.classList.toggle("on", k === i); k === i ? p.removeAttribute("aria-hidden") : p.setAttribute("aria-hidden", "true"); });
    segs.forEach((b, k) => { k === i ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); b.classList.toggle("done", k < i); });
    const s = slides[i], end = s.classList.contains("ks-end");
    go.href = s.dataset.href; goT.textContent = s.dataset.label; go.setAttribute("aria-label", `${s.dataset.label}: ${s.dataset.name}`); go.classList.toggle("is-end", end);
    if (cnt) cnt.textContent = pad(i + 1);
    kh.classList.toggle("at-end", end);
    const h = $(".kp-h", panes[i]);
    if (live && announce && h) live.textContent = `${i + 1} dari ${S}: ${h.textContent}`;
  };
  setActive(0);
  /* the asset name stays on at most two lines: a long name gets a smaller size instead of a third line */
  const fitNames = () => $$(".kp-h", kh).forEach(h => {
    const sp = $(".kp-hm>span", h); if (!sp) return;
    let k = 1; h.style.removeProperty("--kf");
    const lines = () => { const lh = parseFloat(getComputedStyle(h).lineHeight) || 1; return Math.round(sp.offsetHeight / lh); };
    for (let i = 0; i < 12 && lines() > 2 && k > .52; i++) { k -= .06; h.style.setProperty("--kf", k.toFixed(2)); }
  });
  fitNames();
  document.fonts && document.fonts.ready.then(() => document.body.contains(kh) && fitNames());
  if (khSetup._fit) removeEventListener("resize", khSetup._fit);
  khSetup._fit = () => { clearTimeout(khSetup._ft); khSetup._ft = setTimeout(() => document.body.contains(kh) && fitNames(), 120); };
  addEventListener("resize", khSetup._fit);
  /* on the last photo the button leads down to the profile instead of reloading the page */
  go.addEventListener("click", e => {
    if (go.getAttribute("href") !== "#profil") return;
    e.preventDefault();
    const t = anchor && anchor.offsetParent ? anchor : $("#profil");
    t && t.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  });

  /* reduced motion or no GSAP: nothing pinned, the bars switch the photo */
  if (staticMode) {
    hs.classList.add("static");
    segs.forEach(b => b.onclick = () => setActive(+b.dataset.kgo));
    return;
  }

  const pin = $(".hs-pin", hs), frame = $(".kh-frame", kh), paperW = $(".hs-paper", hs), slot = $("[data-slot]", hs), tr = $(".trav", hs), trImg = $("img", tr), ui = $(".kh-ui", kh), shade = $(".kh-shade", kh);
  const O = .25, T0 = S - 1 + O - .1, TT = T0 + .45; /* T0: statue fully shown, TT: the photo starts to fly */
  const R = {};
  const measure = () => { fitPaper(); R.f = relRect(frame, pin); R.s = relRect(slot, pin); };
  measure();
  ScrollTrigger.addEventListener("refreshInit", measure); flyMeasure = measure;
  gsap.set(tr, { autoAlpha: 0 });
  gsap.set($("img", slot), { opacity: 0 });
  hs.classList.add("go");

  const tl = gsap.timeline({ defaults: { ease: "none" },
    scrollTrigger: { id: "kh", trigger: hs, start: "top top", end: "bottom bottom", scrub: .7, invalidateOnRefresh: true, onUpdate: st => kh.classList.toggle("moved", st.progress > .006),
      snap: { snapTo: v => {
        const D = tl.duration(), t = v * D, rests = slides.map((_, k) => k ? k + O - .05 : 0), last = rests[S - 1];
        if (t > last + .02) return v;
        return rests.reduce((b, r) => Math.abs(r - t) < Math.abs(b - t) ? r : b, 0) / D;
      }, duration: { min: .25, max: .7 }, delay: .1, ease: "power2.inOut" } },
    onUpdate: () => {
      const t = tl.time();
      setActive(clamp(0, S - 1, Math.floor(t + .58 - O)));
      segs.forEach((b, k) => gsap.set($("em", b), { scaleX: clamp(0, 1, t + .45 - O - k) }));
    } });

  /* 1. parallax slide: the next photo slides in from the right edge while its picture drifts the other way;
     the current photo pulls left and dims. Only translations, never scaling, so the photos stay sharp */
  for (let i = 1; i < S; i++) {
    const at = i - .75 + O, d = .65, ease = "power3.inOut";
    tl.fromTo(slides[i], { clipPath: "inset(0% 0% 0% 100%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: d, ease }, at)
      .fromTo($("img", slides[i]), { xPercent: 28 }, { xPercent: 0, duration: d, ease }, at)
      .fromTo($("img", slides[i - 1]), { xPercent: 0 }, { xPercent: -18, duration: d, ease, immediateRender: false }, at)
      .fromTo($(".ks-dim", slides[i - 1]), { opacity: 0 }, { opacity: .65, duration: d, ease: "power1.in", immediateRender: false }, at);
  }
  /* 2. the text steps aside, the photo leaves the frame and lands in the newspaper as newsprint */
  tl.to([ui, shade], { autoAlpha: 0, duration: .3 }, TT - .3)
    .set(tr, { autoAlpha: 1 }, TT).set(frame, { autoAlpha: 0 }, TT)
    .set(kh, { autoAlpha: 0 }, TT + .45)
    .fromTo(tr, { left: () => R.f.x, top: () => R.f.y, width: () => R.f.w, height: () => R.f.h, borderRadius: 0 },
      { left: () => R.s.x, top: () => R.s.y, width: () => R.s.w, height: () => R.s.h, borderRadius: 2, duration: 1.1, ease: "power2.inOut" }, TT)
    .fromTo(trImg, { filter: "grayscale(0) contrast(1) sepia(0)" }, { filter: "grayscale(1) contrast(1.15) sepia(.1)", duration: .9 }, TT + .1)
    .fromTo(paperW, { yPercent: 108, rotate: 2.5 }, { yPercent: 0, rotate: 0, duration: 1, ease: "power2.out" }, TT + .1)
    .fromTo(".paper .mast-top span, .paper .mast-bot span", { y: 10, opacity: 0 }, { y: 0, opacity: 1, stagger: .02, duration: .15 }, TT + .9)
    .fromTo(".paper .np-lead > *, .paper .np-svc li", { y: 24, opacity: 0, filter: "blur(6px)" }, { y: 0, opacity: 1, filter: "blur(0px)", stagger: .03, duration: .16 }, TT + 1)
    .fromTo(".paper .np-box, .paper figcaption, .paper .np-foot", { y: 18, opacity: 0 }, { y: 0, opacity: 1, stagger: .04, duration: .16 }, TT + 1.1)
    .fromTo(".paper .np-stamp", { scale: 2.2, rotate: -26, opacity: 0 }, { scale: 1, rotate: -6, opacity: 1, duration: .12, ease: "back.out(2)" }, TT + 1.4)
    .to({}, { duration: .01 }, TT + 1.64);

  /* the navbar stays open until the photo leaves the hero */
  heroEnd = () => { const st = tl.scrollTrigger; return st.start + (st.end - st.start) * TT / tl.duration(); };
  const goTo = i => { const st = tl.scrollTrigger, t = i ? i + O : 0; window.scrollTo({ top: Math.ceil(st.start + (st.end - st.start) * t / tl.duration()) + 2, behavior: "smooth" }); };
  segs.forEach(b => b.onclick = () => goTo(+b.dataset.kgo));
  frame.tabIndex = -1;
  frame.addEventListener("keydown", e => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); goTo(clamp(0, S - 1, cur + (e.key === "ArrowRight" ? 1 : -1))); } });
}

/* procedure: one screen with the three stages. While the screen is pinned, each scroll brings one step
   from blurred to sharp, then the next stage comes in. Fonts shrink (--prk) until the screen fits;
   on screens too short for that, the stages follow each other and every step still sharpens on scroll. */
function prSetup(staticMode) {
  const pr = $(".pr"); if (!pr) return;
  const proc = KJ.procedure, N = proc.reduce((t, s) => t + s.items.length, 0);
  const starts = proc.reduce((a, s, i) => (a.push(i ? a[i - 1] + proc[i - 1].items.length : 0), a), []);
  const stageOf = k => starts.reduce((r, st, i) => k >= st ? i : r, 0);
  const pin = $(".pr-pin", pr), stage = $(".pr-stage", pr), chips = $$("[data-stage]", pr), panes = $$(".pp", pr), steps = $$(".ps", pr);
  const pics = $$(".pr-ph img", pr), phn = $$(".pr-phn em", pr), bars = $$(".pc-bar em", pr);
  const nowB = $(".pf-now b", pr), nowS = $(".pf-now span", pr);
  let cur = -1;
  /* k: the step being read; p: how far along (0 to N) for the bars */
  const show = (k, p = k + 1) => {
    const s = stageOf(k);
    bars.forEach((e, i) => e.style.transform = `scaleX(${Math.max(0, Math.min(1, (p - starts[i]) / proc[i].items.length))})`);
    if (k === cur) return; cur = k;
    steps.forEach((e, i) => { e.classList.toggle("on", i === k); e.classList.toggle("past", i < k); });
    chips.forEach((c, i) => { c.classList.toggle("on", i === s); c.classList.toggle("done", i < s); i === s ? c.setAttribute("aria-current", "step") : c.removeAttribute("aria-current"); });
    panes.forEach((e, i) => e.classList.toggle("on", i === s));
    pics.forEach((e, i) => e.classList.toggle("on", i === s));
    phn.forEach((e, i) => e.classList.toggle("on", i === s));
    const it = proc[s].items[k - starts[s]];
    if (nowB) { nowB.textContent = it[0]; nowS.textContent = it[1]; }
  };
  const fit = () => {
    let k = 1; pr.style.setProperty("--prk", 1);
    for (let i = 0; i < 8 && stage.scrollHeight > stage.clientHeight + 1 && k > .68; i++) { k -= .045; pr.style.setProperty("--prk", k.toFixed(3)); }
    return stage.scrollHeight <= stage.clientHeight + 1;
  };
  const toPane = i => panes[i].scrollIntoView && panes[i].scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  const blurIn = { opacity: 1, filter: "blur(0px)", y: 0 };
  const blurOut = { opacity: .14, filter: "blur(8px)", y: 14 };

  /* reduced motion or no GSAP: everything visible, the chips jump to a stage */
  if (staticMode || !window.gsap || reduce) {
    pr.classList.add("static");
    show(0);
    chips.forEach(c => c.onclick = () => toPane(+c.dataset.stage));
    return;
  }

  /* screens too short to pin: stages one under another, each step sharpens as it scrolls in */
  const flow = () => {
    pr.classList.remove("is-pin"); pr.classList.add("flow"); pr.style.setProperty("--prk", 1);
    show(0);
    chips.forEach(c => c.onclick = () => toPane(+c.dataset.stage));
    panes.forEach(pp => gsap.fromTo($$(".pp-k, .pp-h, .pp-d", pp), { opacity: .1, filter: "blur(12px)", y: 18 }, { ...blurIn, ease: "none", stagger: .2, scrollTrigger: { trigger: pp, start: "top 90%", end: "top 55%", scrub: .5 } }));
    steps.forEach(e => gsap.fromTo(e, blurOut, { ...blurIn, ease: "none", scrollTrigger: { trigger: e, start: "top 94%", end: "top 70%", scrub: .5, onEnter: () => show(+e.dataset.step) } }));
    return () => pr.classList.remove("flow");
  };

  mm = mm || gsap.matchMedia();
  mm.add({ tall: "(min-height:560px)", short: "(max-height:559px)" }, ctx => {
    if (ctx.conditions.short) return flow();
    pr.classList.remove("flow"); pr.classList.add("is-pin");
    if (!fit()) { pr.classList.remove("is-pin"); return flow(); }

    /* timeline in "step" units: a short lead, then one unit per step, a pause between stages */
    const LEAD = .5, GAP = 1.2, T = [];
    let t = LEAD; proc.forEach((s, i) => { if (i) t += GAP; T.push(t); t += s.items.length; });
    const END = t + .5, at = g => T[stageOf(g)] + g - starts[stageOf(g)];
    const unit = () => Math.round(Math.max(110, Math.min(180, innerHeight * .2)));

    gsap.set(steps, blurOut);
    gsap.set(panes.slice(1), { opacity: 0, y: 40, filter: "blur(10px)" });
    gsap.set(pics.slice(1), { clipPath: "inset(100% 0% 0% 0%)" });
    show(0, 0);

    const tl = gsap.timeline({ defaults: { ease: "none" },
      scrollTrigger: { trigger: pin, start: "top top", end: () => "+=" + Math.round(END * unit()), pin: true, refreshPriority: 1, scrub: .6, anticipatePin: 1, invalidateOnRefresh: true,
        onRefreshInit: fit },
      onUpdate: () => {
        const tt = tl.time(); let k = 0;
        for (let g = 0; g < N; g++) if (at(g) <= tt + .35) k = g;
        show(k, Math.max(0, Math.min(N, k + Math.min(1, tt + .35 - at(k)))));
      } });
    /* each step goes from blurred to sharp just before it becomes the one being read */
    steps.forEach((e, g) => tl.to(e, { ...blurIn, duration: .7, ease: "power2.out" }, Math.max(0, at(g) - .6)));
    /* between stages: the old stage blurs out upward, the new one comes in sharp, the photo wipes up */
    for (let i = 1; i < proc.length; i++) {
      const o = T[i] - GAP + .1;
      tl.to(panes[i - 1], { opacity: 0, y: -40, filter: "blur(10px)", duration: .55, ease: "power2.in" }, o)
        .to(panes[i], { opacity: 1, y: 0, filter: "blur(0px)", duration: .6, ease: "power2.out" }, o + .5)
        .fromTo($$(".pp-k, .pp-h, .pp-d", panes[i]), { opacity: .1, filter: "blur(12px)" }, { opacity: 1, filter: "blur(0px)", stagger: .1, duration: .5 }, o + .55)
        .fromTo(pics[i], { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: .9, ease: "power2.inOut" }, o + .2);
    }
    tl.to({}, { duration: .01 }, END);

    /* the first stage's heading sharpens while the screen scrolls into place */
    gsap.fromTo($$(".pp-k, .pp-h, .pp-d", panes[0]).concat(chips), { opacity: .1, filter: "blur(12px)", y: 20 }, { ...blurIn, ease: "none", stagger: .12, scrollTrigger: { trigger: pin, start: "top 85%", end: "top 15%", scrub: .5 } });

    chips.forEach(c => c.onclick = () => {
      const i = +c.dataset.stage, st = tl.scrollTrigger; window.scrollTo({ top: Math.ceil(st.start + (st.end - st.start) * (T[i] + .1) / tl.duration()) + 2, behavior: "smooth" });
    });
    return () => { pr.classList.remove("is-pin"); pr.style.setProperty("--prk", 1); };
  });
}
function killAnim() {
  if (!window.gsap) return;
  if (window.ScrollTrigger) ScrollTrigger.getAll().forEach(t => t.kill());
  if (mm) { mm.revert(); mm = null; }
  if (marqTl) { marqTl.kill(); marqTl = null; }
  RV = []; clearInterval(riTimer); heroEnd = null;
  if (jhResize) { removeEventListener("resize", jhResize); jhResize = null; }
  document.body.classList.remove("flying");
  if (flyTick) { gsap.ticker.remove(flyTick); flyTick = null; }
  if (flyMeasure) { ScrollTrigger.removeEventListener("refreshInit", flyMeasure); flyMeasure = null; }
}
function bindCommon() {
  $$("[data-scroll]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); const t = $("#" + a.dataset.scroll); t && t.scrollIntoView({ behavior: reduce ? "auto" : "smooth" }); }));
  $$("[data-demo-on]").forEach(b => b.onclick = () => setDemo(true));
  $$(".step-btn").forEach(b => b.onclick = () => {
    const st = b.closest(".step"); const open = !st.classList.contains("open");
    $$(".step").forEach(s => { s.classList.remove("open"); $(".step-btn", s).setAttribute("aria-expanded", "false"); });
    if (open) { st.classList.add("open"); b.setAttribute("aria-expanded", "true"); }
    setTimeout(() => window.ScrollTrigger && ScrollTrigger.refresh(), 650);
  });
}
const TITLE = "Kompas Jaya Properti";
let first = true, booting = true;
const ALIAS = { "list-asset": "aset", "struktur-organisasi": "profile", "admin": "internal", "profil-perusahaan": "profile" };
function route() {
  let h = decodeURIComponent(location.hash.slice(1)) || "home";
  fpClose(true);
  if (ALIAS[h]) { history.replaceState(null, "", "#" + ALIAS[h]); h = ALIAS[h]; }
  if (h === "internal" || h.startsWith("internal/")) { if (DT.dirty && document.body.classList.contains("is-dash")) { const want = "#" + h; history.replaceState(null, "", route._last || "#internal"); confirmBox("Buang perubahan?", "Perubahan yang belum disimpan akan hilang.", "Buang", () => { DT.dirty = false; location.hash = want; }); return; } route._last = "#" + h; return auth.get() ? enterDash(h.slice(9)) : dashLogin(h.slice(9)); }
  route._last = "#" + h;
  leaveDash();
  let html, after, key = h, light = false, scrollTo = null, title = TITLE;
  if (["home", "kontak", "profil", "prosedur"].includes(h)) { html = pageHome(); key = h === "kontak" ? "kontak" : "home"; light = true; if (h !== "home") scrollTo = h; }
  else if (h === "profile") { html = pageProfile(); after = bindProfile; title = "Struktur Organisasi — " + TITLE; }
  else if (h === "aset") { html = pageList(); after = bindList; title = "Aset — " + TITLE; }
  else if (h.startsWith("asset-")) { const a = findAsset(h.slice(6)); key = "aset"; if (a) { html = pageAsset(a); after = () => bindAsset(a); title = a.title + " — " + TITLE; } else html = page404(); }
  else if (h === "berita") { html = pageNews(); title = "Berita — " + TITLE; }
  else if (h.startsWith("berita-")) { const n = news().find(x => x.id === h.slice(7)); key = "berita"; light = true; if (n) { html = pageArticle(n); title = n.title + " — " + TITLE; } else { html = page404(); light = false; } }
  else { html = page404(); key = ""; }
  const app = $("#app");
  const swap = () => {
    clearInterval(cdTimer); cdTimer = null; killAnim();
    app.innerHTML = html; document.title = title; app.dataset.page = key || "x";
    nav.classList.toggle("on-light", light);
    $$("[data-nav]").forEach(a => { const on = a.dataset.nav === key; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
    bindCommon(); bindContact(); bindHeroSearch(); after && after();
    if (!scrollTo && pendingScroll) { scrollTo = pendingScroll; pendingScroll = null; }
    if (scrollTo) { const an = $(".hs-anchor"), t = scrollTo === "profil" && an && an.offsetParent ? an : $("#" + scrollTo); requestAnimationFrame(() => t && t.scrollIntoView({ behavior: first || reduce ? "auto" : "smooth" })); }
    else window.scrollTo(0, 0);
    navCompact = null; onScroll(); if (!booting) animate(); app.classList.remove("out");
    if (!first) app.focus({ preventScroll: true });
    first = false;
  };
  if (first || reduce) swap(); else { app.classList.add("out"); setTimeout(swap, 260); }
}
addEventListener("hashchange", route);
addEventListener("load", () => window.ScrollTrigger && ScrollTrigger.refresh());
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => window.ScrollTrigger && ScrollTrigger.refresh());

/* =========================================================
   LOADER — waits for every image on the page + fonts, then reveals
   ========================================================= */
const preload = src => new Promise(res => {
  if (!src) return res();
  const im = new Image(); let done = false;
  const fin = () => { if (!done) { done = true; res(); } };
  im.onload = im.onerror = fin; im.decoding = "async"; im.src = src;
  if (im.complete) fin();
  setTimeout(fin, 15000);
});
const allSiteImages = () => {
  const set = new Set();
  $$("img").forEach(i => i.currentSrc ? set.add(i.currentSrc) : i.getAttribute("src") && set.add(i.src));
  ["assets/img/paper.jpg", "assets/img/step-1.jpg", "assets/img/step-2.jpg", "assets/img/step-3.jpg", "assets/img/process.jpg", "assets/img/cta.jpg", "assets/img/list-hero.jpg", "assets/img/news-hero.jpg", "assets/img/org-hero.jpg", "assets/img/papan.jpg"].forEach(x => set.add(new URL(x, location.href).href));
  DB.assets.concat(demoAssets()).forEach(a => (a.photos || []).forEach(p => set.add(new URL(IMG(p, 1280), location.href).href)));
  DB.news.forEach(n => n.thumb && set.add(new URL(n.thumb, location.href).href));
  C.offices.forEach(o => o.photo && set.add(new URL(o.photo, location.href).href));
  Object.values(KJ.org).flat().forEach(o => o && o.photo && set.add(new URL(o.photo, location.href).href));
  KJ.org.divisions.forEach(d => [d, ...d.subs].forEach(o => o.photo && set.add(new URL(o.photo, location.href).href)));
  return [...set];
};
async function boot() {
  const ld = $("#loader"), pctEl = $("#ldPct"), bar = $("#ldBar");
  const pageImgs = [...new Set($$("#app img, #footer img, #nav img").map(i => i.currentSrc || i.src).filter(Boolean))];
  const rest = allSiteImages().filter(u => !pageImgs.includes(u));
  const total = pageImgs.length + 1; let n = 0;
  const shown = { v: 0 };
  const step = () => { n++; window.gsap ? gsap.to(shown, { v: n / total * 100, duration: .5, ease: "power2.out", overwrite: true, onUpdate: () => { pctEl.textContent = Math.round(shown.v); bar.style.transform = `scaleX(${shown.v / 100})`; } }) : (pctEl.textContent = Math.round(n / total * 100)); };
  const t0 = performance.now();
  await Promise.all([
    ...pageImgs.map(u => preload(u).then(step)),
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(step)
  ]);
  await Promise.all(pageImgs.map(u => { const im = new Image(); im.src = u; return im.decode ? im.decode().catch(() => {}) : null; }));
  const wait = Math.max(0, 1100 - (performance.now() - t0));
  await new Promise(r => setTimeout(r, wait));
  booting = false;
  const reveal = () => { ld.remove(); document.documentElement.classList.remove("is-loading"); };
  if (window.gsap && !reduce) {
    gsap.timeline({ onComplete: reveal })
      .to(shown, { v: 100, duration: .4, onUpdate: () => { pctEl.textContent = Math.round(shown.v); bar.style.transform = `scaleX(${shown.v / 100})`; } })
      .to(".ld-in", { y: -30, opacity: 0, duration: .5, ease: "power3.in" }, "+=.1")
      .to(ld, { clipPath: "inset(0 0 100% 0)", duration: 1, ease: "expo.inOut" }, "-=.15")
      .add(() => { animate(); ScrollTrigger.refresh(); }, "-=.75");
  } else { reveal(); animate(); }
  /* warm the cache with every other image of the site, so later pages scroll without jumps */
  (window.requestIdleCallback || (f => setTimeout(f, 300)))(() => rest.reduce((p, u) => p.then(() => preload(u)), Promise.resolve()));
}
/* any image that finishes loading later re-measures scroll animations */
let rT;
document.addEventListener("load", e => { if (e.target.tagName === "IMG" && window.ScrollTrigger && !booting) { clearTimeout(rT); rT = setTimeout(() => ScrollTrigger.refresh(), 200); } }, true);
renderFooter();
$(".lb-x").innerHTML = I("x"); $(".lb-nav.prev").innerHTML = I("caret-left"); $(".lb-nav.next").innerHTML = I("caret-right");
$$(".hd-ic").forEach(e => e.innerHTML = I("arrow-up-right-bold"));
$$("#mnav .mn-links a").forEach(a => a.insertAdjacentHTML("beforeend", `<i aria-hidden="true">${I("arrow-up-right-bold")}</i>`));
syncContact();
/* hover label that follows the (always visible) mouse pointer — desktop only */
if (matchMedia("(hover: hover) and (pointer: fine)").matches && window.gsap) {
  const cEl = document.createElement("div"); cEl.className = "cur"; cEl.setAttribute("aria-hidden", "true"); cEl.innerHTML = `<span></span>${I("arrow-up-right-bold")}`;
  document.body.appendChild(cEl);
  const qx = gsap.quickTo(cEl, "x", { duration: .35, ease: "power3" }), qy = gsap.quickTo(cEl, "y", { duration: .35, ease: "power3" });
  let px = -100, py = -100, cur = null;
  const update = () => {
    const el = document.elementFromPoint(px, py);
    const t = el && el.closest ? el.closest("[data-cursor]") : null;
    if (t !== cur) { cur = t; if (t) { $("span", cEl).textContent = t.dataset.cursor; cEl.classList.add("on"); } else cEl.classList.remove("on"); }
  };
  addEventListener("pointermove", e => { px = e.clientX; py = e.clientY; qx(px); qy(py); update(); }, { passive: true });
  addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
  document.addEventListener("pointerleave", () => { cur = null; cEl.classList.remove("on"); });
  addEventListener("hashchange", () => { cur = null; cEl.classList.remove("on"); setTimeout(update, 400); });
}

loadStored().then(got => { if (got) { renderFooter(); syncContact(); } }).finally(() => { route(); boot(); });
}
