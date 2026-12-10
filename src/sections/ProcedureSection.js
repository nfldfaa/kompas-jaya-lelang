import { esc } from "../core/utils.js";
import { IMAGES } from "../data/images.data.js";

/**
 * 3-Step Procedure Pinned Scenes Section
 */
export function renderProcedureSection({ company, L }) {
  const imgs = [IMAGES.procedure.pra, IMAGES.procedure.pelaksanaan, IMAGES.procedure.pasca];
  const svcs = company.services || [];
  return `
  <section class="ps" id="prosedur" style="--n:${svcs.length}">
    <div class="ps-pin">
      <div class="ps-panel">
        <div class="ps-glow"></div>
        <div class="ps-left">
          <p class="label">Prosedur Lelang</p>
          <h2 class="ps-title">${L("Tiga tahap")}${L("layanan kami", "mute")}</h2>
          <p class="ps-lead">Dari penelitian dokumen hingga serah terima aset, setiap tahap dijalankan terstruktur dan transparan.</p>
          <ul class="ps-tabs" role="tablist">
            ${svcs.map((s, i) => `
              <li class="${i === 0 ? "on" : ""}" data-step="${i}">
                <button type="button" role="tab" aria-selected="${i === 0}">
                  <span class="pt-n">0${i + 1}</span>
                  <span class="pt-t"><b>${esc(s.t)}</b><small>${esc(s.d)}</small></span>
                </button>
                <i></i>
              </li>`).join("")}
          </ul>
        </div>
        <div class="ps-right">
          ${svcs.map((s, i) => `
            <article class="ps-card ${i === 0 ? "on" : ""}" data-step="${i}">
              <div class="psc-ph"><img src="${imgs[i] || imgs[0]}" alt="${esc(s.t)}" loading="lazy"></div>
              <div class="psc-b">
                <p class="label">Tahap 0${i + 1}</p>
                <h3>${esc(s.t)}</h3>
                <p class="psc-desc">${esc(s.d)}</p>
              </div>
            </article>`).join("")}
        </div>
      </div>
    </div>
  </section>`;
}
