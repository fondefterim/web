// Defterin dili: sayfadaki diğer dosyalardan önce çalışır ve <html lang>'ı ayarlar.
// Diğer dosyalar (hesaplayıcı, içe aktarma, PDF okuyucu, fon listesi) dili <html lang>'dan okur.
// Sıra: adresteki ?dil=en|tr (İngilizce sayfalardaki bağlantılar) → daha önce seçilen dil → telefonun dili.
// Seçim yalnızca bu tarayıcıda saklanır.
(function () {
  'use strict';
  const KEY = 'fd-dil';
  let dil = null;
  try {
    const q = new URLSearchParams(location.search).get('dil');
    if (q === 'en' || q === 'tr') {
      dil = q;
      localStorage.setItem(KEY, q);
      // Adres sade kalsın (ana ekrana eklenince de aynı adres açılsın).
      history.replaceState(null, '', location.pathname + location.hash);
    }
    if (!dil) { const s = localStorage.getItem(KEY); if (s === 'en' || s === 'tr') dil = s; }
  } catch (e) { /* özel pencere: saklanamaz, telefonun diline bakılır */ }
  if (!dil) {
    const langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'tr']);
    dil = /^tr/i.test(langs[0] || 'tr') ? 'tr' : (/^en/i.test(langs[0]) ? 'en' : 'tr');
  }
  document.documentElement.lang = dil;
  window.DEFTER_DIL = {
    dil,
    // Dil değişince sayfa yeniden açılır (bütün dosyalar yeni dille başlasın).
    set(d) { location.replace(location.pathname + '?dil=' + d + location.hash); },
  };
})();
