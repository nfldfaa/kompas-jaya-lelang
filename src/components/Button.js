import { esc } from "../core/utils.js";

/**
 * Reusable Button & Link components
 */
export function Button({ href, label, variant = "dark", iconHtml = "", attrs = "" }) {
  const cls = `btn btn-${variant}`;
  if (href) {
    return `<a class="${cls}" href="${esc(href)}" ${attrs}>${label} ${iconHtml}</a>`;
  }
  return `<button class="${cls}" type="button" ${attrs}>${label} ${iconHtml}</button>`;
}
