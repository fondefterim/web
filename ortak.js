// Sayfalarda ortak küçük yardımcılar. Hiçbir veri gönderilmez.
window.FonOrtak = {
  // Türkçe sayfada "1.234.567,89" ya da "1234567.89"; İngilizce sayfada (<html lang="en">) "1,234,567.89" biçimlerini
  // sayıya çevirir. İngilizce sayfada Türkçe yazılmış "1.234,56" ve "10,5" de doğru okunur.
  num(s) {
    s = String(s || '').replace(/\s|TL|₺/gi, '');
    if (!s) return 0;
    if (/^en/i.test(document.documentElement.lang)) {
      if (s.includes(',') && (s.lastIndexOf(',') > s.lastIndexOf('.') && s.includes('.') || /^-?\d+,\d{1,2}$/.test(s))) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
    const v = parseFloat(s);
    return isFinite(v) ? v : 0;
  }
};
