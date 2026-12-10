import { esc } from "../core/utils.js";
import { IMAGES } from "../data/images.data.js";

/**
 * Hero Section (with Search & Trust Proof)
 */
export function renderHeroSection({ company, I, L, AR }) {
  return `
  <section class="hero" aria-label="Beranda">
    <div class="hero-media">
      <img src="${IMAGES.hero.main}" alt="Kompas Jaya Properti">
    </div>
    <div class="hero-in hx">
      <div class="hx-top">
        <p class="label">${esc(company.tagline)}</p>
        <h1 data-split>${L(company.heroL1)}${L(company.heroL2, "mute")}</h1>
        <p class="hx-sub">${esc(company.heroSub)}</p>
        <div class="hx-acts">
          <a class="btn btn-light" href="#aset">Jelajahi Aset ${AR}</a>
          <a class="hx-cta" href="#kontak">${I("phone")} Konsultasi Lelang</a>
        </div>
      </div>
      <div class="hx-bot">
        <form class="hx-search" id="heroSearch" role="search">
          <div class="hx-input">
            ${I("magnifying-glass")}
            <input type="search" id="hq" placeholder="Cari lokasi, jenis properti, atau nama aset…" autocomplete="off">
            <button type="submit" aria-label="Cari">${I("arrow-up-right-bold")}</button>
          </div>
          <ul class="hx-list" id="hqList" hidden></ul>
        </form>
        <div class="hx-proof">
          <p>Dipercaya mitra perbankan &amp; korporasi<br><b>${I("seal-check")} Berizin ${esc(company.license)}</b></p>
        </div>
      </div>
    </div>
  </section>`;
}
