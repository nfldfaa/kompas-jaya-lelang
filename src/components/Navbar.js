import { IMAGES } from "../data/images.data.js";

/**
 * Navbar Component (Desktop & Mobile)
 */
export function renderNavbar({ arrowIcon }) {
  return `
  <header class="hd">
    <a class="brand" href="#home" aria-label="Kompas Jaya Properti">
      <img src="${IMAGES.brand.logo}" alt="${IMAGES.brand.logoAlt}">
      <span><b>Kompas Jaya</b><small>Balai Lelang</small></span>
    </a>
    <nav class="nav" aria-label="Menu utama">
      <a href="#home" data-nav="home">Beranda</a>
      <a href="#aset" data-nav="aset">Daftar Aset</a>
      <a href="#profile" data-nav="profile">Organisasi</a>
      <a href="#berita" data-nav="berita">Berita</a>
      <a href="#kontak" data-nav="kontak">Kontak</a>
    </nav>
    <div class="hd-r">
      <a class="hd-cta" href="#aset"><span>Ikut Lelang</span><span class="hd-ic">${arrowIcon}</span></a>
      <button class="burger" id="burger" aria-label="Buka menu" aria-expanded="false"><span></span><span></span></button>
    </div>
  </header>

  <div class="mnav" id="mnav" hidden>
    <nav aria-label="Menu seluler">
      <a href="#home" data-nav="home"><small>00</small><span>Beranda</span></a>
      <a href="#aset" data-nav="aset"><small>01</small><span>Daftar Aset</span></a>
      <a href="#profile" data-nav="profile"><small>02</small><span>Organisasi</span></a>
      <a href="#berita" data-nav="berita"><small>03</small><span>Berita</span></a>
      <a href="#kontak" data-nav="kontak"><small>04</small><span>Kontak</span></a>
    </nav>
  </div>`;
}
