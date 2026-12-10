/**
 * Centralized Image & Media Manifest
 * Siap dimigrasi ke URL database / CDN tanpa mengubah komponen UI.
 */
export const IMAGES = {
  brand: {
    logo: "assets/img/logo.png",
    logoAlt: "Logo PT Kompas Jaya Properti",
  },
  hero: {
    main: "assets/img/hero/hero-main.jpg",
    fallback: "assets/img/hero/hero-main.jpg",
  },
  newspaper: {
    photo: "assets/img/hero/hero-main.jpg",
    caption: "Pelaksanaan lelang terbuka bersama KPKNL — transparan dan akuntabel.",
  },
  procedure: {
    pra: "assets/img/proc/pra-lelang.jpg",
    pelaksanaan: "assets/img/proc/pelaksanaan.jpg",
    pasca: "assets/img/proc/pasca-lelang.jpg",
  },
  partners: [
    { name: "KPKNL", src: "assets/img/partners/kpknl.png" },
    { name: "BRI", src: "assets/img/partners/bri.png" },
    { name: "Mandiri", src: "assets/img/partners/mandiri.png" },
    { name: "BCA", src: "assets/img/partners/bca.png" },
    { name: "BNI", src: "assets/img/partners/bni.png" },
    { name: "BTN", src: "assets/img/partners/btn.png" },
  ],
};
