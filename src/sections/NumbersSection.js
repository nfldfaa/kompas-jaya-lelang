import { esc } from "../core/utils.js";

/**
 * Numbers & KMK License Section
 */
export function renderNumbersSection({ company, I, L, AR }) {
  return `
  <section class="sec nums" aria-labelledby="nums-h">
    <div class="wrap nm-grid">
      <div class="nm-l">
        <div>
          <p class="label br">Kompas Jaya dalam angka</p>
          <h2 id="nums-h" data-split>${L("Berpengalaman")}${L("sejak 1999", "mute")}</h2>
          <p class="nm-lead">Manajemen kami telah melayani bank, lembaga keuangan bukan bank, dan perorangan. Setiap aset diverifikasi, disurvei, dan dinilai sebelum diumumkan.</p>
        </div>
        <div class="nm-card">
          <span class="nm-seal">${I("seal-check-fill")}</span>
          <div><small>Izin operasional balai lelang</small><b>${esc(company.license)}</b><span>Kementerian Keuangan RI · ${esc(company.licenseDate)}</span></div>
        </div>
        <div class="nm-acts">
          <a class="btn btn-dark" href="#aset">Lihat Katalog Aset ${AR}</a>
          <a class="nm-link" href="#profile">Profil perusahaan ${I("arrow-up-right-bold")}</a>
        </div>
      </div>
      <ul class="nm-list">
        <li class="nm-hl"><small>01</small><b data-count="2019" data-from="2000">2019</b><span><strong>Tahun berdiri</strong>Berizin resmi ${esc(company.license)}</span></li>
        <li><small>02</small><b data-count="1999" data-from="1980">1999</b><span><strong>Pengalaman manajemen</strong>Lebih dari dua dekade di bidang lelang</span></li>
        <li><small>03</small><b data-count="${company.offices.length}" data-from="0">${company.offices.length}</b><span><strong>Kantor layanan</strong>Jakarta, Surabaya, Bandung, dan Semarang</span></li>
        <li><small>04</small><b data-count="3" data-from="0">3</b><span><strong>Tahap layanan</strong>Pra lelang, pelaksanaan, dan purna lelang</span></li>
      </ul>
    </div>
  </section>`;
}
