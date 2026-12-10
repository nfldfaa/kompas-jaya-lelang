import { esc, fmtDate } from "../core/utils.js";
import { NewsCard } from "../components/Card.js";

/**
 * News List & Article Detail Page Module
 */
export function renderNewsList(newsList, { fmtDateFn, I, L }) {
  return `
  <section class="sec news-page">
    <div class="wrap">
      <div class="shead">
        <div><p class="label br">Kabar &amp; Artikel</p><h1>${L("Berita")}${L("Kompas Jaya", "mute")}</h1></div>
      </div>
      <div class="ngrid">
        ${newsList.map(n => NewsCard(n, { fmtDateFn, I })).join("")}
      </div>
    </div>
  </section>`;
}

export function renderArticleDetail(n, { I, AR }) {
  if (!n) return `<section class="phero"><div class="wrap"><h1>Berita tidak ditemukan</h1><a class="btn btn-light" href="#berita">Kembali ke Berita ${AR}</a></div></section>`;
  return `
  <article class="sec article-page">
    <div class="wrap prose">
      <a class="back" href="#berita">${I("arrow-left")} Semua berita</a>
      <p class="label br">${esc(n.cat || "Berita")} · ${fmtDate(n.date, true)}</p>
      <h1>${esc(n.title)}</h1>
      ${n.cover ? `<figure class="art-cover"><img src="${esc(n.cover)}" alt="${esc(n.title)}"></figure>` : ""}
      <div class="art-body">
        ${(n.body || [n.excerpt]).map(p => `<p>${esc(p)}</p>`).join("")}
      </div>
    </div>
  </article>`;
}
