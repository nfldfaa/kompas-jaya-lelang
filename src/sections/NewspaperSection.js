import { esc } from "../core/utils.js";
import { IMAGES } from "../data/images.data.js";

/**
 * Editorial Newspaper Section (Kompas Jaya Editorial)
 */
export function renderNewspaperSection({ company, I }) {
  return `
  <div class="hs-paper">
    <article class="paper" aria-label="Profil Editorial Kompas Jaya">
      <header class="mast">
        <div class="mast-top">
          <span>Edisi Khusus</span>
          <span>${esc(company.license)}</span>
          <span>Seluruh Indonesia</span>
        </div>
        <h2 class="mast-title">KOMPAS JAYA</h2>
        <div class="mast-bot">
          <span>Sejak ${esc(company.founded)}</span>
          <span>${esc(company.motto)}</span>
          <span>${esc(company.spirit)}</span>
        </div>
      </header>
      <div class="np">
        <div class="np-lead">
          <p class="np-kicker">Balai Lelang Swasta</p>
          <h3 class="np-h">Transparansi dalam setiap penawaran.</h3>
          <p class="np-deck">${esc(company.about[0] || "")}</p>
          <div class="np-cols">
            ${company.about.slice(1).map(p => `<p>${esc(p)}</p>`).join("")}
          </div>
          <a class="np-more" href="#profile">Selengkapnya tentang kami ${I("arrow-up-right-bold")}</a>
        </div>
        <figure class="np-fig">
          <div class="np-ph"><img src="${IMAGES.newspaper.photo}" alt="Pelaksanaan Lelang"></div>
          <figcaption>${IMAGES.newspaper.caption}</figcaption>
        </figure>
        <aside class="np-side">
          <div class="np-box">
            <p class="np-q">“${esc(company.vision)}”</p>
          </div>
          <div class="np-box np-mis">
            <p class="np-kicker">Misi Utama</p>
            <ol>${company.mission.slice(0, 3).map(m => `<li>${esc(m)}</li>`).join("")}</ol>
          </div>
          <div class="np-stampw">
            <div class="np-stamp" aria-label="Izin resmi ${esc(company.license)}">
              <span>Izin Resmi</span>
              <b>${esc(company.license)}</b>
              <small>${esc(company.licenseDate)}</small>
            </div>
          </div>
        </aside>
      </div>
      <footer class="np-foot">
        <p class="np-kicker">Mitra &amp; Jejaring</p>
        <p class="np-partners">
          <span>KPKNL</span><span>Perbankan Nasional</span><span>Lembaga Pembiayaan</span><span>Korporasi &amp; Perorangan</span>
        </p>
      </footer>
    </article>
  </div>`;
}
