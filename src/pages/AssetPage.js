import { esc, rp, fmtDate } from "../core/utils.js";

/**
 * Asset Detail Page Module
 */
export function renderAssetDetail(a, { statusFn, company, I, AR }) {
  if (!a) return `<section class="phero"><div class="wrap"><h1>Aset tidak ditemukan</h1><a class="btn btn-light" href="#aset">Kembali ke Katalog ${AR}</a></div></section>`;
  const st = statusFn(a);
  const photos = a.photos?.length ? a.photos : [""];
  return `
  <section class="sec asset-detail">
    <div class="wrap">
      <div class="ad-top">
        <a class="back" href="#aset">${I("arrow-left")} Kembali ke daftar aset</a>
        <span class="badge ${st.cls}">${esc(st.label)}</span>
      </div>
      <div class="ad-grid">
        <div class="ad-gal">
          <div class="gal-main"><img src="${esc(photos[0])}" alt="${esc(a.title)}" id="galMain"></div>
          ${photos.length > 1 ? `<div class="gal-thumbs">${photos.map((p, i) => `<button type="button" class="${i === 0 ? "on" : ""}" data-src="${esc(p)}"><img src="${esc(p)}" alt=""></button>`).join("")}</div>` : ""}
        </div>
        <div class="ad-info">
          <p class="label br">${esc(a.cat || "Properti")}</p>
          <h1>${esc(a.title)}</h1>
          <p class="loc">${I("map-pin")} ${esc(a.address || a.city || a.prov || "Indonesia")}</p>
          <div class="ad-price">
            <small>Nilai Limit Lelang</small>
            <b>${rp(a.limit)}</b>
          </div>
          <dl class="specs">
            <div><dt>${I("calendar-blank")} Tanggal Lelang</dt><dd>${fmtDate(a.date, true)}</dd></div>
            <div><dt>${I("buildings")} Penyelenggara</dt><dd>${esc(a.kpknl || "KPKNL")}</dd></div>
            ${a.specs ? Object.entries(a.specs).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("") : ""}
          </dl>
          <div class="ad-acts">
            <a class="btn btn-dark" href="https://wa.me/${esc(company.wa)}?text=${encodeURIComponent(`Halo Kompas Jaya, saya tertarik dengan aset: ${a.title}`)}" target="_blank" rel="noopener">Tanya via WhatsApp ${AR}</a>
          </div>
        </div>
      </div>
    </div>
  </section>`;
}
