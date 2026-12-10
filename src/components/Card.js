import { esc, rp } from "../core/utils.js";

/**
 * Reusable Card Components (Asset Card, News Card, Ring Card)
 */
export function AssetCard(a, { statusFn, dateTagFn, I, attrs = "" }) {
  const st = statusFn(a);
  return `<article class="card" ${attrs} data-id="${esc(a.id)}">
    <a class="card-a" href="#aset/${esc(a.id)}">
      <div class="card-m">
        <img src="${esc(a.photos?.[0] || "")}" alt="${esc(a.title)}" loading="lazy">
        ${a.demo ? `<span class="badge demo">Contoh</span>` : `<span class="badge ${st.cls}">${esc(st.label)}</span>`}
      </div>
      <div class="card-b">
        <p class="loc">${I("map-pin")}<span>${esc(a.city || a.prov || "Indonesia")}</span></p>
        <h3>${esc(a.title)}</h3>
        <div class="card-foot">
          <div class="p"><small>Nilai limit</small><b>${rp(a.limit)}</b></div>
          <div class="t"><small>${dateTagFn(a)}</small><span class="go"><i>${I("arrow-up-right-bold")}</i></span></div>
        </div>
      </div>
    </a>
  </article>`;
}

export function NewsCard(n, { fmtDateFn, I, cls = "" }) {
  return `<article class="ncard ${cls}">
    <a href="#berita/${esc(n.id)}">
      <div class="ph"><img src="${esc(n.cover || "")}" alt="${esc(n.title)}" loading="lazy"></div>
      <div class="ncard-b">
        <p class="label">${esc(n.cat || "Berita")} · ${fmtDateFn(n.date)}</p>
        <h3>${esc(n.title)}</h3>
        <p>${esc(n.excerpt || "")}</p>
        <span class="more">Baca selengkapnya ${I("arrow-up-right-bold")}</span>
      </div>
    </a>
  </article>`;
}
