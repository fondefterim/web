// Fon Defterim'in herkese açık veri dosyasını okur (uygulamanın kullandığı dosyanın aynısı).
// Yalnızca indirme yapılır; ziyaretçiye ait hiçbir bilgi gönderilmez, çerez kullanılmaz.
window.FonVeri = (function () {
  const URL = 'https://fondefterim.github.io/v1/veri.json';
  const KEY = 'fondefterim-veri';
  let pending = null;

  function load() {
    if (pending) return pending;
    pending = (async () => {
      try {
        const cached = JSON.parse(sessionStorage.getItem(KEY) || 'null');
        if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.data;
      } catch (e) { /* önbellek yoksa ya da erişilemiyorsa indir */ }
      const res = await fetch(URL, { cache: 'no-cache', credentials: 'omit' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), data })); } catch (e) { }
      return data;
    })();
    return pending;
  }

  // Sayfa İngilizceyse (<html lang="en">) tarih "16 Sep 2026", sayılar en-GB; duyuruların kendisi Türkçe kalır.
  const EN = /^en/i.test(document.documentElement.lang);
  const AY_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const trDate = s => {
    if (!s) return '';
    const [y, m, d] = String(s).slice(0, 10).split('-');
    if (!(d && m && y)) return s;
    return EN ? `${Number(d)} ${AY_EN[Number(m) - 1] || m} ${y}` : `${d}.${m}.${y}`;
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeURL = u => /^https:\/\//i.test(u || '') ? u : null;
  const fmt = new Intl.NumberFormat(EN ? 'en-GB' : 'tr-TR', { maximumFractionDigits: 6 });
  const money = new Intl.NumberFormat(EN ? 'en-GB' : 'tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sourceName = { spk: 'SPK', kap: 'KAP', mkk: 'MKK', site: 'Fon Defterim' };

  function announcementHTML(a, opts = {}) {
    const url = safeURL(a.url);
    const src = sourceName[a.source] || (a.source ? String(a.source).toUpperCase() : '');
    const title = url ? `<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(a.title)}</a>` : esc(a.title);
    const codes = Array.isArray(a.funds) && a.funds.length ? `<span class="chips">${a.funds.slice(0, 8).map(c => `<span class="chip">${esc(c)}</span>`).join('')}</span>` : '';
    return `<article class="ann"${EN ? ' lang="tr"' : ''}>
      <div class="ann-meta">${esc(trDate(a.date))}${src ? ` · <span class="chip src">${esc(src)}</span>` : ''}${codes}</div>
      <h3>${title}</h3>
      ${opts.compact ? '' : (a.body ? `<p>${esc(a.body)}</p>` : '')}
    </article>`;
  }

  // Fon Defterim'in kendi haberleri için öne çıkan kart.
  function newsHTML(a) {
    const url = safeURL(a.url);
    return `<article class="news"${EN ? ' lang="tr"' : ''}>
      <div class="news-mark" aria-hidden="true"><svg viewBox="0 0 100 106"><path d="M50 3 92 17v35c0 28-20 42-42 51C28 94 8 80 8 52V17Z" fill="currentColor"/><g fill="#fff"><rect x="30" y="34" width="40" height="6" rx="3"/><rect x="30" y="47" width="40" height="6" rx="3"/><rect x="30" y="60" width="27" height="6" rx="3"/></g></svg></div>
      <div>
        <div class="news-meta"><span class="chip own">Fon Defterim</span> ${esc(trDate(a.date))}</div>
        <h3>${url ? `<a href="${esc(url)}" rel="noopener noreferrer">${esc(a.title)}</a>` : esc(a.title)}</h3>
        ${a.body ? `<p>${esc(a.body)}</p>` : ''}
      </div>
    </article>`;
  }

  // İngilizce sayfada fon durumu (tur 'durum') ve notu (tur 'not'); çeviriler fon-ceviri.js'den
  // (araclar/fon_sayfalari.py üretir). Çevirisi olmayan yazı Türkçe kalır; Türkçe sayfada hiçbir şey değişmez.
  function enFon(s, tur) {
    const C = window.FON_EN;
    if (!EN || !C || !s) return s;
    if (C.notlar[s]) return C.notlar[s];
    if (tur === 'not') return s;
    let t = s;
    for (const [a, b] of C.kurallar) t = t.replace(new RegExp(a, 'g'), b);
    t = t.replace(/\b(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?\b/g,
      (m, d, mo, y) => (mo >= 1 && mo <= 12) ? `${Number(d)} ${AY_EN[mo - 1]}${y ? ' ' + y : ''}` : m);
    return /[çğıöşüÇĞİÖŞÜ]/.test(t) || /\b(tasfiye|fonu?|kurul)\b/i.test(t) ? s : t;
  }

  // Fon Defterim'in kendi duyuruları (kaynağı yazmayanlar da bizimdir); diğerleri SPK, KAP gibi resmî kaynaklar.
  const isOwn = a => !a.source || a.source === 'site';
  const byDate = (a, b) => String(b.date).localeCompare(String(a.date));

  return { load, trDate, esc, fmt, money, announcementHTML, newsHTML, isOwn, byDate, enFon, URL };
})();
