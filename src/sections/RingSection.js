import { esc, rp } from "../core/utils.js";

/**
 * 3D Upcoming Assets Ring Section
 */
export function renderRingSection({ upcoming, I, L, AR }) {
  if (!upcoming.length) return "";
  const items = upcoming.slice(0, 6);
  return `
  <section class="rs" id="segera" aria-labelledby="ring-h" style="--m2:${items.length}">
    <div class="rs-head wrap">
      <div>
        <p class="label br">Segera Ditutup</p>
        <h2 id="ring-h" data-split>${L("Aset pilihan")}${L("dalam waktu dekat", "mute")}</h2>
      </div>
      <a class="btn btn-dark" href="#aset">Semua Aset ${AR}</a>
    </div>
    <div class="ring-scene" id="ringScene">
      <div class="ring" id="ring">
        ${items.map((a, i) => `
          <a class="rcard" href="#aset/${esc(a.id)}" style="--i:${i}">
            <img src="${esc(a.photos?.[0] || "")}" alt="${esc(a.title)}" loading="lazy">
            <div class="rc-cap">
              <small>${I("map-pin")} ${esc(a.city || a.prov || "Indonesia")}</small>
              <b>${esc(a.title)}</b>
              <span>${rp(a.limit)}</span>
            </div>
          </a>`).join("")}
      </div>
    </div>
  </section>`;
}
