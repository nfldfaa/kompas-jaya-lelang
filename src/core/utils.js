/**
 * Core DOM, formatting, and date utilities
 */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));
export const clone = o => JSON.parse(JSON.stringify(o));
export const pad = n => String(n).padStart(2, "0");
export const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : "";

export const MON = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
export const MONL = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
export const DAY = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export const parts = iso => {
  const [y, m, d] = String(iso).split("-").map(Number);
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
};

export const fmtDate = (iso, long = false) => {
  if (!iso) return "—";
  const p = parts(iso);
  return `${pad(p.d)} ${(long ? MONL : MON)[p.m - 1]} ${p.y}`;
};

export const dayName = iso => DAY[parts(iso).wd];

export const rp = n => {
  const v = Number(n);
  return Number.isFinite(v) ? "Rp " + v.toLocaleString("id-ID") : "—";
};
