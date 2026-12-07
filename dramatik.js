// Ana sayfa: dramatik kayan şerit ve canlı sayaç. Yalnızca herkese açık veriyi kullanır (fon listesi, duyurular, TÜFE);
// kullanıcıya ait hiçbir bilgi yoktur.
(function () {
  'use strict';
  // Sayfa İngilizceyse (<html lang="en">) yazılar ve sayı biçimi İngilizce.
  const EN = /^en/i.test(document.documentElement.lang);
  const T = (tr, en) => EN ? en : tr;
  const LOC = EN ? 'en-GB' : 'tr-TR';
  const KARAR = Date.parse('2026-09-17T00:00:00+03:00');
  const AYLAR = EN ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    : ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const yuzde = (r, d = 1) => {
    const n = new Intl.NumberFormat(LOC, { minimumFractionDigits: d, maximumFractionDigits: d }).format(r * 100);
    return EN ? n + '%' : '%' + n;
  };
  const iki = n => String(n).padStart(2, '0');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function gecen() {
    const s = Math.max(0, Math.floor((Date.now() - KARAR) / 1000));
    return { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
  }
  function saatleri() {
    const g = gecen();
    document.querySelectorAll('[data-saat]').forEach(el => {
      el.innerHTML = el.dataset.saat === 'kisa'
        ? `${g.d} ${T('gün', 'days')} ${iki(g.h)}:${iki(g.m)}:${iki(g.s)}`
        : EN ? `${g.d}<small>d</small>${iki(g.h)}<small>h</small>${iki(g.m)}<small>m</small>${iki(g.s)}<small>s</small>`
          : `${g.d}<small>gün</small>${iki(g.h)}<small>sa</small>${iki(g.m)}<small>dk</small>${iki(g.s)}<small>sn</small>`;
    });
  }

  // TÜFE: kararın verildiği 17 Eylül'den son açıklanan aya kadar birikimli artış; son 12 ayın yıllık artışı.
  function tufeHesap(t) {
    if (!t || !t.aylik) return null;
    const ay = Object.keys(t.aylik).sort();
    const son = ay[ay.length - 1];
    let karardan = 1;
    for (const k of ay) {
      if (k < '2026-09') continue;
      const r = t.aylik[k] / 100;
      karardan *= k === '2026-09' ? Math.pow(1 + r, 14 / 30) : 1 + r;   // Eylül'ün 17'sinden sonrası
    }
    const yillik = ay.slice(-12).reduce((x, k) => x * (1 + t.aylik[k] / 100), 1) - 1;
    const [y, m] = son.split('-').map(Number);
    return { karardan: karardan - 1, yillik, sonAy: `${AYLAR[m - 1]} ${y}`, sonAylik: t.aylik[son] / 100 };
  }

  function serit(d, tufe) {
    const el = document.getElementById('serit');
    if (!el) return;
    const fonSayisi = d && Array.isArray(d.funds) ? d.funds.length : null;
    const spk = d && Array.isArray(d.announcements)
      ? d.announcements.filter(a => a.source === 'spk' || a.source === 'ytm').sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] : null;
    const t = tufeHesap(tufe);
    const parcalar = [
      `<span class="s-hot">${T('Tasfiye kararından bu yana', 'Since the liquidation decision')} <b data-saat="kisa"></b></span>`,
      t ? `<span>${T('Anaparamız eriyor: karardan bu yana TÜFE', 'Our principal is eroding: CPI (TÜFE) since the decision')} <b class="s-ember">${yuzde(t.karardan)}</b></span>` : '',
      `<span class="s-slogan">${T('Bekledikçe paramız eriyor.', 'The longer we wait, the more our money erodes.')}</span>`,
      t ? `<span>${T('Yıllık enflasyon', 'Annual inflation')} <b>${yuzde(t.yillik, 1)}</b> · ${esc(t.sonAy)} ${T('aylık', 'monthly')} <b>${yuzde(t.sonAylik, 2)}</b></span>` : '',
      EN ? `<span><b>131</b> funds were put into liquidation on 17 September${fonSayisi ? ` · <b>${fonSayisi}</b> funds on our list` : ''}</span>`
        : `<span>17 Eylül'de <b>131</b> fon tasfiyeye alındı${fonSayisi ? ` · listemizde <b>${fonSayisi}</b> fon` : ''}</span>`,
      spk ? `<span>${T('Son resmî duyuru', 'Latest official announcement (in Turkish)')}: <b>${esc(spk.title)}</b></span>` : '',
      `<span class="s-slogan">${T('Hesabını sen tut. Rakamını bil.', 'Keep your own records. Know your numbers.')}</span>`,
    ].filter(Boolean);
    const tek = parcalar.join('<i aria-hidden="true">●</i>');
    // Kesintisiz kayma için içerik iki kez yazılır; ikincisi ekran okuyuculardan gizlenir.
    el.innerHTML = `<div class="serit-ic">${tek}<i aria-hidden="true">●</i></div><div class="serit-ic" aria-hidden="true">${tek}<i aria-hidden="true">●</i></div>`;
    saatleri();
    const alt = document.getElementById('dramaAlt');
    if (alt && t) {
      // Alım gücü kaybı (uygulamadaki gibi): aynı parayla bugün bu oranda daha az şey alınıyor.
      const kayip = 1 - 1 / (1 + t.karardan);
      const bin = Math.round(1e6 * kayip / 1000);
      alt.innerHTML = EN
        ? `In this time inflation has eroded every waiting lira by <b>${yuzde(kayip)}</b>: someone with 1 million liras waiting in liquidation has lost about <b>${new Intl.NumberFormat(LOC).format(bin)} thousand liras</b>. Keep your own records, know your numbers.`
        : `Bu sürede enflasyon bekleyen her lirayı <b>${yuzde(kayip)}</b> eritti: tasfiyede 1 milyon lirası bekleyenin yaklaşık <b>${new Intl.NumberFormat('tr-TR').format(bin)} bin lirası</b> eridi. Hesabını sen tut, rakamını bil.`;
    }
  }

  async function tufeYukle() {
    try {
      const r = await fetch('https://fondefterim.github.io/v1/tufe.json', { cache: 'no-cache' });
      const d = await r.json();
      if (d && d.format === 1 && d.aylik) return d;
    } catch (e) { /* internet yoksa sayfayla gelen liste */ }
    return window.FON_TUFE || null;
  }

  async function basla() {
    saatleri();
    setInterval(saatleri, 1000);
    let veri = null;
    try { veri = window.FonVeri ? await window.FonVeri.load() : null; } catch (e) { /* duyurular yüklenemedi */ }
    serit(veri, await tufeYukle());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', basla); else basla();
})();
