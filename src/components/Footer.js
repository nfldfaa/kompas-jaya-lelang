import { esc } from "../core/utils.js";
import { IMAGES } from "../data/images.data.js";

/**
 * Footer Component
 */
export function renderFooter({ company, I }) {
  const year = new Date().getFullYear();
  return `
  <div class="wrap">
    <div class="sf-top">
      <div class="sf-brand">
        <img src="${IMAGES.brand.logo}" alt="${IMAGES.brand.logoAlt}">
        <p>${esc(company.tagline)} — ${esc(company.license)}</p>
      </div>
      <div class="sf-cols">
        <div>
          <p class="label">Navigasi</p>
          <a href="#home">Beranda</a>
          <a href="#aset">Daftar Aset</a>
          <a href="#profile">Organisasi</a>
          <a href="#berita">Berita</a>
        </div>
        <div>
          <p class="label">Kontak</p>
          <a href="mailto:${esc(company.email)}">${esc(company.email)}</a>
          <a href="tel:${esc(company.phone)}">${esc(company.phone)}</a>
          <a href="#kontak">Kirim Pesan</a>
        </div>
      </div>
    </div>
    <div class="sf-bot">
      <small>© ${year} ${esc(company.name)}. Seluruh hak cipta dilindungi.</small>
      <button type="button" class="fb-top" onclick="window.scrollTo({top:0,behavior:'smooth'})">
        Ke atas <i>${I("arrow-up")}</i>
      </button>
    </div>
  </div>`;
}
