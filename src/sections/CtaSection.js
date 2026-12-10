import { esc } from "../core/utils.js";

/**
 * Contact / CTA Section
 */
export function renderCtaSection({ company, I, L, AR }) {
  return `
  <section class="sec cta-sec" id="kontak" aria-labelledby="cta-h">
    <div class="wrap cta-grid">
      <div class="cta-l">
        <p class="label br">Hubungi Kami</p>
        <h2 id="cta-h" data-split>${L("Siap berdiskusi")}${L("tentang lelang?", "mute")}</h2>
        <p class="cta-lead">Tim kami siap membantu konsultasi pra-lelang, informasi jadwal KPKNL, maupun pendaftaran peserta lelang.</p>
        <div class="cta-acts">
          <a class="btn btn-dark" href="https://wa.me/${esc(company.wa)}" target="_blank" rel="noopener">WhatsApp ${AR}</a>
          <a class="ct-mail" href="mailto:${esc(company.email)}"><span>${esc(company.email)}</span><i>${I("arrow-up-right-bold")}</i></a>
        </div>
      </div>
      <div class="cta-r">
        <div class="ct-mini">
          <div><p class="label">Telepon</p><a href="tel:${esc(company.phone)}">${esc(company.phone)}</a></div>
          <div><p class="label">Izin Resmi</p><span>${esc(company.license)}</span></div>
        </div>
      </div>
    </div>
  </section>`;
}
