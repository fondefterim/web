// Fon Defterim web defteri: ekranlar. Hesaplar hesap.js'te (uygulamayla aynı kurallar), dosya okuma ice-aktar.js'te,
// kayıt ve yedek depo.js'te. Kayıtlar yalnızca bu tarayıcıda tutulur; internete yalnızca herkese açık fon listesi için çıkılır.
(function () {
  'use strict';
  const H = window.FonHesap, IA = window.FonIceAktar, D = window.FonDepo;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const app = $('#app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));

  // ---------- Dil ve biçimler ----------
  // Dil dil.js'te seçilir (<html lang>). Kayıtlar dilden bağımsızdır: alış/satış, ödeme türü, senaryo ve hesap esası
  // kayıtta uygulamadaki Türkçe değerleriyle durur, ekranda dile göre gösterilir.
  const EN = /^en/i.test(document.documentElement.lang);
  const T = (tr, en) => EN ? en : tr;
  const LOC = EN ? 'en-GB' : 'tr-TR';
  const money = EN
    ? new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'TRY', currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const plain = new Intl.NumberFormat(LOC, { maximumFractionDigits: 6 });
  const tl = v => (v < -0.004 ? '−' : '') + money.format(Math.abs(Math.round(v * 100) / 100)) + (EN ? '' : ' TL');
  // Kuruşsuz (paylaşım kartı için)
  const tl0 = v => EN ? tl(v).replace(/\.\d\d$/, '') : tl(v).replace(/,\d\d TL$/, ' TL');
  const pctNum = (r, d) => new Intl.NumberFormat(LOC, { minimumFractionDigits: d, maximumFractionDigits: d }).format(Math.abs(r * 100));
  const pct = (r, d = 0) => r == null ? '–' : (r < 0 ? '−' : '') + (EN ? pctNum(r, d) + '%' : '%' + pctNum(r, d));
  const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const showDay = day => { if (!day) return ''; const [y, m, d] = day.split('-'); return EN ? `${Number(d)} ${MON_EN[Number(m) - 1]} ${y}` : `${d}.${m}.${y}`; };
  const dateStr = d => EN ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeStr = d => d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
  const dayOf = iso => H.isoDay(iso);
  const todayDay = () => H.isoDay(new Date().toISOString());
  // İngilizcede "1,234.5" gibi binlik virgüllü sayılar da okunur; Türkçe yazım ("1.234,5") iki dilde de çalışır.
  const numIn = s => {
    let t = String(s || '').trim();
    if (EN && /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t.replace(/\s|TL|₺/gi, ''))) t = t.replace(/,/g, '');
    const v = IA.parseNumber(t); return v == null ? null : v;
  };
  const numOut = v => v == null ? '' : EN ? String(v) : String(v).replace('.', ',');
  // Kayıttaki Türkçe değerlerin ekrandaki adı
  const sideLabel = s => s === H.SELL ? T('Satış', 'Sell') : T('Alış', 'Buy');
  const KIND_EN = { 'Ara ödeme': 'Interim payment', 'Nihai ödeme': 'Final payment', 'Diğer': 'Other', 'Ödeme': 'Payment' };
  const kindLabel = k => { const v = k || 'Ödeme'; return EN ? (KIND_EN[v] || v) : v; };
  const SCEN_EN = { 'İyimser': 'Optimistic', 'Baz': 'Base', 'Kötümser': 'Pessimistic' };
  const scenLabel = s => EN ? (SCEN_EN[s] || s) : s;
  const basisLabel = b => b === 'Net yatırım' ? T('Net yatırım', 'Net investment') : T('16.09.2026 değeri', 'Value on 16 Sep 2026');
  // "… esasına göre" / "based on …"
  const basisPhrase = b => EN ? `based on ${b === 'Net yatırım' ? 'net investment' : 'the value on 16 Sep 2026'}` : `${basisLabel(b).toLocaleLowerCase('tr-TR')} esasına göre`;
  const fundStatus = s => window.FonVeri && window.FonVeri.enFon ? window.FonVeri.enFon(s, 'durum') : s;
  const fundNote = s => window.FonVeri && window.FonVeri.enFon ? window.FonVeri.enFon(s, 'not') : s;
  const REASON_EN = {
    'Excel içe aktarmadan önce': 'Before Excel import', 'Dosyadan içe aktarmadan önce': 'Before file import',
    'PDF içe aktarmadan önce': 'Before PDF import', 'Yedek geri yüklemeden önce': 'Before restoring a backup',
    'Kopyaya dönmeden önce': 'Before going back to a copy', 'Defteri sıfırlamadan önce': 'Before resetting the ledger',
  };
  const reasonLabel = s => EN ? (REASON_EN[s] || s) : s;
  const records = (nt, np) => EN ? `${nt} ${nt === 1 ? 'trade' : 'trades'} · ${np} ${np === 1 ? 'payment' : 'payments'}` : `${nt} işlem · ${np} ödeme`;
  const COLORS = ['#0e6b5f', '#2f6fdf', '#b4572e', '#7a4fc9', '#c0392b', '#1f8a4c', '#a07a00', '#5b6b77'];
  const initials = n => (String(n).trim().split(/\s+/).filter(w => /^\p{L}|^\p{N}/u.test(w)).slice(0, 2).map(w => [...w][0]).join('') || '?').toLocaleUpperCase('tr-TR');

  // Sayfanın sabit yazıları (index.html Türkçe yazılı; İngilizcede burada değişir) ve dil düğmesi.
  (function pageTexts() {
    const btn = $('#dilBtn');
    if (btn) {
      btn.querySelector('span').textContent = EN ? 'TR' : 'EN';
      btn.lang = EN ? 'tr' : 'en';
      btn.title = EN ? 'Türkçe' : 'English';
      btn.onclick = () => window.DEFTER_DIL && window.DEFTER_DIL.set(EN ? 'tr' : 'en');
    }
    if (!EN) return;
    document.title = 'My ledger – Fon Defterim';
    const logo = $('.d-top .logo'); if (logo) { logo.setAttribute('aria-label', 'Fon Defterim home page'); logo.href = '../en/'; logo.querySelector('span').textContent = 'My ledger'; }
    $('#who').setAttribute('aria-label', 'Choose person');
    const ld = $('#loading'); if (ld) ld.textContent = 'Opening the ledger…';
    $('.d-tabs').setAttribute('aria-label', 'Ledger sections');
    const names = { ozet: 'Summary', fonlar: 'My Funds', ekle: 'Add', dava: 'Lawsuit', yedek: 'Backup', ayarlar: 'Settings' };
    $$('.d-tabs a').forEach(a => { const t = a.querySelector('span:last-child'); if (t && names[a.dataset.tab]) t.textContent = names[a.dataset.tab]; });
  })();

  // ---------- Durum ----------
  let ledger = null, meta = {}, catalog = { updated: '', funds: [] }, installPrompt = null;
  const profile = () => ledger.profiles.find(p => p.id === ledger.activeProfileID) || ledger.profiles[0];
  const funds = () => H.fundList(catalog.funds, ledger.customFunds);
  const fundBy = code => funds().find(f => f.code === code);
  const codeSet = () => new Set(funds().map(f => f.code));
  const basis = () => (profile().parameters && profile().parameters.claimBasis) || '16.09.2026 değeri';
  const hasRecords = p => p.trades.length || p.payments.length || (p.brokerClaims || []).length;
  const heroBasis = () => meta.heroBasis === 'net' ? 'net' : '1609';

  // ---------- Kaydetme (her değişiklik hemen cihaza yazılır) ----------
  let toastTimer = null;
  function toast(text, undo) {
    const t = $('#toast');
    t.innerHTML = `<span>${esc(text)}</span>${undo ? `<button type="button">${T('Geri al', 'Undo')}</button>` : ''}`;
    t.hidden = false;
    if (undo) t.querySelector('button').onclick = () => { t.hidden = true; undo(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, undo ? 8000 : 3500);
  }
  async function commit(change, opts = {}) {
    const before = clone(ledger);
    change(ledger);
    try {
      await D.save(ledger, opts);
    } catch (e) {
      ledger = before;
      if (e.conflict) { await dialog({ title: T('Defter başka bir sekmede değişti', 'The ledger changed in another tab'), body: T('Son hâli görmek için sayfa yenileniyor. Bu sekmedeki son değişiklik kaydedilmedi.', 'The page is refreshing to show the latest version. The last change in this tab wasn\'t saved.'), ok: T('Yenile', 'Refresh') }); location.reload(); return false; }
      await dialog({ title: T('Kaydedilemedi', 'Couldn\'t save'), body: T('Tarayıcı kaydı reddetti: ', 'The browser refused to save: ') + (e.message || e) + T('. Telefonda yer azsa biraz yer açıp tekrar dene.', '. If your phone is low on space, free some up and try again.'), ok: T('Tamam', 'OK') });
      return false;
    }
    meta = await D.meta();
    if (!meta.persistAsked) { D.persist(); D.setMeta({ persistAsked: true }); meta.persistAsked = true; }
    if (opts.toast) toast(opts.toast, opts.undo === false ? null : async () => { ledger = before; await D.save(ledger); meta = await D.meta(); render(); toast(T('Geri alındı.', 'Undone.')); });
    if (opts.go) location.hash = opts.go; else render();
    return true;
  }

  // ---------- Pencere (onay / bilgi / tek alan) ----------
  function dialog({ title, body = '', ok = T('Tamam', 'OK'), cancel = null, danger = false, input = null }) {
    const dlg = $('#dlg');
    return new Promise(resolve => {
      dlg.innerHTML = `<form method="dialog" class="in form">
        <h2>${esc(title)}</h2>${body ? `<div class="muted">${body}</div>` : ''}
        ${input ? `<div class="f"><label for="dlgIn">${esc(input.label)}</label><input id="dlgIn" type="${input.type || 'text'}" value="${esc(input.value || '')}" autocomplete="off" ${input.max ? `maxlength="${input.max}"` : ''}></div>` : ''}
        <div class="actions">${cancel ? `<button class="btn ghost" value="cancel" type="submit">${esc(cancel)}</button>` : ''}<button class="btn ${danger ? 'danger' : 'primary'}" value="ok" type="submit">${esc(ok)}</button></div>
      </form>`;
      dlg.onclose = () => {
        const v = dlg.returnValue === 'ok';
        resolve(input ? (v ? $('#dlgIn', dlg).value : null) : v);
      };
      dlg.returnValue = '';
      dlg.showModal();
      if (input) setTimeout(() => $('#dlgIn', dlg).focus(), 30);
    });
  }

  // ---------- Fon listesi (herkese açık veri; internetsiz de çalışsın diye saklanır) ----------
  function validCatalog(d) {
    if (!d || d.format !== 1 || !Array.isArray(d.funds) || !d.funds.length || !/^\d{4}-\d{2}-\d{2}$/.test(d.updated || '')) return null;
    const seen = new Set(), out = [];
    for (const f0 of d.funds) {
      const f = Object.assign({}, f0);
      f.code = String(f.code || '').trim().toLocaleUpperCase('tr-TR');
      if (!/^[\p{L}\p{N}]{1,10}$/u.test(f.code) || seen.has(f.code)) return null;
      for (const k of ['lastPrice', 'price1609']) if (f[k] != null && !(f[k] > 0 && isFinite(f[k]))) return null;
      if (f.valuation != null && !(f.valuation >= 0 && isFinite(f.valuation))) return null;
      if (f.source && !/^https:\/\//i.test(f.source)) delete f.source;
      seen.add(f.code); out.push(f);
    }
    return { updated: d.updated, funds: out };
  }
  function bundledCatalog() {
    return { updated: '2026-11-14', bundled: true, funds: (window.FON_LISTESI || []).map(f => ({ code: f.c, name: f.n, price1609: f.p > 0 ? f.p : undefined })) };
  }
  async function refreshCatalog(force) {
    if (!navigator.onLine && !force) return false;
    try {
      const c = validCatalog(await window.FonVeri.load());
      if (c && (!catalog.updated || c.updated >= catalog.updated || catalog.bundled)) {
        catalog = c; await D.saveCatalog(c); return true;
      }
    } catch (e) { /* internet yoksa saklı liste kullanılır */ }
    return false;
  }
  const pdfFunds = () => funds().map(f => ({ c: f.code, n: f.name || '', p: H.referencePrice(f) || 0 }));

  // ---------- Yönlendirme ----------
  function route() {
    const h = decodeURIComponent(location.hash.slice(1) || 'ozet');
    const [path, q] = h.split('?');
    const parts = path.split('/');
    const query = Object.fromEntries(new URLSearchParams(q || ''));
    return { name: parts[0] || 'ozet', parts, query };
  }
  const TABS = { ozet: 'ozet', fonlar: 'fonlar', fon: 'fonlar', ekle: 'ekle', aktar: 'ekle', dava: 'dava', yedek: 'yedek', ayarlar: 'ayarlar' };
  let lastRoute = '';
  function render() {
    if (!ledger) return;
    const r = route();
    const p = profile();
    $('#whoName').textContent = p.name;
    $('#whoAv').textContent = initials(p.name);
    $('#whoAv').style.background = COLORS[(p.colorIndex || 0) % COLORS.length];
    $$('.d-tabs a').forEach(a => { if (a.dataset.tab === (TABS[r.name] || 'ozet')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const view = VIEWS[r.name] || VIEWS.ozet;
    app.innerHTML = view.html(r);
    if (view.bind) view.bind(r);
    const key = location.hash;
    if (key !== lastRoute) { window.scrollTo(0, 0); lastRoute = key; }
  }

  // ---------- Ortak parçalar ----------
  function positions() { return H.activePositions(funds(), profile()); }
  function backupDue() {
    if (!ledger.profiles.some(hasRecords)) return false;
    if (!meta.lastBackupAt) return true;
    const days = (Date.now() - Date.parse(meta.lastBackupAt)) / 86400000;
    return (meta.changesSinceBackup || 0) >= 20 || (days >= 7 && (meta.changesSinceBackup || 0) > 0);
  }
  function lastBackupText() {
    if (!meta.lastBackupAt) return T('Henüz yedek alınmadı.', 'No backup made yet.');
    const d = new Date(meta.lastBackupAt), n = meta.changesSinceBackup || 0;
    return T('Son yedek: ', 'Last backup: ') + dateStr(d) + ' ' + timeStr(d)
      + (n > 0 ? T(` · sonra ${n} değişiklik yapıldı`, ` · ${n} ${n === 1 ? 'change' : 'changes'} since then`) : '');
  }
  const backupBanner = () => backupDue() ? `<div class="warnbox banner"><span><b>${T('Yedek al.', 'Make a backup.')}</b> ${esc(lastBackupText())} ${T('Tarayıcı verisi silinirse defter de gider; yedek dosyası kalır.', 'If the browser data is deleted, the ledger goes with it; the backup file stays.')}</span><a class="btn primary small" href="#yedek">${T('Yedek al', 'Back up')}</a></div>` : '';
  const fundName = f => f && f.name ? f.name : '';

  // ---------- Enflasyonla erime: her alış kendi tarihinden TÜFE ile bugüne ----------
  const DECISION_MS = Date.parse('2026-09-17T00:00:00+03:00');
  const AYLAR = EN ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    : ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const monthLabel = ym => { const [y, m] = ym.split('-').map(Number); return `${AYLAR[m - 1]} ${y}`; };
  // Güncel TÜFE: herkese açık veri dosyasından (her ay kendiliğinden güncellenir); yoksa sayfayla gelen liste.
  const TUFE_URL = 'https://fondefterim.github.io/v1/tufe.json';
  const validTufe = d => d && d.format === 1 && d.aylik && typeof d.guncel === 'string' && /^\d{4}-\d{2}$/.test(d.guncel)
    && Object.entries(d.aylik).every(([k, v]) => /^\d{4}-\d{2}$/.test(k) && typeof v === 'number' && v > -10 && v < 30);
  try { const c = JSON.parse(localStorage.getItem('fd-tufe') || 'null'); if (validTufe(c) && (!window.FON_TUFE || c.guncel > window.FON_TUFE.guncel)) window.FON_TUFE = c; } catch (e) { /* saklanan yok */ }
  async function refreshTufe() {
    if (!navigator.onLine) return false;
    try {
      const r = await fetch(TUFE_URL, { cache: 'no-cache' });
      const d = await r.json();
      if (!validTufe(d) || (window.FON_TUFE && d.guncel <= window.FON_TUFE.guncel && Object.keys(d.aylik).length <= Object.keys(window.FON_TUFE.aylik).length)) return false;
      window.FON_TUFE = d;
      try { localStorage.setItem('fd-tufe', JSON.stringify(d)); } catch (e) { /* özel pencere */ }
      return true;
    } catch (e) { return false; }
  }
  function tufeIndex() {
    const TF = window.FON_TUFE;
    if (!TF || !TF.aylik) return null;
    const keys = Object.keys(TF.aylik).sort();
    if (!keys.length) return null;
    const lvl = {}; let cur = 1;
    for (const k of keys) { const r = TF.aylik[k] / 100; lvl[k] = { open: cur, rate: r }; cur *= 1 + r; }
    return { lvl, start: keys[0], last: keys[keys.length - 1], end: cur };
  }
  function indexAt(ix, day) {
    const ym = day.slice(0, 7);
    if (ym < ix.start) return { v: 1, early: true };
    if (ym > ix.last) return { v: ix.end };
    const m = ix.lvl[ym]; const [y, mo, d] = day.split('-').map(Number);
    const dim = new Date(y, mo, 0).getDate();
    return { v: m.open * Math.pow(1 + m.rate, (d - 1) / dim) };   // ay içinde gün oranında
  }
  // nominal: alışların toplamı; real: bugünkü (son açıklanan aya kadar) karşılığı; loss: alım gücü kaybı.
  function erosionOf(trades) {
    const ix = tufeIndex();
    if (!ix) return null;
    let nominal = 0, real = 0, early = false;
    for (const t of trades) {
      if (t.side !== H.BUY) continue;
      const amt = H.amountOf(t), day = dayOf(t.date);
      if (!(amt > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
      const a = indexAt(ix, day);
      if (a.early) early = true;
      nominal += amt; real += amt * ix.end / a.v;
    }
    if (nominal <= 0) return null;
    return { nominal, real, loss: 1 - nominal / real, upTo: ix.last, start: ix.start, early };
  }
  function elapsed() {
    const s = Math.max(0, Math.floor((Date.now() - DECISION_MS) / 1000));
    return { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
  }
  const two = n => String(n).padStart(2, '0');
  let clockTimer = null, erosionAnimated = false;
  function startClock() {
    clearInterval(clockTimer);
    const el = $('#liveClock');
    if (!el) return;
    const tick = () => { const e = elapsed(); el.innerHTML = EN ? `${e.d}<small>d</small>${two(e.h)}<small>h</small>${two(e.m)}<small>m</small>${two(e.s)}<small>s</small>`
      : `${e.d}<small>gün</small>${two(e.h)}<small>sa</small>${two(e.m)}<small>dk</small>${two(e.s)}<small>sn</small>`; };
    tick(); clockTimer = setInterval(() => { if (!document.body.contains(el)) { clearInterval(clockTimer); return; } tick(); }, 1000);
  }
  let backAnimated = false;
  function animateBack() {
    const el = $('#backPct');
    if (!el || el.dataset.to === '') return;
    const to = Number(el.dataset.to) || 0;
    if (backAnimated || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = pct(to, 1); return; }
    backAnimated = true;
    const t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / 2200), e = 1 - Math.pow(1 - k, 3); el.textContent = pct(to * e, 1); if (k < 1) requestAnimationFrame(step); };
    el.textContent = pct(0, 1); requestAnimationFrame(step);
  }
  function animateErosion() {
    const el = $('#erodePct');
    if (!el) return;
    const to = Number(el.dataset.to) || 0;
    if (erosionAnimated || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.firstChild.textContent = pct(to); return; }
    erosionAnimated = true;
    const t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / 2200), e = 1 - Math.pow(1 - k, 3); el.firstChild.textContent = pct(to * e); if (k < 1) requestAnimationFrame(step); };
    el.firstChild.textContent = pct(0); requestAnimationFrame(step);
    for (let i = 0; i < 6; i++) {
      const d = document.createElement('span'); d.className = 'drop';
      d.style.left = (10 + Math.random() * 75) + '%'; d.style.animationDelay = (Math.random() * 0.8) + 's';
      d.style.width = (4 + Math.random() * 4) + 'px'; el.appendChild(d);
    }
  }

  // ---------- Paylaşım kartı (9:16 görsel, cihazda çizilir; hiçbir yere gönderilmez) ----------
  const shareOpts = { theme: 'sade', hide: false, slogan: true };
  function wrapText(ctx, text, x, y, maxW, lh) {
    const words = text.split(' '); let line = '', yy = y;
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; } else line = t;
    }
    if (line) ctx.fillText(line, x, yy);
    return yy + lh;
  }
  function shareSlogan(d, o) {
    if (!o.slogan) return '';
    const back = pct(d.principal > 0 ? d.back / d.principal : 0);
    if (EN) return o.theme === 'carpici'
      ? (d.er ? `MY PRINCIPAL ERODED BY ${pct(d.er.loss)}. PAID BACK: ONLY ${back}.` : `PAID BACK: ONLY ${back}. WE ARE WAITING.`)
      : `Only ${back} of my principal has been paid back${d.er ? ', and inflation has eroded that too.' : '.'}`;
    return o.theme === 'carpici'
      ? (d.er ? `ANAPARAM ${pct(d.er.loss)} ERİDİ. GERİ GELEN: YALNIZCA ${back}.` : `GERİ GELEN: YALNIZCA ${back}. BEKLİYORUZ.`)
      : `Anaparamın yalnızca ${back} kadarı geri geldi${d.er ? '; o da enflasyonla eridi.' : '.'}`;
  }
  // X logosu (1200×1227 birimlik çizim)
  const X_LOGO = typeof Path2D === 'function' ? new Path2D('M714.163 519.284L1160.89 0H1055.03L667.137 450.887L357.328 0H0L468.492 681.821L0 1226.37H105.866L515.491 750.218L842.672 1226.37H1200L714.137 519.284H714.163ZM569.165 687.828L521.697 619.934L144.011 79.6944H306.615L611.412 515.685L658.88 583.579L1055.08 1150.3H892.476L569.165 687.854V687.828Z') : null;
  function drawShareCard(cv, d, o) {
    const W = 1080, Hh = 1920; cv.width = W; cv.height = Hh;
    const c = cv.getContext('2d');
    const hot = o.theme === 'carpici';
    const g = hot ? c.createRadialGradient(W / 2, 0, 50, W / 2, 300, 1700) : c.createLinearGradient(0, 0, 0, Hh);
    if (hot) { g.addColorStop(0, '#3a0d0a'); g.addColorStop(0.55, '#120606'); g.addColorStop(1, '#060202'); }
    else { g.addColorStop(0, '#13786a'); g.addColorStop(1, '#052f2a'); }
    c.fillStyle = g; c.fillRect(0, 0, W, Hh);
    const accent = hot ? '#ff6a3d' : '#ffb58a', mint = hot ? '#f1e6e2' : '#8fe0c6';
    const font = (w, px) => `${w} ${px}px -apple-system, "Segoe UI", Roboto, sans-serif`;
    const P = 80; let y = 120;
    c.fillStyle = 'rgba(255,255,255,.85)'; c.font = font(800, 34); c.fillText(EN ? 'FON DEFTERIM' : 'FON DEFTERİM', P, y);
    c.textAlign = 'right'; c.fillStyle = 'rgba(255,255,255,.6)'; c.font = font(600, 32);
    c.fillText(new Date().toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' }), W - P, y); c.textAlign = 'left';
    y = 230; c.fillStyle = 'rgba(255,255,255,.8)'; c.font = font(500, 44); c.fillText(T('Fonlara yatırdığım anapara', 'The principal I put into the funds'), P, y);
    y += 130; c.fillStyle = '#fff'; c.font = font(850, o.hide ? 96 : 124); c.fillText(o.hide ? T('Tutar gizli', 'Amount hidden') : tl0(d.principal), P, y);
    if (d.er) {
      y += 110; c.fillStyle = 'rgba(255,255,255,.8)'; c.font = font(500, 44); c.fillText(T('Enflasyon anaparamı eritti', 'Inflation eroded my principal'), P, y);
      y += 130; c.fillStyle = accent; c.font = font(850, 140); c.fillText(pct(d.er.loss), P, y);
      y += 64; c.fillStyle = 'rgba(255,255,255,.75)'; c.font = font(400, 36);
      y = wrapText(c, T(`Aynı parayla bugün ${pct(d.er.loss)} daha az şey alınıyor.`, `The same money buys ${pct(d.er.loss)} less today.`) + (o.hide ? '' : T(` Bugünkü karşılığı ${tl0(d.er.real)}.`, ` Worth in today's money: ${tl0(d.er.real)}.`)), P, y, W - 2 * P, 48);
    }
    y += 40; c.fillStyle = 'rgba(255,255,255,.8)'; c.font = font(500, 44); c.fillText(T('Bugüne kadar geri gelen', 'Paid back so far'), P, y);
    y += 100; c.fillStyle = '#fff'; c.font = font(850, 80); c.fillText(o.hide ? T('Tutar gizli', 'Amount hidden') : tl0(d.back), P, y);
    const share = d.principal > 0 ? d.back / d.principal : 0;
    c.textAlign = 'right'; c.fillStyle = mint; c.font = font(850, 80); c.fillText(pct(share), W - P, y); c.textAlign = 'left';
    y += 40; c.fillStyle = 'rgba(255,255,255,.15)'; roundRect(c, P, y, W - 2 * P, 26, 13); c.fill();
    c.fillStyle = mint; roundRect(c, P, y, Math.max(26, (W - 2 * P) * Math.min(1, share)), 26, 13); c.fill();
    if (d.er) {
      y += 70; c.fillStyle = hot ? 'rgba(255,80,40,.12)' : 'rgba(0,0,0,.25)'; roundRect(c, P - 20, y, W - 2 * P + 40, 210, 36); c.fill();
      c.fillStyle = accent; c.font = font(800, 30); c.fillText(T('ARADAKİ FARK', 'THE GAP'), P + 20, y + 62);
      c.fillStyle = '#fff'; c.font = font(850, 76); c.fillText(o.hide ? pct(1 - d.back / d.er.real) + T(' eksik', ' short') : tl0(d.er.real - d.back), P + 20, y + 150);
      c.fillStyle = 'rgba(255,255,255,.65)'; c.font = font(400, 30); c.fillText(T('enflasyonla eriyen ve henüz ödenmeyen', 'eroded by inflation and not yet paid'), P + 20, y + 192);
      y += 210;
    }
    const e = elapsed();
    y += 84; c.fillStyle = 'rgba(255,255,255,.75)'; c.font = font(500, 40); c.fillText(T('Tasfiye kararından bu yana', 'Since the liquidation decision'), P, y);
    y += 100; c.fillStyle = '#fff'; c.font = font(850, 100); c.fillText(EN ? `${e.d} ${e.d === 1 ? 'day' : 'days'}` : `${e.d} gün`, P, y);
    const sl = shareSlogan(d, o);
    if (sl) { y += 80; c.fillStyle = hot ? '#ff6a3d' : '#8fe0c6'; c.font = font(850, hot ? 44 : 46); y = wrapText(c, sl, P, y, W - 2 * P, 58); }
    // Altta sade bir satır: daha fazla ayrıntı uygulamada (reklam gibi durmasın, küçük ve silik)
    const by = Hh - 236;
    c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,.18)'; roundRect(c, P - 14, by, W - 2 * P + 28, 84, 22); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.78)'; c.font = font(700, 28); c.fillText(T('Daha fazla detay ücretsiz Fon Defterim uygulamasında', 'More detail in the free Fon Defterim app'), P + 8, by + 38);
    c.fillStyle = hot ? 'rgba(255,176,138,.8)' : 'rgba(143,224,198,.8)'; c.font = font(500, 24); c.fillText(T("App Store'da “Fon Defterim” diye arat  ·  fondefterim.com", 'Search “Fon Defterim” on the App Store  ·  fondefterim.com'), P + 8, by + 70);
    // X hesabı: küçük, hologram gibi logo ve adres
    c.save(); c.translate(P, Hh - 148); c.scale(0.033, 0.033);
    const holo = c.createLinearGradient(0, 0, 1200, 1227);
    holo.addColorStop(0, '#8fe0c6'); holo.addColorStop(0.5, '#b9a6ff'); holo.addColorStop(1, '#ffb58a');
    c.fillStyle = holo; c.fill(X_LOGO); c.restore();
    c.fillStyle = 'rgba(255,255,255,.85)'; c.font = font(700, 32); c.fillText('@fondefterimcom', P + 50, Hh - 116);
    c.fillStyle = 'rgba(255,255,255,.5)'; c.font = font(400, 26); c.fillText(T('Kişinin kendi kayıtlarından hesaplanır, resmî değildir.', 'Calculated from the person\'s own records; not official.') + (d.er ? T(` TÜFE: ${monthLabel(d.er.upTo)} sonuna kadar.`, ` CPI (TÜFE) up to the end of ${monthLabel(d.er.upTo)}.`) : ''), P, Hh - 64);
  }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function openShare(d) {
    const dlg = $('#dlg');
    const opt = (k, v, label) => `<button type="button" class="chip" data-so="${k}" data-sv="${v}" aria-pressed="${shareOpts[k] === v}">${label}</button>`;
    dlg.innerHTML = `<div class="in share-dlg">
        <h2>${T('Paylaşım kartı', 'Share card')}</h2>
        <div class="chips">${opt('theme', 'sade', T('Sade', 'Plain'))}${opt('theme', 'carpici', T('Çarpıcı', 'Striking'))}${opt('hide', true, T('Tutarları gizle', 'Hide amounts'))}${opt('hide', false, T('Tutarları göster', 'Show amounts'))}${opt('slogan', true, T('Slogan', 'Slogan'))}${opt('slogan', false, T('Slogansız', 'No slogan'))}</div>
        <canvas id="shareCv" aria-label="${T('Paylaşım kartı önizlemesi', 'Share card preview')}"></canvas>
        <p class="muted small">${T('Görsel bu cihazda çizilir; hiçbir yere gönderilmez. Ad, aracı kurum ya da fon adı yer almaz.', 'The image is drawn on this device and isn\'t sent anywhere. It doesn\'t include names, brokerages or fund names.')}</p>
        <div class="actions"><button class="btn ghost" type="button" id="shClose">${T('Kapat', 'Close')}</button><button class="btn ghost" type="button" id="shSave">${T('Görseli indir', 'Download image')}</button><button class="btn primary" type="button" id="shShare">${T('Paylaş', 'Share')}</button></div>
      </div>`;
    const cv = $('#shareCv', dlg);
    const redraw = () => { drawShareCard(cv, d, shareOpts); $$('[data-so]', dlg).forEach(b => b.setAttribute('aria-pressed', String(shareOpts[b.dataset.so]) === b.dataset.sv)); };
    $$('[data-so]', dlg).forEach(b => b.onclick = () => { const v = b.dataset.sv; shareOpts[b.dataset.so] = v === 'true' ? true : v === 'false' ? false : v; redraw(); });
    const blob = () => new Promise(r => cv.toBlob(r, 'image/png'));
    $('#shClose', dlg).onclick = () => dlg.close();
    $('#shSave', dlg).onclick = async () => { const b = await blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = T('fon-defterim-durumum.png', 'fon-defterim-overview.png'); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
    $('#shShare', dlg).onclick = async () => {
      const b = await blob(); const file = new File([b], T('fon-defterim-durumum.png', 'fon-defterim-overview.png'), { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], text: T('Kendi hesabını sen de tut: fondefterim.com · X: @fondefterimcom', 'Keep your own records too: fondefterim.com · X: @fondefterimcom') }); } catch (e) { /* vazgeçildi */ } }
      else $('#shSave', dlg).click();
    };
    redraw(); dlg.showModal();
  }
  const sideTag = s => s === H.BUY ? `<span class="tag buy">${sideLabel(s)}</span>` : `<span class="tag sell">${sideLabel(s)}</span>`;
  const tradeLine = t => H.isAmountOnly(t) ? `${tl(t.enteredAmount)} <span class="tag">${T('yalnızca tutar', 'amount only')}</span>` : `${plain.format(t.units)} × ${plain.format(t.unitPrice)} = ${tl(H.amountOf(t))}`;

  // ---------- Özet ----------
  const VIEWS = {};
  VIEWS.ozet = {
    html() {
      const p = profile();
      if (!hasRecords(p)) return emptyHTML();
      const pos = positions();
      const s = H.summary(pos, basis());
      const sel = heroBasis();
      const r = H.recovery(pos, sel);
      const unitsMissing = pos.some(x => x.unitsUnknown);
      const after = H.tradesAfterReference(p, funds());
      const missingPrice = pos.filter(x => x.missingPrice1609);
      const unknownUnits = pos.filter(x => x.unitsUnknown);
      const bars = pos.filter(x => x.remainingUnits > 0 || x.unitsUnknown).sort((a, b) => b.value1609 - a.value1609).slice(0, 8);
      const recent = H.paymentAnalyses(pos, p.payments).slice(-5).reverse();
      const basisNote = (sel === 'net') !== (basis() === 'Net yatırım')
        ? `<div class="foot">${T(`Dava hesabı ${esc(basisPhrase(basis()))} yapılıyor (Ayarlar).`, `The lawsuit calculation is ${esc(basisPhrase(basis()))} (Settings).`)}</div>` : '';
      const headline = r.isBaseNonPositive ? T('Esas sıfır: satışlarla geri alınmış', 'Base is zero: recovered through sales') : r.isComplete ? T('Tamamı geri geldi', 'Fully paid back') : T('Geri gelen', 'Paid back');
      // Anapara: fonlara cebinden koyduğun toplam para (bütün alışlar); satışlar düşülmez.
      const principal = pos.reduce((t, x) => t + (x.amountBought || 0), 0);
      const backShare = principal > 0 ? s.totalReceived / principal : null;
      const er = erosionOf(p.trades);
      VIEWS.ozet.shareData = { principal, back: s.totalReceived, er };
      return `
        ${backupBanner()}
        <section class="principal-card" aria-label="${T('Toplam anapara', 'Total principal')}">
          <div class="pc-head"><span class="lbl">${T('Toplam anapara', 'Total principal')}</span><button class="share-btn" type="button" id="shareBtn">${T('Paylaş', 'Share')}</button></div>
          <div class="amt">${tl(principal)}</div>
          <div class="c">${T('Fonlara cebinden koyduğun toplam para (bütün alışlar)', 'The total money you put into the funds yourself (all buys)')}</div>
          <div class="pc-back"><div><div class="t">${T('Bugüne kadar geri gelen', 'Paid back so far')}</div><div class="v">${tl(s.totalReceived)}</div></div><div class="p${backShare != null && backShare >= 0.9995 ? ' full' : ''}" id="backPct" data-to="${backShare == null ? '' : backShare}">${pct(backShare, 1)}</div></div>
          <div class="pc-bar${backShare != null && backShare >= 0.9995 ? ' full' : ''}"><i style="width:${Math.min(100, (backShare || 0) * 100).toFixed(1)}%"></i></div>
          <div class="pc-note">${T('anaparaya göre · bekleyen', 'of the principal · still outstanding')} ${tl(Math.max(0, principal - s.totalReceived))}</div>
          ${er ? `<div class="pc-erode"><div class="pct" id="erodePct" data-to="${er.loss}">${pct(er.loss)}</div>
            <div class="t">${T(`<b>Enflasyon anaparanı eritti.</b> Aynı parayla bugün ${pct(er.loss)} daha az şey alınıyor. Anaparanın bugünkü karşılığı <b>${tl(er.real)}</b>.`, `<b>Inflation has eroded your principal.</b> The same money buys ${pct(er.loss)} less today. Your principal is worth <b>${tl(er.real)}</b> in today's money.`)}
            <small>${T(`TÜİK TÜFE ile, her alış kendi tarihinden ${monthLabel(er.upTo)} sonuna kadar${er.early ? `; ${monthLabel(er.start)} öncesi alışlar o aydan itibaren` : ''}. Tahminidir.`, `Using TurkStat CPI (TÜFE), each buy from its own date up to the end of ${monthLabel(er.upTo)}${er.early ? `; buys before ${monthLabel(er.start)} from that month on` : ''}. This is an estimate.`)}</small></div></div>` : ''}
          <div class="pc-clock"><span>${T('Tasfiye kararından bu yana', 'Since the liquidation decision')}</span><b id="liveClock"></b></div>
        </section>
        <section class="hero-card" aria-label="${T('Kalan alacak', 'Remaining claim')}">
          <div class="lbl">${T('Kalan alacağım', 'My remaining claim')}</div>
          <div class="seg" role="group" aria-label="${T('Hesap esası', 'Calculation basis')}">
            <button type="button" data-hb="1609" aria-pressed="${sel === '1609'}">${T('16.09 değerine göre', 'By value on 16 Sep')}</button>
            <button type="button" data-hb="net" aria-pressed="${sel === 'net'}">${T('Net yatırıma göre', 'By net investment')}</button>
          </div>
          <div class="amt">${tl(r.remaining)}</div>
          <div class="row"><span>${headline}</span><span>${r.isBaseNonPositive ? '' : pct(r.ratio, 1)}</span></div>
          <div class="bar"><i style="width:${(r.fraction * 100).toFixed(1)}%"></i></div>
          <div class="detail">${T('Alınan', 'Received')} ${tl(r.received)} · ${sel === 'net' ? T('net yatırım', 'net investment') : T('16.09 değeri', 'value on 16 Sep')} ${tl(r.base)}</div>
          ${basisNote}
        </section>
        <div class="grid2">
          <div class="tile"><div class="t">${T('Net yatırım', 'Net investment')}</div><div class="v">${tl(s.totalNetInvestment)}</div><div class="c">${T('anapara − tasfiye öncesi çekilen', 'principal − withdrawn before liquidation')}</div></div>
          <div class="tile"><div class="t">${T('Alınan ödemeler', 'Payments received')}</div><div class="v">${tl(s.totalReceived)}</div><div class="c">${T('tasfiyeden gelen', 'from the liquidation')}</div></div>
          <div class="tile wide"><div class="t">${T('16.09.2026 değeri', 'Value on 16 Sep 2026')}</div><div class="v">${tl(s.totalValue1609)}</div><div class="c">${unitsMissing ? T('eksik: adedi girilmeyen fon var', 'incomplete: a fund has no units entered') : T('kalan adet × fiyat', 'remaining units × price')}</div></div>
        </div>
        ${after.length ? `<div class="warnbox">${T(`<b>Tasfiye başladıktan sonra tarihli ${after.length} işlem var</b> (çoğu fon için 16.09.2026 sonrası). Tasfiye kararından sonraki alım-satımlar normalde olmaz; tarihleri kontrol et. Tasfiyeden gelen paraları işlem olarak değil, ödeme olarak gir.`, `<b>${after.length} ${after.length === 1 ? 'trade is' : 'trades are'} dated after the liquidation started</b> (after 16 Sep 2026 for most funds). Buying and selling normally doesn't happen after the liquidation decision; check the dates. Enter money from the liquidation as a payment, not as a trade.`)}</div>` : ''}
        ${missingPrice.length ? `<div class="warnbox"><b>${T('16.09 fiyatı yok:', 'No price for 16 Sep:')}</b> ${missingPrice.map(x => `<a href="#fon/${esc(x.fund.code)}">${esc(x.fund.code)}</a>`).join(', ')}. ${T('Fon sayfasından ekstrendeki 16.09 fiyatını gir; girilene kadar 16.09 değeri 0 sayılır.', 'Enter the 16 Sep price from your statement on the fund page; until then the value on 16 Sep counts as 0.')}</div>` : ''}
        ${unknownUnits.length ? `<div class="warnbox"><b>${T("16.09'daki adet eksik:", 'Units on 16 Sep missing:')}</b> ${unknownUnits.map(x => `<a href="#fon/${esc(x.fund.code)}">${esc(x.fund.code)}</a>`).join(', ')}. ${T('Bu fonlarda yalnızca tutarla girilen işlem var; 16.09 değeri için fon sayfasından adedi gir.', 'These funds have trades entered with an amount only; enter the units on the fund page to get the value on 16 Sep.')}</div>` : ''}
        ${bars.length ? `<h2>${T('Fon bazında alınan ve kalan', 'Received and remaining by fund')}</h2>
        <ul class="list">${bars.map(x => {
          const fr = H.fundRecovery(x, sel);
          return `<li><a class="it fundbar" href="#fon/${esc(x.fund.code)}" style="display:block">
            <div class="top"><span><b>${esc(x.fund.code)}</b> <small class="muted">${esc(fundName(x.fund)).slice(0, 40)}</small></span><span class="ana"><small>${T('Anapara', 'Principal')}</small> ${tl(x.amountBought)}</span></div>
            <div class="bar dark"><i style="width:${(fr.fraction * 100).toFixed(1)}%"></i></div>
            <div class="sum-line"><span>${T('Alınan', 'Received')} ${tl(fr.received)}</span><span>${fr.isBaseNonPositive ? '' : pct(fr.ratio)} ${T('geri geldi', 'paid back')}</span></div>
            <div class="sum-line"><span>${T('Kalan alacak', 'Remaining claim')} <b>${tl(fr.remaining)}</b></span><span>${T('Net yatırım', 'Net investment')} ${tl(x.netInvestment)}</span></div>
            ${sel === 'net' ? '' : `<div class="sum-line muted"><span></span><span>${T('16.09 değeri', 'Value on 16 Sep')} ${tl(x.value1609)}</span></div>`}</a></li>`;
        }).join('')}</ul>` : ''}
        ${recent.length ? `<h2>${T('Son ödemeler', 'Latest payments')}</h2><ul class="list">${recent.map(a => `<li><a class="it" href="#ekle/odeme/${esc(a.payment.id)}">
          <span class="l"><b>${esc(a.payment.fundCode)} · ${esc(kindLabel(a.payment.kind))}</b><small>${showDay(dayOf(a.payment.date))}${a.payment.broker ? ' · ' + esc(a.payment.broker) : ''}</small></span>
          <span class="r">${tl(a.payment.amount)}${a.toValue1609 != null ? `<small>${T(`16.09 değerinin ${pct(a.toValue1609)}`, `${pct(a.toValue1609)} of the value on 16 Sep`)}</small>` : ''}</span></a></li>`).join('')}</ul>` : ''}
        <div class="box pl-line"><span>${T('Kâr / zarar', 'Profit / loss')} <small class="muted">${T('16.09 değeri − net yatırım', 'value on 16 Sep − net investment')}</small></span><b class="${unitsMissing ? '' : s.profitLoss < 0 ? 'neg' : 'pos'}">${unitsMissing ? T('16.09 adedi girilince', 'once units on 16 Sep are entered') : tl(s.profitLoss)}</b></div>
        <p class="foot-note">${T('Hukuki ya da yatırım tavsiyesi değildir. Resmî tutarları tasfiye süreci belirler; buradaki rakam kontrol amaçlıdır.', 'This is not legal or investment advice. Official amounts are set by the liquidation process; the figures here are for checking only.')}</p>`;
    },
    bind() {
      startClock(); animateErosion(); animateBack();
      const sb = $('#shareBtn'); if (sb) sb.onclick = () => openShare(VIEWS.ozet.shareData);
      $$('[data-hb]').forEach(b => b.onclick = async () => { meta.heroBasis = b.dataset.hb; await D.setMeta({ heroBasis: b.dataset.hb }); render(); });
    },
  };
  function emptyHTML() {
    return `${backupBanner()}<div class="box empty">
      <svg viewBox="0 0 100 106" aria-hidden="true"><path d="M50 3 92 17v35c0 28-20 42-42 51C28 94 8 80 8 52V17Z" fill="currentColor"/><g fill="var(--surface)"><rect x="30" y="34" width="40" height="6" rx="3"/><rect x="30" y="47" width="40" height="6" rx="3"/><rect x="30" y="60" width="27" height="6" rx="3"/></g></svg>
      <h1>${T('Henüz kayıt yok', 'No records yet')}</h1>
      <p class="muted">${T('Tasfiyedeki fonlardaki alım-satımlarını ve tasfiyeden gelen ödemeleri ekle; defter net yatırımını, 16.09.2026 değerini ve kalan alacağını hesaplasın. Excel, CSV ya da aracı kurum PDF ekstren varsa doğrudan içe aktarabilirsin.', 'Add your buys and sells in the funds under liquidation and the payments from the liquidation; the ledger works out your net investment, value on 16 Sep 2026 and remaining claim. If you have an Excel, CSV or brokerage PDF statement, you can import it directly.')}</p>
      <div class="actions" style="flex-direction:column">
        <a class="btn primary" href="#ekle">${T('İşlem ekle', 'Add a trade')}</a>
        <a class="btn ghost" href="#aktar">${T("Excel, CSV ya da PDF'ten içe aktar", 'Import from Excel, CSV or PDF')}</a>
        <a class="btn ghost" href="#yedek">${T("Yedeği geri yükle (iPhone'dan da olur)", 'Restore a backup (one from iPhone works too)')}</a>
      </div>
      <p class="small muted" style="margin-top:14px">${T('Kayıtların yalnızca bu cihazda, bu tarayıcıda kalır; hiçbir yere gönderilmez.', 'Your records stay only on this device, in this browser; they aren\'t sent anywhere.')}</p>
    </div>`;
  }

  // ---------- Fonlarım ----------
  VIEWS.fonlar = {
    html() {
      const pos = positions();
      const sel = heroBasis();
      if (!pos.length) return `<h1>${T('Fonlarım', 'My Funds')}</h1>${emptyHTML()}`;
      const list = pos.slice().sort((a, b) => H.fundRecovery(b, sel).remaining - H.fundRecovery(a, sel).remaining || a.fund.code.localeCompare(b.fund.code));
      return `<h1>${T('Fonlarım', 'My Funds')}</h1>
        <p class="muted small">${T(`Kalan alacak ${sel === 'net' ? 'net yatırıma' : '16.09 değerine'} göre gösteriliyor (Özet'teki seçime göre).`, `Remaining claim shown ${sel === 'net' ? 'by net investment' : 'by value on 16 Sep'} (as chosen on Summary).`)}</p>
        <ul class="list">${list.map(x => {
          const fr = H.fundRecovery(x, sel);
          const flags = [x.missingPrice1609 ? `<span class="tag warn">${T('16.09 fiyatı yok', 'no 16 Sep price')}</span>` : '', x.unitsUnknown ? `<span class="tag warn">${T('adet eksik', 'units missing')}</span>` : ''].join(' ');
          return `<li><a class="it" href="#fon/${esc(x.fund.code)}">
            <span class="l"><b>${esc(x.fund.code)} ${flags}</b><small>${esc(fundName(x.fund) || T('Listede olmayan fon', 'Fund not on the list'))}</small></span>
            <span class="r"><b>${tl(fr.remaining)}</b><small>${T('net yatırım', 'net investment')} ${tl(x.netInvestment)}</small></span>
            <span class="chev" aria-hidden="true">›</span></a></li>`;
        }).join('')}</ul>
        <div class="actions"><a class="btn ghost" href="#ekle">${T('İşlem ya da ödeme ekle', 'Add a trade or payment')}</a></div>`;
    },
  };

  // ---------- Fon sayfası ----------
  // Fon sayfasının başı (Özet'teki anapara kartının fon bazında küçüğü; uygulamadaki FundPrincipalCard ile aynı).
  function fundPrincipal(pos, er) {
    const principal = pos.amountBought || 0, back = pos.paymentsReceived || 0, share = principal > 0 ? back / principal : null;
    const full = share != null && share >= 0.9995 ? ' full' : '';
    return `<section class="principal-card mini" aria-label="${T('Bu fondaki anaparan', 'Your principal in this fund')}">
      <div class="lbl">${T('Bu fondaki anaparan', 'Your principal in this fund')}</div>
      <div class="amt">${tl(principal)}</div>
      <div class="c">${T(`Bu fona cebinden koyduğun para (bütün alışlar${pos.amountSold > 0 ? `; ${tl(pos.amountSold)} tutarındaki satışların düşülmedi` : ''})`, `The money you put into this fund yourself (all buys${pos.amountSold > 0 ? `; your sales of ${tl(pos.amountSold)} are not deducted` : ''})`)}</div>
      <div class="pc-back"><div><div class="t">${T('Bugüne kadar geri gelen', 'Paid back so far')}</div><div class="v">${tl(back)}</div></div><div class="p${full}">${pct(share, 1)}</div></div>
      <div class="pc-bar${full}"><i style="width:${Math.min(100, (share || 0) * 100).toFixed(1)}%"></i></div>
      <div class="pc-note">${T('anaparaya göre · bekleyen', 'of the principal · still outstanding')} ${tl(Math.max(0, principal - back))}</div>
      ${er && er.loss > 0.0005 ? `<p class="pc-er">${T(`<b>Enflasyon bu anaparayı ${pct(er.loss)} eritti.</b> Bugünkü karşılığı <b>${tl(er.real)}</b>. TÜİK TÜFE ile, tahminidir.`, `<b>Inflation has eroded this principal by ${pct(er.loss)}.</b> Worth in today's money: <b>${tl(er.real)}</b>. Using TurkStat CPI (TÜFE); this is an estimate.`)}</p>` : ''}
    </section>`;
  }

  VIEWS.fon = {
    html(r) {
      const code = r.parts[1];
      const p = profile();
      const pos = H.positions(funds(), p).find(x => x.fund.code === code);
      if (!pos) return `<p>${T('Fon bulunamadı.', 'Fund not found.')}</p><a href="#fonlar">${T('Fonlarım', 'My Funds')}</a>`;
      const f = pos.fund, ov = p.overrides[code] || {};
      const trades = p.trades.filter(t => t.fundCode === code).sort((a, b) => b.date.localeCompare(a.date));
      const pays = p.payments.filter(t => t.fundCode === code).sort((a, b) => b.date.localeCompare(a.date));
      const ref = H.referencePrice(f), refDay = H.referencePriceDate(f);
      const priceSrc = ov.userPrice != null ? T('senin girdiğin (ekstre) fiyat', 'the price you entered (from your statement)')
        : ref != null ? (f.price1609 > 0 ? (f.price1609Source === 'derleme' ? T('16.09 fiyatı (TEFAS verisini aktaran derleme)', '16 Sep price (from a compilation of TEFAS data)') : T('16.09 fiyatı (TEFAS)', '16 Sep price (TEFAS)')) : T(`son fiyat (${showDay(refDay) || 'tarihsiz'})`, `latest price (${showDay(refDay) || 'undated'})`)) : T('fiyat yok', 'no price');
      return `<p><a href="#fonlar">‹ ${T('Fonlarım', 'My Funds')}</a></p>
        <h1>${esc(code)}</h1>
        ${f.name ? `<p class="muted" style="margin-top:-8px">${esc(f.name)}${f.status ? ` · <span class="chip">${esc(fundStatus(f.status))}</span>` : ''}</p>` : `<p class="muted" style="margin-top:-8px">${T('Listede olmayan fon', 'Fund not on the list')}</p>`}
        ${pos.amountBought > 0 ? fundPrincipal(pos, erosionOf(p.trades.filter(t => t.fundCode === code))) : ''}
        ${pos.missingPrice1609 ? `<div class="warnbox">${T('<b>16.09 fiyatı yok.</b> Ekstrendeki 16.09.2026 birim fiyatını aşağıya gir; girilene kadar 16.09 değeri 0 sayılır.', '<b>No price for 16 Sep.</b> Enter the unit price on 16 Sep 2026 from your statement below; until then the value on 16 Sep counts as 0.')}</div>` : ''}
        ${pos.unitsUnknown ? `<div class="warnbox">${T("<b>16.09'daki adet eksik.</b> Bu fonda yalnızca tutarla girilen işlem var. 16.09 değerini hesaplamak için o gün elinde kalan toplam adedi aşağıya gir.", '<b>Units on 16 Sep missing.</b> This fund has trades entered with an amount only. To work out the value on 16 Sep, enter the total units you held that day below.')}</div>` : ''}
        <div class="box"><div class="kv">
          <span>${T('16.09 fiyatı', 'Price on 16 Sep')}<small>${esc(priceSrc)}</small></span><span class="v">${pos.priceUsed > 0 ? plain.format(pos.priceUsed) : '–'}</span>
          <span>${T("16.09'da kalan adet", 'Units held on 16 Sep')}</span><span class="v">${pos.unitsUnknown ? '–' : plain.format(pos.remainingUnits)}</span>
          <span>${T('16.09.2026 değeri', 'Value on 16 Sep 2026')}</span><span class="v">${tl(pos.value1609)}</span>
          <span class="sep"></span>
          <span>${T('Net yatırım', 'Net investment')}</span><span class="v">${tl(pos.netInvestment)}</span>
          ${Math.abs(pos.netInvestment - pos.netInvestmentNetted) > 0.005 ? `<span class="muted">${T('Çaprazlama yapılırsa', 'If netted across brokerages')}</span><span class="v muted">${tl(pos.netInvestmentNetted)}</span>` : ''}
          <span>${T('Alınan ödemeler', 'Payments received')}</span><span class="v">${tl(pos.paymentsReceived)}</span>
          ${pos.expectedPayment ? `<span>${T('Beklenen ödeme', 'Expected payment')}</span><span class="v">${tl(pos.expectedPayment)}</span>` : ''}
          <span class="sep"></span>
          <span>${T('Kalan (16.09 değerine göre)', 'Remaining (by value on 16 Sep)')}</span><span class="v">${tl(pos.remainingClaim1609)}</span>
          <span>${T('Kalan (net yatırıma göre)', 'Remaining (by net investment)')}</span><span class="v">${tl(pos.remainingClaimNet)}</span>
          ${pos.unitsUnknown ? '' : `<span>${T('Kâr / zarar', 'Profit / loss')}</span><span class="v ${pos.profitLoss < 0 ? 'neg' : 'pos'}">${tl(pos.profitLoss)}</span>`}
        </div></div>
        ${pos.hasMultipleBrokers ? `<h3>${T('Aracı kurumlara göre', 'By brokerage')}</h3><div class="table-wrap"><table class="mini"><thead><tr><th>${T('Kurum', 'Brokerage')}</th><th class="n">${T('Net yatırım', 'Net investment')}</th><th class="n">${T('Gelen ödeme', 'Payments received')}</th></tr></thead><tbody>
          ${pos.parts.map(b => `<tr><td>${esc(b.name || T('belirtilmemiş', 'not specified'))}</td><td class="n">${tl(b.amountBought - b.amountSold)}${b.amountBought - b.amountSold < 0 ? ` <span class="tag warn">${T('0 sayılır', 'counts as 0')}</span>` : ''}</td><td class="n">${tl(b.paymentsReceived)}</td></tr>`).join('')}
          ${pos.unassignedPayments ? `<tr><td>${T('Kurumu eşleşmeyen ödeme', 'Payment with no matching brokerage')}</td><td></td><td class="n">${tl(pos.unassignedPayments)}</td></tr>` : ''}
          </tbody></table></div>` : ''}
        <h2>${T('İşlemler', 'Trades')} (${trades.length})</h2>
        ${trades.length ? `<ul class="list">${trades.map(t => `<li><a class="it" href="#ekle/islem/${esc(t.id)}">
          <span class="l"><b>${sideTag(t.side)} ${showDay(dayOf(t.date))}</b><small>${tradeLine(t)}${t.broker ? ' · ' + esc(t.broker) : ''}${t.note ? ' · ' + esc(t.note) : ''}</small></span><span class="chev">›</span></a></li>`).join('')}</ul>` : `<p class="muted">${T('İşlem yok.', 'No trades.')}</p>`}
        <div class="actions"><a class="btn ghost small" href="#ekle?tur=islem&fon=${encodeURIComponent(code)}">${T('İşlem ekle', 'Add a trade')}</a></div>
        <h2>${T('Ödemeler', 'Payments')} (${pays.length})</h2>
        ${pays.length ? `<ul class="list">${pays.map(x => `<li><a class="it" href="#ekle/odeme/${esc(x.id)}">
          <span class="l"><b>${showDay(dayOf(x.date))} · ${esc(kindLabel(x.kind))}</b><small>${x.broker ? esc(x.broker) : T('aracı kurum belirtilmemiş', 'brokerage not specified')}${x.note ? ' · ' + esc(x.note) : ''}</small></span><span class="r">${tl(x.amount)}</span></a></li>`).join('')}</ul>` : `<p class="muted">${T('Ödeme yok.', 'No payments.')}</p>`}
        <div class="actions"><a class="btn ghost small" href="#ekle?tur=odeme&fon=${encodeURIComponent(code)}">${T('Ödeme ekle', 'Add a payment')}</a></div>
        <h2>${T('Bu fon için bilgilerin', 'Your details for this fund')}</h2>
        <form class="box form" id="ovForm">
          <div class="two">
            <div class="f"><label for="ovPrice">${T('Ekstrendeki 16.09 fiyatı', '16 Sep price on your statement')}</label><input id="ovPrice" inputmode="decimal" placeholder="${ref != null ? esc(numOut(ref)) : T('yok', 'none')}" value="${esc(numOut(ov.userPrice))}"></div>
            <div class="f"><label for="ovUnits">${T("16.09'daki toplam adet", 'Total units on 16 Sep')}</label><input id="ovUnits" inputmode="decimal" placeholder="${esc(numOut(pos.tradedRemainingUnits))}" value="${esc(numOut(ov.units1609))}"></div>
          </div>
          <div class="f"><label for="ovExp">${T('Beklenen ödeme (TL)', 'Expected payment (TL)')}</label><input id="ovExp" inputmode="decimal" placeholder="0" value="${esc(numOut(ov.expectedPayment))}"><div class="hint">${T('Henüz gelmemiş ama tasfiyeden beklenen tutar. Kalan alacaktan düşülür.', 'An amount expected from the liquidation that hasn\'t arrived yet. It is deducted from the remaining claim.')}</div></div>
          <div class="f"><label for="ovNote">${T('Not', 'Note')}</label><textarea id="ovNote" maxlength="2000">${esc(ov.note || '')}</textarea></div>
          <div class="hint">${T('Boş bırakılan alan kullanılmaz: fiyat boşsa listedeki fiyat, adet boşsa işlemlerden hesaplanan adet geçerlidir.', 'Empty fields aren\'t used: with no price, the list price applies; with no units, the units worked out from your trades apply.')}</div>
          <button class="btn primary" type="submit">${T('Kaydet', 'Save')}</button>
        </form>
        ${f.note || f.valuation ? `<div class="box small">${f.note ? `<p>${esc(fundNote(f.note))}</p>` : ''}${f.valuation ? `<p class="muted">${T('Son tasfiye değerlemesi', 'Latest liquidation valuation')}: ${plain.format(f.valuation)}${f.valuationDate ? ' (' + showDay(f.valuationDate) + ')' : ''}. ${T('Bilgi amaçlı; hesapta kullanılmaz.', 'For information only; not used in the calculation.')}</p>` : ''}${f.source ? `<p><a href="${esc(f.source)}" rel="noopener noreferrer" target="_blank">${T('Kaynak', 'Source')}</a></p>` : ''}</div>` : ''}
        <div class="actions" style="margin-top:22px"><button class="btn ghost" type="button" id="rmFund" style="color:#b23a2e">${T('Bu fonu defterden kaldır', 'Remove this fund from the ledger')}</button></div>`;
    },
    bind(r) {
      const code = r.parts[1];
      const form = $('#ovForm');
      if (form) form.onsubmit = async e => {
        e.preventDefault();
        const vals = { userPrice: $('#ovPrice').value, units1609: $('#ovUnits').value, expectedPayment: $('#ovExp').value };
        const ov = {};
        for (const [k, v] of Object.entries(vals)) {
          if (!v.trim()) continue;
          const n = numIn(v);
          if (n == null || n < 0) { await dialog({ title: T('Sayı okunamadı', 'Couldn\'t read the number'), body: esc(v) + T(' bir sayı değil.', ' is not a number.') }); return; }
          if (k === 'userPrice' && n === 0) continue;
          ov[k] = n;
        }
        const note = $('#ovNote').value.trim();
        if (note) ov.note = note;
        await commit(l => {
          const p = l.profiles.find(x => x.id === l.activeProfileID);
          const old = p.overrides[code] || {};
          const merged = Object.assign({}, old); ['userPrice', 'units1609', 'expectedPayment', 'note'].forEach(k => delete merged[k]);
          Object.assign(merged, ov);
          if (Object.keys(merged).length) p.overrides[code] = merged; else delete p.overrides[code];
        }, { toast: T(code + ' bilgileri kaydedildi.', code + ' details saved.') });
      };
      const rm = $('#rmFund');
      if (rm) rm.onclick = async () => {
        const p = profile();
        const nt = p.trades.filter(t => t.fundCode === code).length, np = p.payments.filter(t => t.fundCode === code).length;
        const ok = await dialog({ title: T(code + ' defterden kaldırılsın mı?', `Remove ${code} from the ledger?`), body: T(`${nt} işlem, ${np} ödeme ve bu fon için girdiğin bilgiler silinir. Hemen ardından "Geri al" ile vazgeçebilirsin.`, `${records(nt, np)} and the details you entered for this fund will be deleted. You can change your mind right after with "Undo".`), ok: T('Kaldır', 'Remove'), cancel: T('Vazgeç', 'Cancel'), danger: true });
        if (!ok) return;
        await commit(l => {
          const q = l.profiles.find(x => x.id === l.activeProfileID);
          q.trades = q.trades.filter(t => t.fundCode !== code); q.payments = q.payments.filter(t => t.fundCode !== code); delete q.overrides[code];
        }, { toast: T(code + ' kaldırıldı.', code + ' removed.'), go: '#fonlar' });
      };
    },
  };

  // ---------- Kayıt ekleme / düzenleme ----------
  function fundOptions() {
    return `<datalist id="fonListe">${funds().map(f => `<option value="${esc(f.code)}">${esc(f.name || '')}</option>`).join('')}</datalist>`;
  }
  function brokerOptions() {
    const set = new Set();
    ledger.profiles.forEach(p => p.trades.concat(p.payments).forEach(t => { const b = H.brokerClean(t.broker); if (b) set.add(b); }));
    return `<datalist id="kurumListe">${[...set].sort((a, b) => a.localeCompare(b, 'tr')).map(b => `<option value="${esc(b)}">`).join('')}</datalist>`;
  }
  VIEWS.ekle = {
    html(r) {
      const p = profile();
      const editKind = r.parts[1], editId = r.parts[2];
      let kind = editKind === 'odeme' || r.query.tur === 'odeme' ? 'odeme' : 'islem';
      let rec = null;
      if (editId) {
        rec = (kind === 'odeme' ? p.payments : p.trades).find(x => x.id === editId);
        if (!rec) return `<p>${T('Kayıt bulunamadı (başka bir kişinin defterinde olabilir).', 'Record not found (it may be in another person\'s ledger).')}</p><a href="#ozet">${T('Özet', 'Summary')}</a>`;
      }
      const st = this.state = { kind, rec, side: rec ? rec.side : H.BUY, mode: rec && H.isAmountOnly(rec) ? 'tutar' : 'adet' };
      const code = rec ? rec.fundCode : (r.query.fon || '');
      const day = rec ? dayOf(rec.date) : todayDay();
      const title = rec ? (kind === 'odeme' ? T('Ödemeyi düzenle', 'Edit payment') : T('İşlemi düzenle', 'Edit trade')) : T('Yeni kayıt', 'New record');
      return `<h1>${title}</h1>
        ${rec ? '' : `<div class="seg2" role="group" aria-label="${T('Kayıt türü', 'Record type')}"><button type="button" data-kind="islem" aria-pressed="${kind === 'islem'}">${T('Alış / satış', 'Buy / sell')}</button><button type="button" data-kind="odeme" aria-pressed="${kind === 'odeme'}">${T('Tasfiye ödemesi', 'Liquidation payment')}</button></div>`}
        <form class="form" id="recForm" style="margin-top:14px" novalidate>
          ${fundOptions()}${brokerOptions()}
          <div class="two">
            <div class="f"><label for="fCode">${T('Fon kodu', 'Fund code')}</label><input id="fCode" list="fonListe" autocomplete="off" autocapitalize="characters" placeholder="${T('ör. TLY', 'e.g. TLY')}" value="${esc(code)}" required><div class="hint" id="fName"></div></div>
            <div class="f"><label for="fDate">${T('Tarih', 'Date')}</label><input id="fDate" type="date" value="${esc(day)}" required></div>
          </div>
          <div id="tradeFields" ${kind === 'islem' ? '' : 'hidden'}>
            <div class="form">
              <div class="seg2" role="group" aria-label="${T('İşlem', 'Trade')}"><button type="button" data-side="${H.BUY}" aria-pressed="${st.side === H.BUY}">${T('Alış', 'Buy')}</button><button type="button" data-side="${H.SELL}" aria-pressed="${st.side === H.SELL}">${T('Satış', 'Sell')}</button></div>
              <div class="seg2" role="group" aria-label="${T('Giriş biçimi', 'Entry method')}"><button type="button" data-mode="adet" aria-pressed="${st.mode === 'adet'}">${T('Adet ve fiyatla', 'With units and price')}</button><button type="button" data-mode="tutar" aria-pressed="${st.mode === 'tutar'}">${T('Yalnızca tutarla', 'Amount only')}</button></div>
              <div class="two" id="unitFields" ${st.mode === 'adet' ? '' : 'hidden'}>
                <div class="f"><label for="fUnits">${T('Adet', 'Units')}</label><input id="fUnits" inputmode="decimal" value="${rec && !H.isAmountOnly(rec) ? esc(numOut(rec.units)) : ''}"></div>
                <div class="f"><label for="fPrice">${T('Birim fiyat (TL)', 'Unit price (TL)')}</label><input id="fPrice" inputmode="decimal" value="${rec && !H.isAmountOnly(rec) ? esc(numOut(rec.unitPrice)) : ''}"></div>
              </div>
              <div class="f" id="amtField" ${st.mode === 'tutar' ? '' : 'hidden'}><label for="fAmt">${T('Tutar (TL)', 'Amount (TL)')}</label><input id="fAmt" inputmode="decimal" value="${rec && H.isAmountOnly(rec) ? esc(numOut(rec.enteredAmount)) : ''}"><div class="hint">${T("Adet ve fiyatı bilmiyorsan: net yatırım için yeter; 16.09 değeri için fon sayfasından 16.09'daki adedi gir.", "If you don't know the units and price: this is enough for the net investment; for the value on 16 Sep, enter the units held on 16 Sep on the fund page.")}</div></div>
              <div class="okbox" id="calcOut" hidden></div>
            </div>
          </div>
          <div id="payFields" ${kind === 'odeme' ? '' : 'hidden'} class="form">
            <div class="two">
              <div class="f"><label for="pAmt">${T('Tutar (TL)', 'Amount (TL)')}</label><input id="pAmt" inputmode="decimal" value="${rec && kind === 'odeme' ? esc(numOut(rec.amount)) : ''}"></div>
              <div class="f"><label for="pKind">${T('Tür', 'Type')}</label><select id="pKind">${['Ara ödeme', 'Nihai ödeme', 'Diğer'].map(k => `<option value="${k}"${(rec && rec.kind || 'Ara ödeme') === k ? ' selected' : ''}>${kindLabel(k)}</option>`).join('')}${rec && rec.kind && !['Ara ödeme', 'Nihai ödeme', 'Diğer'].includes(rec.kind) ? `<option value="${esc(rec.kind)}" selected>${esc(kindLabel(rec.kind))}</option>` : ''}</select></div>
            </div>
            <div class="hint">${T('Ödemeler net yatırımı değiştirmez; kalan alacaktan düşülür. Aracı kurumu yazarsan ödeme o kurumdaki alacaktan düşülür; boş bırakırsan fonun toplamından.', 'Payments don\'t change the net investment; they are deducted from the remaining claim. If you enter a brokerage, the payment is deducted from the claim at that brokerage; if you leave it empty, from the fund\'s total.')}</div>
          </div>
          <div class="f"><label for="fBroker">${T('Aracı kurum (isteğe bağlı)', 'Brokerage (optional)')}</label><input id="fBroker" list="kurumListe" autocomplete="off" value="${esc(rec && rec.broker || '')}"></div>
          <div class="f"><label for="fNote">${T('Not (isteğe bağlı)', 'Note (optional)')}</label><input id="fNote" autocomplete="off" maxlength="500" value="${esc(rec && rec.note || '')}"></div>
          <div class="warnbox" id="formErr" hidden></div>
          <div class="actions"><button class="btn primary big" type="submit">${T('Kaydet', 'Save')}</button></div>
          ${rec ? `<div class="actions"><button class="btn ghost" type="button" id="delRec" style="color:#b23a2e">${kind === 'odeme' ? T('Ödemeyi sil', 'Delete payment') : T('İşlemi sil', 'Delete trade')}</button></div>` : ''}
        </form>
        ${rec ? '' : `<div class="box" style="margin-top:22px"><b>${T('Dosyan mı var?', 'Have a file?')}</b><p class="muted small">${T('Excel, CSV ya da aracı kurum PDF ekstrelerini tek seferde içe aktar.', 'Import Excel, CSV or brokerage PDF statements in one go.')}</p><a class="btn ghost small" href="#aktar">${T('Dosyadan içe aktar', 'Import from a file')}</a></div>`}`;
    },
    bind() {
      const st = this.state;
      if (!st) return;
      const setPressed = (sel, attr, v) => $$(sel).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[attr] === v)));
      $$('[data-kind]').forEach(b => b.onclick = () => { st.kind = b.dataset.kind; setPressed('[data-kind]', 'kind', st.kind); $('#tradeFields').hidden = st.kind !== 'islem'; $('#payFields').hidden = st.kind !== 'odeme'; });
      $$('[data-side]').forEach(b => b.onclick = () => { st.side = b.dataset.side; setPressed('[data-side]', 'side', st.side); });
      $$('[data-mode]').forEach(b => b.onclick = () => { st.mode = b.dataset.mode; setPressed('[data-mode]', 'mode', st.mode); $('#unitFields').hidden = st.mode !== 'adet'; $('#amtField').hidden = st.mode !== 'tutar'; calc(); });
      const showName = () => {
        const c = IA.resolveFundCode($('#fCode').value, codeSet());
        const f = c && fundBy(c);
        $('#fName').textContent = f ? (f.name || c) : c ? T('Listede yok; kendi fonun olarak eklenir.', 'Not on the list; it will be added as your own fund.') : '';
      };
      const calc = () => {
        const u = numIn($('#fUnits').value), pr = numIn($('#fPrice').value), out = $('#calcOut');
        out.hidden = !(st.mode === 'adet' && u > 0 && pr > 0);
        if (!out.hidden) out.textContent = T('Tutar: ', 'Amount: ') + tl(u * pr);
      };
      $('#fCode').oninput = showName; showName();
      $('#fUnits').oninput = calc; $('#fPrice').oninput = calc; calc();
      const err = msg => { const e = $('#formErr'); e.hidden = !msg; e.innerHTML = msg || ''; if (msg) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
      $('#recForm').onsubmit = async e => {
        e.preventDefault();
        const code = IA.resolveFundCode($('#fCode').value, codeSet());
        const day = $('#fDate').value;
        if (!code) return err(T('Fon kodunu yaz (ör. TLY).', 'Enter the fund code (e.g. TLY).'));
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return err(T('Tarihi seç.', 'Choose the date.'));
        const broker = H.brokerClean($('#fBroker').value), note = $('#fNote').value.trim() || null;
        const base = st.rec ? clone(st.rec) : { id: D.uuid() };
        base.date = st.rec && dayOf(st.rec.date) === day ? st.rec.date : H.dayISO(day);
        base.fundCode = code;
        if (broker) base.broker = broker; else delete base.broker;
        if (note) base.note = note; else delete base.note;
        let rec;
        if (st.kind === 'islem') {
          rec = base; rec.side = st.side;
          if (st.mode === 'adet') {
            const u = numIn($('#fUnits').value), pr = numIn($('#fPrice').value);
            if (!(u > 0) || !(pr > 0)) return err(T('Adet ve birim fiyatı yaz (sıfırdan büyük).', 'Enter the units and unit price (greater than zero).'));
            rec.units = u; rec.unitPrice = pr; delete rec.enteredAmount;
          } else {
            const a = numIn($('#fAmt').value);
            if (!(a > 0)) return err(T('Tutarı yaz (sıfırdan büyük).', 'Enter the amount (greater than zero).'));
            rec.units = 0; rec.unitPrice = 0; rec.enteredAmount = a;
          }
          delete rec.amount; delete rec.kind;
        } else {
          const a = numIn($('#pAmt').value);
          if (!(a > 0)) return err(T('Ödeme tutarını yaz (sıfırdan büyük).', 'Enter the payment amount (greater than zero).'));
          rec = base; rec.amount = a; rec.kind = $('#pKind').value;
          ['side', 'units', 'unitPrice', 'enteredAmount'].forEach(k => delete rec[k]);
        }
        if (st.kind === 'islem' && day > H.REFERENCE_DAY) {
          const ok = await dialog({ title: T('16.09.2026\'dan sonraki tarih', 'A date after 16 Sep 2026'), body: T('Tasfiye kararından sonra alım-satım normalde olmaz. Tasfiyeden gelen bir paraysa "Tasfiye ödemesi" olarak gir. Yine de işlem olarak kaydedilsin mi?', 'Buying and selling normally doesn\'t happen after the liquidation decision. If this is money from the liquidation, enter it as a "Liquidation payment". Save it as a trade anyway?'), ok: T('Kaydet', 'Save'), cancel: T('Vazgeç', 'Cancel') });
          if (!ok) return;
        }
        const isNew = !st.rec;
        await commit(l => {
          const p = l.profiles.find(x => x.id === l.activeProfileID);
          if (!l.customFunds.some(f => f.code === code) && !catalog.funds.some(f => f.code === code)) l.customFunds.push({ code });
          const arr = st.kind === 'islem' ? p.trades : p.payments;
          if (st.rec && st.rec.fundCode !== undefined) {
            // Tür değişmediyse yerinde güncelle.
            const i = arr.findIndex(x => x.id === rec.id);
            if (i >= 0) { arr[i] = rec; return; }
          }
          arr.push(rec);
        }, { toast: isNew ? (st.kind === 'islem' ? T('İşlem kaydedildi.', 'Trade saved.') : T('Ödeme kaydedildi.', 'Payment saved.')) : T('Değişiklik kaydedildi.', 'Change saved.'), go: '#fon/' + encodeURIComponent(code) });
      };
      const del = $('#delRec');
      if (del) del.onclick = async () => {
        const id = st.rec.id, code = st.rec.fundCode;
        await commit(l => {
          const p = l.profiles.find(x => x.id === l.activeProfileID);
          p.trades = p.trades.filter(x => x.id !== id); p.payments = p.payments.filter(x => x.id !== id);
        }, { toast: st.kind === 'islem' ? T('İşlem silindi.', 'Trade deleted.') : T('Ödeme silindi.', 'Payment deleted.'), go: '#fon/' + encodeURIComponent(code) });
      };
    },
  };

  // ---------- İçe aktarma ----------
  const imp = { sheets: null, file: '', v13: null, pdf: null, idx: 0, h: 0, map: {}, kind: 'trades', msg: '' };
  function targetHTML() {
    return `<div class="box form"><div class="f"><label for="tgt">${T('Kimin defterine?', 'Into whose ledger?')}</label><select id="tgt">
      ${ledger.profiles.map(p => `<option value="${esc(p.id)}"${p.id === ledger.activeProfileID ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="__new">${T('Yeni kişi…', 'New person…')}</option></select></div>
      <div class="f" id="tgtNameWrap" hidden><label for="tgtName">${T('Yeni kişinin adı', 'New person\'s name')}</label><input id="tgtName" placeholder="${T('ör. Annem', 'e.g. Mum')}" maxlength="60"></div>
      <div class="f"><label for="tgtBroker">${T('Aracı kurum (isteğe bağlı)', 'Brokerage (optional)')}</label><input id="tgtBroker" list="kurumListe" autocomplete="off"><div class="hint">${T('Dosya tek bir aracı kurumun ekstresiyse yaz; aracı kurumu belirtilmemiş tüm kayıtlara eklenir.', 'If the file is a statement from a single brokerage, enter it; it is added to all records with no brokerage.')}</div></div>
      ${brokerOptions()}</div>`;
  }
  function bindTarget() {
    const t = $('#tgt'); if (!t) return;
    t.onchange = () => { $('#tgtNameWrap').hidden = t.value !== '__new'; };
  }
  // Hedef kişiyi döndürür (yeniyse defterde oluşturur). Ad eksikse null.
  function resolveTarget(l) {
    const v = $('#tgt').value;
    if (v === '__new') {
      const name = $('#tgtName').value.trim();
      if (!name) return null;
      const p = D.newProfile(name, l.profiles.length % COLORS.length);
      l.profiles.push(p); return p;
    }
    return l.profiles.find(p => p.id === v) || l.profiles[0];
  }
  const tagBroker = (list, b) => b ? list.map(x => (x.broker ? x : Object.assign({}, x, { broker: b }))) : list;
  const toTrade = t => {
    const o = { id: D.uuid(), date: H.dayISO(t.day), fundCode: t.code, side: t.side === 'sell' ? H.SELL : H.BUY };
    if (t.amount != null && t.units == null) { o.units = 0; o.unitPrice = 0; o.enteredAmount = t.amount; } else { o.units = t.units; o.unitPrice = t.price; }
    if (t.note) o.note = t.note; const b = H.brokerClean(t.broker); if (b) o.broker = b;
    return o;
  };
  const toPayment = x => {
    const o = { id: D.uuid(), date: H.dayISO(x.day), fundCode: x.code, amount: x.amount };
    if (x.kind) o.kind = x.kind; if (x.note) o.note = x.note; const b = H.brokerClean(x.broker); if (b) o.broker = b;
    return o;
  };
  // GenericImporter.removingDuplicates
  function newTradesOnly(list, existing) {
    return list.filter(n => !existing.some(e => e.fundCode === n.fundCode && e.side === n.side && dayOf(e.date) === dayOf(n.date)
      && Math.abs(e.units - n.units) < 1e-6
      && (Math.abs(e.unitPrice - n.unitPrice) < 1e-6 || Math.abs(H.amountOf(e) - H.amountOf(n)) <= Math.max(0.02, H.amountOf(n) * 0.005))
      && H.brokerCompatible(e.broker, n.broker)));
  }
  function newPaymentsOnly(list, existing) {
    return list.filter(n => !existing.some(e => e.fundCode === n.fundCode && dayOf(e.date) === dayOf(n.date) && Math.abs(e.amount - n.amount) < 0.005 && H.brokerCompatible(e.broker, n.broker)));
  }

  VIEWS.aktar = {
    html() {
      let body = '';
      if (imp.v13) body = v13HTML();
      else if (imp.pdf) body = pdfHTML();
      else if (imp.sheets) body = genericHTML();
      return `<p><a href="#ekle">‹ ${T('Kayıt ekle', 'Add a record')}</a></p><h1>${T('Dosyadan içe aktar', 'Import from a file')}</h1>
        <label class="drop small" for="impFile">
          <span class="drop-title">${T('Excel, CSV ya da PDF ekstre seç', 'Choose an Excel, CSV or PDF statement')}</span>
          <span class="muted small">${T("Fon Mağduru Hesap Defteri (v1.x) Excel'i, aracı kurum dökümü ya da PDF ekstreler (birden çok PDF birlikte seçilebilir). Dosya bu cihazdan çıkmaz.", 'The Fon Mağduru Hesap Defteri (v1.x) Excel file, a brokerage export or PDF statements (you can choose several PDFs together). The file doesn\'t leave this device.')}</span>
          <input type="file" id="impFile" multiple accept=".xlsx,.xlsm,.csv,.txt,.tsv,.pdf,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
        </label>
        <p class="small muted tip-oneri">${T('<b>En kesin sonuç için küçük bir öneri:</b> İşlemlerini bir kereliğine <a href="#ekle">elle girmek</a> en doğru yoldur. Pek çok kurumun ekstresini tanıyoruz, ama her kurumun düzeni farklı; ara sıra bir satır eksik ya da yanlış okunabilir. Dosyadan aktarırsan sonucu bir kez ekstrenle karşılaştırman yeterli.', '<b>A small tip for the most accurate result:</b> <a href="#ekle">entering your trades by hand</a> once is the most reliable way. We recognise many brokerages\' statements, but every layout is different, and now and then a row may be missed or misread. If you import from a file, just compare the result with your statement once.')}</p>
        <div id="impMsg" class="small" style="margin:10px 0">${imp.msg}</div>
        ${body}`;
    },
    bind() {
      $('#impFile').onchange = e => openImport([...e.target.files]);
      bindTarget();
      if (imp.v13) bindV13(); else if (imp.pdf) bindPDF(); else if (imp.sheets) bindGeneric();
    },
  };
  function resetImport() { Object.assign(imp, { sheets: null, file: '', v13: null, pdf: null, idx: 0, h: 0, map: {}, kind: 'trades', msg: '' }); }
  async function openImport(files) {
    resetImport();
    if (!files.length) { render(); return; }
    const setMsg = m => { imp.msg = m; const el = $('#impMsg'); if (el) el.innerHTML = m; };
    try {
      const pdfs = files.filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
      if (files.length > 1 && pdfs.length !== files.length) throw new Error(T('Birden fazla dosya yalnızca PDF ekstreler için seçilebilir. Excel ya da CSV için tek dosya seç.', 'You can choose several files only for PDF statements. For Excel or CSV, choose a single file.'));
      if (pdfs.length > 24) throw new Error(T('Tek seferde en fazla 24 PDF seçebilirsin.', 'You can choose up to 24 PDFs at once.'));
      if (files.length === 1) {
        setMsg(T(`${esc(files[0].name)} okunuyor…`, `Reading ${esc(files[0].name)}…`));
        const r = await IA.readFile(files[0]);
        imp.file = files[0].name;
        if (r.kind === 'sheets') {
          const v = IA.v13(r.sheets, codeSet(), H.defaultParameters());
          if (v) { imp.v13 = v; setMsg(T(`<span class="okline">Fon Mağduru Hesap Defteri biçimi tanındı.</span> ${esc(files[0].name)} okundu; dosya bu cihazdan çıkmadı.`, `<span class="okline">Fon Mağduru Hesap Defteri format recognised.</span> ${esc(files[0].name)} was read; the file didn't leave this device.`)); render(); return; }
          imp.sheets = r.sheets;
          const codes = codeSet();
          let best = { i: 0, n: -1 };
          r.sheets.forEach((s, i) => { const h = IA.headerRow(s.rows); const m = IA.guess(s.rows, h, 'trades'); const n = IA.parseRecords(s.rows, h, m, 'trades', codes).trades.length; if (n > best.n) best = { i, n }; });
          selectSheet(best.i);
          setMsg(T(`<b>${esc(files[0].name)}</b> okundu; dosya bu cihazdan çıkmadı. Sütunları kontrol et.`, `<b>${esc(files[0].name)}</b> was read; the file didn't leave this device. Check the columns.`));
          render(); return;
        }
        const list = [{ name: files[0].name, buf: r.buf }];
        return openPDFs(list, setMsg);
      }
      const list = [];
      for (const f of pdfs) { if (f.size > IA.MAX_FILE) throw new Error(T(`${f.name} çok büyük (en fazla 15 MB).`, `${f.name} is too large (15 MB at most).`)); list.push({ name: f.name, buf: await f.arrayBuffer() }); }
      return openPDFs(list, setMsg);
    } catch (e) {
      resetImport(); setMsg(`<span class="warnline">${esc(e.message || T('Dosya okunamadı.', 'Couldn\'t read the file.'))}</span>`); render();
    }
  }
  async function openPDFs(list, setMsg) {
    // Aracı kurumu boş eski kayıtların fonları: tahmin edilen kurum (Tera) bunlara yazılmaz, hesap bölünmesin.
    const unlabeled = new Set(profile().trades.filter(t => !H.brokerClean(t.broker)).map(t => t.fundCode));
    const r = await IA.readPDFs(list, pdfFunds(), (k, name) => setMsg(`${list.length > 1 ? `${k + 1}/${list.length} · ` : ''}` + T(`${esc(name)} okunuyor… (ilk PDF'te okuyucu birkaç saniyede yüklenir)`, `Reading ${esc(name)}… (the reader takes a few seconds to load for the first PDF)`)), unlabeled);
    imp.pdf = { rows: r.trades.map(t => Object.assign(t, { on: !!(t.code && t.side) })), info: r, names: list.map(x => x.name) };
    const what = list.length > 1 ? list.length + T(' ekstre', ' statements') : '<b>' + esc(list[0].name) + '</b>';
    const extra = r.brokers.size ? ', ' + esc([...r.brokers].join(', ')) : '';
    const bits = [T(`${what} okundu (${r.pages} sayfa${extra}). Dosya bu cihazdan çıkmadı.`, `${what} read (${r.pages} ${r.pages === 1 ? 'page' : 'pages'}${extra}). The file didn't leave this device.`)];
    bits.push(r.trades.length ? T(`Tasfiyedeki fonlarda <b>${r.trades.length}</b> işlem bulundu; ekstrenle karşılaştır.`, `<b>${r.trades.length}</b> ${r.trades.length === 1 ? 'trade' : 'trades'} found in funds under liquidation; compare with your statement.`) : T('Tasfiyedeki fonlarda işlem bulunamadı.', 'No trades found in funds under liquidation.'));
    if (r.dup) bits.push(T(`Birden fazla ekstrede geçen ${r.dup} işlem bir kez sayıldı.`, `${r.dup} ${r.dup === 1 ? 'trade' : 'trades'} appearing in more than one statement counted once.`));
    if (r.others.size) bits.push(T(`Listede olmayan ${r.others.size} kıymet (ör. ${esc([...r.others].slice(0, 4).join(', '))}) alınmadı.`, `${r.others.size} ${r.others.size === 1 ? 'security' : 'securities'} not on the list (e.g. ${esc([...r.others].slice(0, 4).join(', '))}) not imported.`));
    if (r.unread) bits.push(T(`${r.unread} satır işleme çevrilemedi (virman, masraf, bakiye gibi).`, `${r.unread} ${r.unread === 1 ? 'row' : 'rows'} couldn't be turned into trades (such as transfers, fees or balances).`));
    if (r.tax) bits.push(T(`${r.tax} stopaj (vergi) satırı işlem sayılmadı.`, `${r.tax} withholding tax (stopaj) ${r.tax === 1 ? 'row' : 'rows'} not counted as trades.`));
    if (r.blocked) bits.push(T(`<b>${r.blocked} PBLK satış</b> alınmadı: MKK'da gerçekleşmemiş olabilir; gerçekleştiyse elle ekle.`, `<b>${r.blocked} PBLK ${r.blocked === 1 ? 'sale' : 'sales'}</b> not imported: it may not have gone through at MKK; if it did, add it by hand.`));
    if (r.notDone) bits.push(T(`${r.notDone} iptal edilmiş ya da bekleyen emir işlem sayılmadı.`, `${r.notDone} cancelled or pending ${r.notDone === 1 ? 'order' : 'orders'} not counted as trades.`));
    if (r.trades.some(t => t.side === 'sell')) bits.push(T('Satışları MKK kaydınla karşılaştır; ekstrede görünen bir satış gerçekleşmemiş olabilir.', 'Compare sales with your MKK record; a sale shown on the statement may not have gone through.'));
    imp.msg = bits.join(' ');
    render();
  }

  // Hesap defteri (v1.x) Excel'i
  function v13HTML() {
    const v = imp.v13;
    const nPrice = Object.values(v.overrides).filter(o => o.userPrice != null).length;
    return `<div class="box"><div class="kv">
        <span>${T('İşlem', 'Trades')}</span><span class="v">${v.trades.length}</span><span>${T('Ödeme', 'Payments')}</span><span class="v">${v.payments.length}</span>
        <span>${T('Kendi fiyatın girilmiş fon', 'Funds with your own price')}</span><span class="v">${nPrice}</span>
        ${v.customFunds.length ? `<span>${T('Listeye eklenecek fon', 'Funds to add to the list')}</span><span class="v">${v.customFunds.length}</span>` : ''}
        ${v.skippedSampleRows ? `<span class="muted">${T('Atlanan örnek satır', 'Sample rows skipped')}</span><span class="v muted">${v.skippedSampleRows}</span>` : ''}
      </div></div>
      ${v.warnings.length ? `<div class="warnbox"><b>${T('Uyarılar', 'Warnings')}</b><ul>${v.warnings.slice(0, 30).map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
      ${targetHTML()}
      ${v.parameters ? `<label class="check box"><input type="checkbox" id="impParams" checked><span>${T('Parametreleri de al', 'Also import the parameters')}<br><small class="muted">${T("Kur, faiz, senaryo, masraf ve dava hesabı esası Excel'deki gibi olur.", 'Exchange rate, interest, scenario, costs and the lawsuit calculation basis will be as in the Excel file.')}</small></span></label>` : ''}
      ${v.trades.length || v.payments.length ? `<div class="warnbox" id="replaceNote" hidden></div><div class="actions"><button class="btn primary big" id="doV13">${T(`İçe aktar (${v.trades.length} işlem, ${v.payments.length} ödeme)`, `Import (${records(v.trades.length, v.payments.length).replace(' · ', ', ')})`)}</button></div>`
        : `<div class="okbox">${T('Bu dosyada işlem ya da ödeme yok (yalnızca örnek satırlar var). Defterindeki kayıtlar olduğu gibi kalır.', 'This file has no trades or payments (only sample rows). The records in your ledger stay as they are.')}</div>` + (v.parameters ? `<div class="actions"><button class="btn ghost" id="doParams">${T('Yalnızca parametreleri al', 'Import only the parameters')}</button></div>` : '')}`;
  }
  function bindV13() {
    const v = imp.v13;
    const note = () => {
      const t = $('#tgt').value, p = ledger.profiles.find(x => x.id === t), el = $('#replaceNote');
      if (!el) return;
      el.hidden = !(p && hasRecords(p));
      if (p) el.innerHTML = T(`<b>“${esc(p.name)}” içindeki mevcut ${p.trades.length} işlem, ${p.payments.length} ödeme ve fon notları, Excel'dekilerle değiştirilecek.</b> Diğer kişilerin defterlerine dokunulmaz. Önceki hâl otomatik kopya olarak saklanır.`, `<b>The ${records(p.trades.length, p.payments.length).replace(' · ', ', ')} and fund notes in “${esc(p.name)}” will be replaced with those in the Excel file.</b> Other people's ledgers aren't touched. The previous state is kept as an automatic copy.`);
    };
    $('#tgt').addEventListener('change', note); note();
    const go = async onlyParams => {
      const tgtVal = $('#tgt').value;
      if (tgtVal === '__new' && !$('#tgtName').value.trim()) { await dialog({ title: T('Yeni kişinin adını yaz.', 'Enter the new person\'s name.') }); return; }
      const existing = ledger.profiles.find(x => x.id === tgtVal);
      if (!onlyParams && existing && hasRecords(existing)) {
        const ok = await dialog({ title: T('Kayıtlar değiştirilsin mi?', 'Replace the records?'), body: T(`“${esc(existing.name)}” içindeki ${existing.trades.length} işlem ve ${existing.payments.length} ödeme silinip Excel'deki ${v.trades.length} işlem ve ${v.payments.length} ödeme alınacak.`, `The ${records(existing.trades.length, existing.payments.length).replace(' · ', ' and ')} in “${esc(existing.name)}” will be deleted and the ${records(v.trades.length, v.payments.length).replace(' · ', ' and ')} in the Excel file imported.`), ok: T('Değiştir', 'Replace'), cancel: T('Vazgeç', 'Cancel'), danger: true });
        if (!ok) return;
      }
      await D.snapshot(ledger, 'Excel içe aktarmadan önce');
      const broker = H.brokerClean($('#tgtBroker').value);
      const withParams = onlyParams || ($('#impParams') && $('#impParams').checked);
      let who = '';
      await commit(l => {
        const p = resolveTarget(l);
        who = p.name;
        if (!onlyParams) {
          p.trades = tagBroker(v.trades.map(toTrade), broker);
          p.payments = tagBroker(v.payments.map(toPayment), broker);
          p.overrides = clone(v.overrides);
          for (const f of v.customFunds) if (!l.customFunds.some(x => x.code === f.code)) l.customFunds.push(clone(f));
        }
        if (withParams && v.parameters) p.parameters = clone(v.parameters);
        l.activeProfileID = p.id;
      }, { toast: onlyParams ? T('Parametreler alındı. Kayıtlar değişmedi.', 'Parameters imported. Records unchanged.') : T(`${v.trades.length} işlem ve ${v.payments.length} ödeme alındı.`, `${records(v.trades.length, v.payments.length).replace(' · ', ' and ')} imported.`), go: '#ozet' });
      resetImport();
      void who;
    };
    const b = $('#doV13'); if (b) b.onclick = () => go(false);
    const bp = $('#doParams'); if (bp) bp.onclick = () => go(true);
  }

  // Genel tablo (aracı kurum dökümü, CSV)
  function selectSheet(i) {
    imp.idx = i;
    const rows = imp.sheets[i].rows;
    imp.h = IA.headerRow(rows);
    imp.kind = IA.guessKind(rows, imp.h, imp.sheets[i].name === 'CSV' ? imp.file : imp.sheets[i].name);
    imp.map = IA.guess(rows, imp.h, imp.kind);
  }
  function genericResult() {
    const rows = imp.sheets[imp.idx].rows;
    return IA.parseRecords(rows, imp.h, imp.map, imp.kind, codeSet());
  }
  function genericHTML() {
    const rows = imp.sheets[imp.idx].rows;
    const heads = rows[imp.h] || [];
    const ncol = rows.reduce((m, r) => Math.max(m, (r || []).length), 0);
    const letter = c => { let s = '', n = c + 1; while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
    const opt = sel => '<option value="">—</option>' + Array.from({ length: ncol }, (_, c) => {
      const h = IA.cellString(heads[c]);
      return `<option value="${c}"${sel === c ? ' selected' : ''}>${esc(letter(c) + (h ? ' – ' + h.slice(0, 32) : ''))}</option>`;
    }).join('');
    const res = genericResult();
    const miss = IA.missing(imp.map, imp.kind);
    const n = imp.kind === 'trades' ? res.trades.length : res.payments.length;
    return `<div class="box form">
      ${imp.sheets.length > 1 ? `<div class="f"><label for="gSheet">${T('Sayfa', 'Sheet')}</label><select id="gSheet">${imp.sheets.map((s, i) => `<option value="${i}"${i === imp.idx ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>` : ''}
      <div class="f"><span class="lbl">${T('Dosyadaki kayıtlar', 'Records in the file')}</span><div class="seg2"><button type="button" data-gk="trades" aria-pressed="${imp.kind === 'trades'}">${T('Alış / satış', 'Buy / sell')}</button><button type="button" data-gk="payments" aria-pressed="${imp.kind === 'payments'}">${T('Tasfiye ödemeleri', 'Liquidation payments')}</button></div></div>
      <div class="f"><label for="gHead">${T('Başlık satırı', 'Header row')}</label><select id="gHead">${rows.slice(0, 30).map((r, i) => `<option value="${i}"${i === imp.h ? ' selected' : ''}>${T(`${i + 1}. satır`, `Row ${i + 1}`)}: ${esc((r || []).filter(x => x != null).slice(0, 4).map(x => String(x).slice(0, 14)).join(' · '))}</option>`).join('')}</select></div>
      <div class="two">${IA.FIELDS[imp.kind].map(f => `<div class="f"><label for="gm_${f}">${esc(IA.LABELS[f])}${f === 'date' || f === 'code' ? ' *' : ''}</label><select id="gm_${f}" data-gf="${f}">${opt(imp.map[f])}</select></div>`).join('')}</div>
      <div class="hint">${T('Sütunlar başlıklara bakılarak tahmin edildi; yanlışsa buradan düzelt.', 'The columns were guessed from the headers; correct them here if they\'re wrong.')} ${imp.kind === 'trades' ? T('Tutar yoksa adet × birim fiyat kullanılır; yalnızca tutar varsa işlem tutarla kaydedilir. İşlem sütunu yoksa eksi tutar satış sayılır.', 'With no amount, units × unit price is used; with only an amount, the trade is saved with the amount. With no trade column, a negative amount counts as a sale.') : ''}</div>
    </div>
    ${miss.length ? `<div class="warnbox"><b>${T('Eksik sütun:', 'Missing column:')}</b> ${miss.map(f => esc(IA.LABELS[f])).join(', ')}</div>` : ''}
    ${res.blocked ? `<div class="warnbox">${T(`<b>${res.blocked} satış kaydı</b> alınmadı: paylar bloke (PBLK), satış MKK'da gerçekleşmemiş görünüyor.`, `<b>${res.blocked} ${res.blocked === 1 ? 'sale' : 'sales'}</b> not imported: the units are blocked (PBLK) and the sale doesn't seem to have gone through at MKK.`)}</div>` : ''}
    ${res.blockedProceeds ? `<div class="warnbox">${T(`<b>${res.blockedProceeds} satışın</b> bedeli bloke görünüyor. Satış kaydedilir; aracı kurumda kalan tutarı ayrıca takip et.`, `The proceeds of <b>${res.blockedProceeds} ${res.blockedProceeds === 1 ? 'sale' : 'sales'}</b> look blocked. The sale is saved; track the amount left at the brokerage separately.`)}</div>` : ''}
    ${imp.kind === 'trades' && IA.guessKind(rows, imp.h, imp.sheets[imp.idx].name === 'CSV' ? imp.file : imp.sheets[imp.idx].name) === 'payments' ? `<div class="warnbox">${T('<b>Bu dosya bir ödeme listesine benziyor.</b> Ödemeleri alış olarak eklememek için "Tasfiye ödemeleri"ni seç.', '<b>This file looks like a list of payments.</b> Choose "Liquidation payments" so the payments aren\'t added as buys.')}</div>` : ''}
    <div class="okbox">${T(`<b>${n}</b> ${imp.kind === 'trades' ? 'işlem' : 'ödeme'} okunabildi.`, `<b>${n}</b> ${imp.kind === 'trades' ? (n === 1 ? 'trade' : 'trades') : (n === 1 ? 'payment' : 'payments')} could be read.`)}${res.unknownCodes.size ? T(` Listede olmayan fon: ${esc([...res.unknownCodes].slice(0, 8).join(', '))} (kendi fonun olarak eklenir).`, ` Funds not on the list: ${esc([...res.unknownCodes].slice(0, 8).join(', '))} (added as your own funds).`) : ''}</div>
    ${res.skipped.length ? `<details class="box small"><summary>${T('Alınmayan satır', 'Rows not imported')}: ${res.skipped.length}</summary><ul>${res.skipped.slice(0, 60).map(([r, w]) => `<li>${T('Satır', 'Row')} ${r}: ${esc(w)}</li>`).join('')}</ul></details>` : ''}
    ${n ? previewTable(imp.kind === 'trades' ? res.trades : res.payments, imp.kind) : ''}
    ${targetHTML()}
    <div class="actions"><button class="btn primary big" id="doGeneric" ${n && !miss.length ? '' : 'disabled'}>${T('Deftere ekle', 'Add to the ledger')}</button></div>
    <p class="hint">${T('Defterde zaten olan kayıtlar (aynı gün, fon, tutar) ikinci kez eklenmez.', 'Records already in the ledger (same day, fund and amount) aren\'t added twice.')}</p>`;
  }
  function previewTable(list, kind) {
    const rows = list.slice(0, 8);
    return `<div class="table-wrap"><table class="mini"><thead><tr><th>${T('Tarih', 'Date')}</th><th>${T('Fon', 'Fund')}</th>${kind === 'trades' ? `<th>${T('İşlem', 'Trade')}</th><th class="n">${T('Adet', 'Units')}</th><th class="n">${T('Fiyat', 'Price')}</th>` : `<th>${T('Tür', 'Type')}</th>`}<th class="n">${T('Tutar', 'Amount')}</th></tr></thead><tbody>
      ${rows.map(t => `<tr><td>${showDay(t.day)}</td><td>${esc(t.code)}</td>${kind === 'trades' ? `<td>${t.side === 'sell' ? T('Satış', 'Sell') : T('Alış', 'Buy')}</td><td class="n">${t.units != null ? plain.format(t.units) : '–'}</td><td class="n">${t.price != null ? plain.format(t.price) : '–'}</td><td class="n">${tl(t.amount != null && t.units == null ? t.amount : t.units * t.price)}</td>` : `<td>${esc(t.kind ? kindLabel(t.kind) : '')}</td><td class="n">${tl(t.amount)}</td>`}</tr>`).join('')}
      ${list.length > rows.length ? `<tr><td colspan="6" class="muted">${T(`… ve ${list.length - rows.length} kayıt daha`, `… and ${list.length - rows.length} more`)}</td></tr>` : ''}</tbody></table></div>`;
  }
  function bindGeneric() {
    const s = $('#gSheet'); if (s) s.onchange = () => { selectSheet(+s.value); render(); };
    $$('[data-gk]').forEach(b => b.onclick = () => { imp.kind = b.dataset.gk; imp.map = IA.guess(imp.sheets[imp.idx].rows, imp.h, imp.kind); render(); });
    $('#gHead').onchange = e => { imp.h = +e.target.value; imp.map = IA.guess(imp.sheets[imp.idx].rows, imp.h, imp.kind); render(); };
    $$('[data-gf]').forEach(sel => sel.onchange = () => { if (sel.value === '') delete imp.map[sel.dataset.gf]; else imp.map[sel.dataset.gf] = +sel.value; render(); });
    $('#doGeneric').onclick = async () => {
      if ($('#tgt').value === '__new' && !$('#tgtName').value.trim()) { await dialog({ title: T('Yeni kişinin adını yaz.', 'Enter the new person\'s name.') }); return; }
      const res = genericResult(), broker = H.brokerClean($('#tgtBroker').value);
      await D.snapshot(ledger, 'Dosyadan içe aktarmadan önce');
      let added = 0, kind = imp.kind;
      await commit(l => {
        const p = resolveTarget(l);
        for (const code of res.unknownCodes) if (!l.customFunds.some(f => f.code === code)) l.customFunds.push({ code });
        if (kind === 'trades') { const n = newTradesOnly(tagBroker(res.trades.map(toTrade), broker), p.trades); p.trades.push(...n); added = n.length; }
        else { const n = newPaymentsOnly(tagBroker(res.payments.map(toPayment), broker), p.payments); p.payments.push(...n); added = n.length; }
        l.activeProfileID = p.id;
      }, { toast: T(`${added} ${kind === 'trades' ? 'işlem' : 'ödeme'} eklendi.`, `${added} ${kind === 'trades' ? (added === 1 ? 'trade' : 'trades') : (added === 1 ? 'payment' : 'payments')} added.`), go: '#ozet' });
      resetImport();
    };
  }

  // PDF ekstreler
  function pdfHTML() {
    const rows = imp.pdf.rows;
    if (!rows.length) return '';
    const codes = funds().map(f => f.code);
    return `<div class="table-wrap"><table class="mini"><thead><tr><th></th><th>${T('Tarih', 'Date')}</th><th>${T('Fon', 'Fund')}</th><th>${T('İşlem', 'Trade')}</th><th class="n">${T('Adet', 'Units')}</th><th class="n">${T('Fiyat', 'Price')}</th><th class="n">${T('Tutar', 'Amount')}</th></tr></thead><tbody>
      ${rows.map((t, i) => `<tr><td><input type="checkbox" data-pon="${i}" ${t.on ? 'checked' : ''} aria-label="${T('Bu satırı al', 'Import this row')}"></td><td>${showDay(t.day)}</td>
        <td>${t.code ? esc(t.code) : `<select data-pcode="${i}"><option value="">?</option>${codes.map(c => `<option>${esc(c)}</option>`).join('')}</select>`}</td>
        <td><select data-pside="${i}"><option value=""${!t.side ? ' selected' : ''}>?</option><option value="buy"${t.side === 'buy' ? ' selected' : ''}>${T('Alış', 'Buy')}</option><option value="sell"${t.side === 'sell' ? ' selected' : ''}>${T('Satış', 'Sell')}</option></select></td>
        <td class="n">${plain.format(t.units)}</td><td class="n">${plain.format(t.price)}</td><td class="n">${tl(t.amount)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="hint">${T("Fonu ya da Alış/Satış'ı belirsiz satırları seçip düzeltebilirsin. İşaretsiz satırlar alınmaz.", 'You can pick and fix rows where the fund or buy/sell is unclear. Unticked rows aren\'t imported.')}</p>
      ${targetHTML()}
      <div class="actions"><button class="btn primary big" id="doPDF">${T('Seçili işlemleri deftere ekle', 'Add the selected trades to the ledger')}</button></div>
      <p class="hint">${T('Defterde zaten olan işlemler ikinci kez eklenmez.', 'Trades already in the ledger aren\'t added twice.')}</p>`;
  }
  function bindPDF() {
    const rows = imp.pdf.rows;
    $$('[data-pon]').forEach(c => c.onchange = () => { rows[+c.dataset.pon].on = c.checked; });
    $$('[data-pside]').forEach(s => s.onchange = () => { const t = rows[+s.dataset.pside]; t.side = s.value || null; if (t.side && t.code) { t.on = true; $(`[data-pon="${s.dataset.pside}"]`).checked = true; } });
    $$('[data-pcode]').forEach(s => s.onchange = () => { const t = rows[+s.dataset.pcode]; t.code = s.value || null; if (t.side && t.code) { t.on = true; $(`[data-pon="${s.dataset.pcode}"]`).checked = true; } });
    const b = $('#doPDF'); if (!b) return;
    b.onclick = async () => {
      if ($('#tgt').value === '__new' && !$('#tgtName').value.trim()) { await dialog({ title: T('Yeni kişinin adını yaz.', 'Enter the new person\'s name.') }); return; }
      const chosen = rows.filter(t => t.on);
      if (chosen.some(t => !t.code || !t.side)) { await dialog({ title: T('Eksik bilgi', 'Missing details'), body: T('Seçili satırların hepsinde fon ve Alış/Satış belli olmalı.', 'Every selected row needs a fund and buy/sell.') }); return; }
      if (!chosen.length) { await dialog({ title: T('Seçili işlem yok.', 'No trades selected.') }); return; }
      const broker = H.brokerClean($('#tgtBroker').value);
      await D.snapshot(ledger, 'PDF içe aktarmadan önce');
      let added = 0;
      await commit(l => {
        const p = resolveTarget(l);
        const list = chosen.map(t => toTrade({ day: t.day, code: t.code, side: t.side, units: t.units, price: t.price, broker: broker || t.broker }));
        const n = newTradesOnly(list, p.trades); p.trades.push(...n); added = n.length;
        for (const t of n) if (!catalog.funds.some(f => f.code === t.fundCode) && !l.customFunds.some(f => f.code === t.fundCode)) l.customFunds.push({ code: t.fundCode });
        l.activeProfileID = p.id;
      }, { toast: T(`${added} işlem eklendi.`, `${added} ${added === 1 ? 'trade' : 'trades'} added.`), go: '#ozet' });
      resetImport();
    };
  }

  // ---------- Yedek ----------
  const restore = { text: null, name: '', opened: null, needsPw: false, err: '' };
  VIEWS.yedek = {
    html() {
      const canShare = !!(navigator.canShare && window.File && navigator.canShare({ files: [new File(['x'], 'a.fondefterim', { type: 'application/octet-stream' })] }));
      return `<h1>${T('Yedek', 'Backup')}</h1>
        <div class="${backupDue() ? 'warnbox' : 'okbox'}">${esc(lastBackupText())}<br><span class="small">${T("Defter yalnızca bu tarayıcıda durur. Tarayıcı verilerini temizlersen ya da Chrome'u silersen defter gider; yedek dosyası kalır. Arada bir yedek al ve dosyayı Drive'a, e-postana ya da bilgisayarına da koy.", 'The ledger is kept only in this browser. If you clear the browser data or delete Chrome, the ledger goes; the backup file stays. Back up now and then, and also put the file in Drive, your email or on your computer.')}</span></div>
        <div id="persistBox"></div>
        <h2>${T('Yedek al', 'Back up')}</h2>
        <form class="box form" id="bkForm">
          <label class="check"><input type="checkbox" id="bkProtect" checked><span>${T('Şifreyle koru', 'Protect with a password')}<br><small class="muted">${T('Şifreyi unutursan yedek açılamaz; kurtarma yolu yoktur.', 'If you forget the password, the backup can\'t be opened; there is no way to recover it.')}</small></span></label>
          <div class="two" id="bkPw">
            <div class="f"><label for="bkP1">${T('Şifre (en az 6 karakter)', 'Password (at least 6 characters)')}</label><input id="bkP1" type="password" autocomplete="new-password"></div>
            <div class="f"><label for="bkP2">${T('Şifre (tekrar)', 'Password (again)')}</label><input id="bkP2" type="password" autocomplete="new-password"></div>
          </div>
          <div class="warnbox" id="bkErr" hidden></div>
          <div class="actions"><button class="btn primary" type="submit" data-how="download">${T('Yedeği indir', 'Download backup')}</button>${canShare ? `<button class="btn ghost" type="submit" data-how="share">${T('Paylaş (Drive, e-posta…)', 'Share (Drive, email…)')}</button>` : ''}</div>
          <p class="hint">${T(`Dosya: FonDefterim-yedek-${todayDay()}.fondefterim. iPhone'daki Fon Defterim uygulaması da bu dosyayı açar (Ayarlar › Yedek › Yedeği geri yükle).`, `File: FonDefterim-yedek-${todayDay()}.fondefterim. The Fon Defterim app on iPhone opens this file too (Settings › Backup › Restore backup).`)}</p>
        </form>
        <h2>${T('Yedeği geri yükle', 'Restore a backup')}</h2>
        <div class="box form">
          <div class="f"><label for="rsFile">${T("Yedek dosyası (.fondefterim, iPhone'dan da olur)", 'Backup file (.fondefterim; one from iPhone works too)')}</label><input type="file" id="rsFile"></div>
          ${restore.needsPw ? `<div class="f"><label for="rsPw">${T('Bu yedek şifreli. Şifre', 'This backup is password-protected. Password')}</label><input id="rsPw" type="password" autocomplete="current-password"></div><button class="btn primary" type="button" id="rsOpen">${T('Aç', 'Open')}</button>` : ''}
          ${restore.err ? `<div class="warnbox">${esc(restore.err)}</div>` : ''}
          ${restore.opened ? restoreInfoHTML() : ''}
        </div>
        <h2>${T('Otomatik kopyalar', 'Automatic copies')}</h2>
        <div id="snaps" class="muted small">${T('Yükleniyor…', 'Loading…')}</div>`;
    },
    bind() {
      const prot = $('#bkProtect');
      prot.onchange = () => { $('#bkPw').hidden = !prot.checked; };
      let how = 'download';
      $$('#bkForm [data-how]').forEach(b => b.onclick = () => { how = b.dataset.how; });
      $('#bkForm').onsubmit = async e => {
        e.preventDefault();
        const errEl = $('#bkErr'); errEl.hidden = true;
        let pw = null;
        if (prot.checked) {
          pw = $('#bkP1').value;
          if (pw.length < 6) { errEl.hidden = false; errEl.textContent = T('Şifre en az 6 karakter olmalı.', 'The password must be at least 6 characters.'); return; }
          if (pw !== $('#bkP2').value) { errEl.hidden = false; errEl.textContent = T('İki şifre aynı değil.', 'The two passwords don\'t match.'); return; }
        }
        try {
          const text = await D.makeBackup(ledger, pw);
          const name = `FonDefterim-yedek-${todayDay()}.fondefterim`;
          const file = new File([text], name, { type: 'application/octet-stream' });
          if (how === 'share') {
            try { await navigator.share({ files: [file], title: T('Fon Defterim yedeği', 'Fon Defterim backup') }); }
            catch (x) { if (x && x.name === 'AbortError') return; throw x; }
          } else {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(file); a.download = name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          }
          await D.noteBackup(); meta = await D.meta();
          $('#bkP1').value = ''; $('#bkP2').value = '';
          render();
          toast(how === 'share' ? T('Yedek paylaşıldı.', 'Backup shared.') : T('Yedek indirildi (İndirilenler klasörü).', 'Backup downloaded (Downloads folder).'));
        } catch (x) { errEl.hidden = false; errEl.textContent = T('Yedek alınamadı: ', 'Couldn\'t make the backup: ') + (x.message || x); }
      };
      $('#rsFile').onchange = async e => {
        const f = e.target.files[0];
        Object.assign(restore, { text: null, name: '', opened: null, needsPw: false, err: '' });
        if (!f) { render(); return; }
        if (f.size > 50000000) { restore.err = T('Bu dosya bir Fon Defterim yedeği değil.', 'This file isn\'t a Fon Defterim backup.'); render(); return; }
        restore.text = await f.text(); restore.name = f.name;
        await tryOpen(null);
      };
      const ob = $('#rsOpen'); if (ob) ob.onclick = () => tryOpen($('#rsPw').value);
      const pwIn = $('#rsPw'); if (pwIn) { pwIn.onkeydown = ev => { if (ev.key === 'Enter') tryOpen(pwIn.value); }; setTimeout(() => pwIn.focus(), 30); }
      const rep = $('#rsReplace'); if (rep) rep.onclick = () => applyRestore('replace');
      const add = $('#rsAdd'); if (add) add.onclick = () => applyRestore('add');
      fillPersist(); fillSnapshots();
    },
  };
  async function tryOpen(pw) {
    restore.err = '';
    try {
      restore.opened = await D.openBackup(restore.text, pw);
      restore.needsPw = false;
    } catch (e) {
      restore.opened = null;
      if (e.code === 'passwordRequired') restore.needsPw = true;
      else if (e.code === 'wrongPassword') { restore.needsPw = true; restore.err = e.message; }
      else { restore.needsPw = false; restore.err = e.message || T('Yedek açılamadı.', 'Couldn\'t open the backup.'); }
    }
    render();
  }
  function restoreInfoHTML() {
    const i = restore.opened.info;
    const d = new Date(i.createdAt);
    return `<div class="okbox">${T(`<b>Yedek açıldı.</b> ${dateStr(d)} ${timeStr(d)} tarihli.`, `<b>Backup opened.</b> Made on ${dateStr(d)} at ${timeStr(d)}.`)}<br>
      ${T('Kişiler', 'People')}: ${esc(i.profileNames.join(', '))} · ${records(i.tradeCount, i.paymentCount)}</div>
      <div class="actions" style="flex-direction:column">
        <button class="btn primary" id="rsReplace">${T('Defterimin yerine koy', 'Replace my ledger')}</button>
        <button class="btn ghost" id="rsAdd">${T('Yanına ekle (yedekteki kişiler ayrı kişi olarak eklenir)', 'Add alongside (people in the backup are added as separate people)')}</button>
      </div>
      <p class="hint">${T('Hangisini seçersen seç, defterin şimdiki hâli önce otomatik kopya olarak saklanır.', 'Whichever you choose, the current state of your ledger is first kept as an automatic copy.')}</p>`;
  }
  async function applyRestore(how) {
    const o = restore.opened;
    if (how === 'replace' && ledger.profiles.some(hasRecords)) {
      const ok = await dialog({ title: T('Defterin yedektekiyle değiştirilsin mi?', 'Replace your ledger with the backup?'), body: T('Bu cihazdaki kayıtların yerine yedekteki kayıtlar gelir. Şimdiki hâl otomatik kopya olarak saklanır; Yedek ekranından geri dönebilirsin.', 'The records in the backup will replace the records on this device. The current state is kept as an automatic copy; you can go back to it from the Backup screen.'), ok: T('Değiştir', 'Replace'), cancel: T('Vazgeç', 'Cancel'), danger: true });
      if (!ok) return;
    }
    await D.snapshot(ledger, 'Yedek geri yüklemeden önce');
    const next = how === 'replace' ? clone(o.ledger) : D.mergeBackup(o.ledger, ledger);
    if (how === 'replace') next.acceptedDisclaimer = true;
    Object.assign(restore, { text: null, name: '', opened: null, needsPw: false, err: '' });
    await commit(l => { Object.keys(l).forEach(k => delete l[k]); Object.assign(l, next); }, { toast: how === 'replace' ? T('Yedek geri yüklendi.', 'Backup restored.') : T('Yedekteki kişiler eklendi.', 'People from the backup added.'), go: '#ozet', noCount: how === 'replace' });
    if (how === 'replace') { await D.noteBackup(); meta = await D.meta(); render(); }
  }
  async function fillPersist() {
    const el = $('#persistBox'); if (!el) return;
    const p = await D.isPersisted();
    if (p === null) { el.innerHTML = ''; return; }
    el.innerHTML = p ? `<p class="small muted">✓ ${T('Tarayıcı bu defteri kalıcı olarak saklıyor (yer darlığında kendiliğinden silmez).', 'The browser keeps this ledger permanently (it won\'t delete it by itself when space runs low).')}</p>`
      : `<div class="box small">${T('<b>Kalıcı saklama izni yok.</b> Tarayıcı, telefonda yer azalırsa site verilerini silebilir. İzin iste; defteri ana ekrana eklemek de bu izni kolaylaştırır.', '<b>No permission for permanent storage.</b> If the phone runs low on space, the browser may delete site data. Ask for permission; adding the ledger to your home screen also makes this easier.')}<div class="actions"><button class="btn ghost small" id="askPersist">${T('Kalıcı saklama izni iste', 'Ask for permanent storage')}</button></div></div>`;
    const b = $('#askPersist');
    if (b) b.onclick = async () => { const ok = await D.persist(); toast(ok ? T('İzin verildi.', 'Permission granted.') : T('Tarayıcı şimdilik izin vermedi. Defteri ana ekrana ekleyip tekrar dene.', 'The browser didn\'t allow it for now. Add the ledger to your home screen and try again.')); fillPersist(); };
  }
  async function fillSnapshots() {
    const el = $('#snaps'); if (!el) return;
    const list = await D.snapshots();
    if (!list.length) { el.textContent = T('Henüz otomatik kopya yok. İçe aktarma ve geri yüklemeden önce defterin son hâli burada saklanır (son 3).', 'No automatic copies yet. Before an import or a restore, the latest state of the ledger is kept here (the last 3).'); return; }
    el.innerHTML = `<ul class="list">${list.map((s, i) => {
      const n = s.ledger.profiles.reduce((a, p) => a + p.trades.length + p.payments.length, 0);
      const d = new Date(s.at);
      return `<li><div class="it"><span class="l"><b>${dateStr(d)} ${timeStr(d)}</b><small>${esc(reasonLabel(s.reason))} · ${T(`${n} kayıt`, `${n} ${n === 1 ? 'record' : 'records'}`)}</small></span><button class="btn ghost small" data-snap="${i}">${T('Bu hâle dön', 'Go back to this')}</button></div></li>`;
    }).join('')}</ul>`;
    $$('[data-snap]').forEach(b => b.onclick = async () => {
      const s = list[+b.dataset.snap];
      const ok = await dialog({ title: T('Bu kopyaya dönülsün mü?', 'Go back to this copy?'), body: T('Defterin şimdiki hâli de önce kopya olarak saklanır.', 'The current state of the ledger is also kept as a copy first.'), ok: T('Dön', 'Go back'), cancel: T('Vazgeç', 'Cancel') });
      if (!ok) return;
      const next = D.normalizeLedger(clone(s.ledger));
      await D.snapshot(ledger, 'Kopyaya dönmeden önce');
      await commit(l => { Object.keys(l).forEach(k => delete l[k]); Object.assign(l, next); }, { toast: T('Kopyaya dönüldü.', 'Went back to the copy.'), go: '#ozet' });
    });
  }

  // ---------- Dava senaryoları (iPhone'daki Dava ekranı) ----------
  const nf = (v, max) => new Intl.NumberFormat(LOC, { maximumFractionDigits: max }).format(v);
  const short = v => Math.abs(v) >= 1e6 ? nf(v / 1e6, 1) + T(' Mn', 'M') : Math.abs(v) >= 1e3 ? nf(v / 1e3, 0) + T(' B', 'K') : nf(v, 0);
  const usd = v => new Intl.NumberFormat(LOC, EN ? { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0, minimumFractionDigits: 0 }
    : { style: 'currency', currency: 'USD', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(v);
  function possessive(n) {
    const v = Math.abs(n), ones = ['ı', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'], tens = ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'];
    if (v === 0) return ones[0];
    if (v % 1000000 === 0) return 'u';
    if (v % 1000 === 0) return 'i';
    if (v % 100 === 0) return 'ü';
    if (v % 10 === 0) return tens[Math.floor(v / 10) % 10];
    return ones[v % 10];
  }
  const pctPoss = r => { const n = Math.round(r * 100); return `%${n}'${possessive(n)}`; };
  const dava = { scenario: 'Baz', years: 5 };

  function projectionSVG(rows, claim) {
    const W = 340, Hh = 190, L = 46, R = 22, TOP = 12, B = 24;
    const vals = rows.flatMap(r => [r.nominal, r.real]).concat([claim]);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = (hi - lo) * 0.08 || hi * 0.1 || 1; lo = Math.max(0, lo - pad); hi += pad;
    const x = i => L + (W - L - R) * i / (rows.length - 1), y = v => TOP + (Hh - TOP - B) * (1 - (v - lo) / (hi - lo));
    const line = k => rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`).join('');
    const ticks = [0, 1, 2, 3].map(i => lo + (hi - lo) * i / 3);
    return `<svg viewBox="0 0 ${W} ${Hh}" class="chart" role="img" aria-label="${T('Yıl yıl nominal ve reel alacak', 'Nominal and real claim year by year')}">
      ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end" class="ax">${short(t)}</text>`).join('')}
      ${rows.map((r, i) => i % 2 === 0 ? `<text x="${x(i)}" y="${Hh - 6}" text-anchor="middle" class="ax">${T(`${r.year}. yıl`, `Year ${r.year}`)}</text>` : '').join('')}
      <line x1="${L}" x2="${W - R}" y1="${y(claim)}" y2="${y(claim)}" class="base"/><text x="${L + 4}" y="${y(claim) - 5}" class="ax">${T('anapara', 'principal')}</text>
      <path d="${line('nominal')}" class="l1"/><path d="${line('real')}" class="l2"/>
    </svg>
    <div class="legend"><span><i class="k1"></i>${T('Nominal', 'Nominal')}</span><span><i class="k2"></i>${T('Reel (16.09 fiyatıyla)', 'Real (at 16 Sep prices)')}</span></div>`;
  }

  // Dava: "Bu rakamlar nasıl hesaplandı?" (uygulamadaki HowCalculatedCard ile aynı metin, seçili senaryo ve süreyle).
  function howCalc(o, e, params) {
    const p = Object.assign(H.defaultParameters(), params || {}), a = H.assumptions(p, o.scenario);
    const pc = v => EN ? nf(v * 100, 2) + '%' : '%' + nf(v * 100, 2);
    const item = (t, x) => `<p><b>${t}</b><br>${x}</p>`;
    if (EN) {
      const costsE = p.costsRecoveredIfWon
        ? ' If you win, court fees and advances are assumed to be recovered from the other side.'
        : ` Court fees and advances (${tl(o.unrecoveredCosts)}) are also deducted.`;
      const offsetE = o.awardedFeeOffset > 0
        ? ` Under your contract, the attorney's fee awarded from the other side (${tl(o.awardedFeeOffset)}) is deducted from your lawyer's fee.` : '';
      const opposingE = p.opposingAttorneyFee != null
        ? `The opposing party's attorney's fee entered in the parameters, ${tl(e.opposingMaktuHigh)}`
        : `The fixed attorney's fee the court would award to the other side's lawyer, ${tl(e.opposingMaktuHigh)} (2026 tariff, with a hearing; ${tl(e.opposingMaktuLow)} without one)`;
      const appealE = e.appealCosts > 0 ? ` + the appeal stages you chose ${tl(e.appealCosts)}` : '';
      return `<details class="box howcalc">
      <summary>How were these figures worked out?</summary>
      <div class="howcalc-body">
        <p>All of this is an estimate. It is calculated from your records and the assumptions in the ledger's parameters; the court's decision, how long the case takes, interest and costs may differ.</p>
        ${item('Amount in dispute', `Your remaining claim: ${tl(o.principal)} (${esc(basisPhrase(basis()))}, with payments from the liquidation deducted).`)}
        ${item('When filing the lawsuit', `Upfront court fee ${tl(e.upfrontCourtFee)} (proportional fee rate ${nf(p.courtFeeRate * 1000, 2)} per thousand; ${pct(p.courtFeeUpfrontShare)} of it is paid when filing) + filing fee ${tl(732)} and power of attorney fee ${tl(104)} + expense advance ${tl(p.expenseAdvance)} + your lawyer's fixed fee ${tl(p.lawyerFixedFee)}. Court fees follow the 2026 tariff.`)}
        ${item('If you win', `In the ${esc(scenLabel(o.scenario)).toLowerCase()} scenario, ${pc(o.interestRate)} a year ${p.interestType === 'Avans faizi' ? 'advance interest' : 'statutory interest'} is added to the amount in dispute as simple interest over ${o.years} years: ${tl(o.grossJudgment)}. Your lawyer's fixed fee (${tl(o.lawyerFixedFee)}) and success fee (${pc(p.lawyerSuccessRate)}: ${tl(o.lawyerSuccessFee)}) are deducted from this.${costsE}${offsetE} Result ≈ ${tl(o.netNominal)}. The money is assumed to reach you ${o.years} years after interest starts on ${showDay(H.isoDay(p.interestStartDate))}, around ${showDay(o.collectionDay)}.`)}
        ${item("In today's money and in dollars", `In today's money, assuming average inflation of ${pc(a.inflation)} a year: ≈ ${tl(o.netReal)}. In dollars, assuming the lira loses ${pc(a.fxDepreciation)} a year against the dollar and US inflation of ${pc(a.usInflation)} a year: ≈ ${usd(o.netUSDToday)}.`)}
        ${item('If you lose', `${opposingE} + fixed court fees ${tl(e.fixedCourtFees)} (filing ${tl(732)}, power of attorney ${tl(104)}, dismissal decision ${tl(732)}) + court expert, postage and site inspection advance ${tl(e.expenses)}${appealE} + your own lawyer's fixed fee ${tl(e.ownLawyerFee)} ≈ ${tl(e.totalMaktuHigh + e.ownLawyerFee)}. The losing side doesn't pay compensation. The excess of the upfront fee can be claimed back, so it isn't included. If the court calculates a proportional fee, in the worst case ≈ ${tl(e.totalProportional + e.ownLawyerFee)}.`)}
        <p class="muted">The interest, inflation and exchange rate assumptions come from Settings › Parameters in the iPhone app; it is best to confirm them with your lawyer. This calculation is not a legal opinion.</p>
      </div>
    </details>`;
    }
    const costs = p.costsRecoveredIfWon
      ? ' Kazanınca harç ve avansların karşı taraftan geri alındığı varsayılır.'
      : ` Harç ve avanslar (${tl(o.unrecoveredCosts)}) da düşülür.`;
    const offset = o.awardedFeeOffset > 0
      ? ` Sözleşmene göre karşı taraftan alınan vekâlet ücreti (${tl(o.awardedFeeOffset)}) avukat ücretinden düşülür.` : '';
    const opposing = p.opposingAttorneyFee != null
      ? `Parametrelerde girilen karşı vekâlet ücreti ${tl(e.opposingMaktuHigh)}`
      : `Karşı tarafın avukatına mahkemenin vereceği sabit (maktu) vekâlet ücreti ${tl(e.opposingMaktuHigh)} (2026 tarifesi, duruşmalı; duruşmasız olursa ${tl(e.opposingMaktuLow)})`;
    const appeal = e.appealCosts > 0 ? ` + seçtiğin üst mahkeme aşamaları ${tl(e.appealCosts)}` : '';
    return `<details class="box howcalc">
      <summary>Bu rakamlar nasıl hesaplandı?</summary>
      <div class="howcalc-body">
        <p>Hepsi tahmindir. Senin kayıtların ve defterin parametrelerindeki varsayımlarla hesaplanır; mahkemenin kararı, davanın süresi, faiz ve masraflar farklı olabilir.</p>
        ${item('Dava değeri', `Kalan alacağın: ${tl(o.principal)} (${esc(basisPhrase(basis()))}, tasfiyeden gelen ödemeler düşülmüş).`)}
        ${item('Dava açarken', `Peşin harç ${tl(e.upfrontCourtFee)} (nispi harç oranı binde ${nf(p.courtFeeRate * 1000, 2)}; dava açarken bunun ${pct(p.courtFeeUpfrontShare)} kadarı ödenir) + başvuru harcı ${tl(732)} ve vekâlet harcı ${tl(104)} + gider avansı ${tl(p.expenseAdvance)} + avukatının sabit ücreti ${tl(p.lawyerFixedFee)}. Harçlar 2026 tarifesine göredir.`)}
        ${item('Kazanırsan', `Dava değerine ${esc(o.scenario)} senaryosunda yıllık ${pc(o.interestRate)} ${p.interestType === 'Avans faizi' ? 'avans faizi' : 'yasal faiz'}, ${o.years} yıl boyunca basit faizle eklenir: ${tl(o.grossJudgment)}. Bundan avukatının sabit ücreti (${tl(o.lawyerFixedFee)}) ve başarı ücreti (${pc(p.lawyerSuccessRate)}: ${tl(o.lawyerSuccessFee)}) düşülür.${costs}${offset} Sonuç ≈ ${tl(o.netNominal)}. Paranın faizin başladığı ${showDay(H.isoDay(p.interestStartDate))} tarihinden ${o.years} yıl sonra, ${showDay(o.collectionDay)} civarında eline geçtiği varsayılır.`)}
        ${item('Bugünkü para ve dolar', `Bugünkü parayla tutar, yılda ortalama ${pc(a.inflation)} enflasyon varsayımıyla hesaplanır: ≈ ${tl(o.netReal)}. Dolar karşılığında TL'nin dolara karşı yılda ${pc(a.fxDepreciation)} değer kaybettiği ve ABD'de yıllık ${pc(a.usInflation)} enflasyon olduğu varsayılır: ≈ ${usd(o.netUSDToday)}.`)}
        ${item('Kaybedersen', `${opposing} + maktu harçlar ${tl(e.fixedCourtFees)} (başvuru ${tl(732)}, vekâlet ${tl(104)}, ret kararı ${tl(732)}) + bilirkişi, posta, keşif avansı ${tl(e.expenses)}${appeal} + kendi avukatının sabit ücreti ${tl(e.ownLawyerFee)} ≈ ${tl(e.totalMaktuHigh + e.ownLawyerFee)}. Kaybeden tazminat ödemez. Peşin harcın fazlası geri istenebildiği için toplama katılmadı. Mahkeme nispi ücret hesaplarsa en kötü durumda ≈ ${tl(e.totalProportional + e.ownLawyerFee)}.`)}
        <p class="muted">Faiz, enflasyon ve kur varsayımları iPhone uygulamasının Ayarlar › Parametreler'inden gelir; en doğrusu avukatınla netleştirmek. Bu hesap hukuki görüş değildir.</p>
      </div>
    </details>`;
  }

  VIEWS.dava = {
    html() {
      const p = profile(), params = p.parameters;
      const claim = H.summary(H.positions(funds(), p), basis()).claimValue;
      const durations = (params.durations && params.durations.length ? params.durations : [3, 5, 7]);
      if (!durations.includes(dava.years)) dava.years = durations.includes(5) ? 5 : durations[0];
      const head = `<h1>${T('Dava senaryoları', 'Lawsuit scenarios')}</h1>`;
      if (!(claim > 0)) return head + `<div class="box empty"><h2>${T('Dava değeri yok', 'No amount in dispute')}</h2><p class="muted">${T('Kalan alacağın olduğunda dava senaryoları burada hesaplanır.', 'When you have a remaining claim, lawsuit scenarios are calculated here.')}</p><a class="btn ghost" href="#ekle">${T('Kayıt ekle', 'Add a record')}</a></div>`;
      const outs = H.lawsuitOutcomes(claim, params);
      const o = H.lawsuitOutcome(claim, dava.scenario, dava.years, params);
      const e = H.lossEstimate(claim, params), ap = H.appealPlan(params);
      const find = (s, y) => outs.find(x => x.scenario === s && x.years === y);
      const be = (win, loss) => win > 0 && win + loss > 0 ? loss / (win + loss) : null;
      const range = e.opposingMaktuLow === e.opposingMaktuHigh ? tl(e.totalMaktuHigh) : T(`${tl(e.totalMaktuLow)} ile ${tl(e.totalMaktuHigh)} arası`, `${tl(e.totalMaktuLow)} to ${tl(e.totalMaktuHigh)}`);
      const minus = v => v > 0 ? '−' + tl(v) : '–';
      const row = (label, v, sign = '', bold = false) => `<span${bold ? ' style="font-weight:650;color:var(--text)"' : ''}>${label}</span><span class="v">${sign}${tl(v)}</span>`;
      const matrix = (cell) => `<div class="table-wrap"><table class="mini"><thead><tr><th></th>${durations.map(y => `<th class="n">${T(`${y} yıl`, `${y} yrs`)}</th>`).join('')}</tr></thead><tbody>
        ${H.SCENARIOS.map(s => `<tr><td class="muted">${scenLabel(s)}</td>${durations.map(y => `<td class="n">${cell(find(s, y))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      return `${head}
        <p class="muted small" style="margin-top:-6px">${T(`Dava değeri: <b>${tl(claim)}</b> (${esc(basisPhrase(basis()))} kalan alacak).`, `Amount in dispute: <b>${tl(claim)}</b> (remaining claim ${esc(basisPhrase(basis()))}).`)}</p>
        <div class="seg2" role="group" aria-label="${T('Senaryo', 'Scenario')}">${H.SCENARIOS.map(s => `<button type="button" data-sc="${s}" aria-pressed="${dava.scenario === s}">${scenLabel(s)}</button>`).join('')}</div>
        <div class="seg2" role="group" aria-label="${T('Süre', 'Duration')}" style="margin-top:8px">${durations.map(y => `<button type="button" data-yr="${y}" aria-pressed="${dava.years === y}">${T(`${y} yıl`, `${y} years`)}</button>`).join('')}</div>
        <section class="box" style="margin-top:14px">
          <div class="muted small">${T(`Kazanırsan ${o.years} yıl sonra net ele geçen (tahmini · ${esc(o.scenario)})`, `Net amount in hand after ${o.years} years if you win (estimated · ${esc(scenLabel(o.scenario))})`)}</div>
          <div style="font-size:clamp(28px,8vw,36px);font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums">≈ ${tl(o.netNominal)}</div>
          <div class="muted small">${T('Faiz, süre ve enflasyon varsayımdır; mahkemenin kararı farklı olabilir. Tahmini tahsil:', 'Interest, duration and inflation are assumptions; the court\'s decision may differ. Estimated collection:')} ${showDay(o.collectionDay)}</div>
          <div class="grid2" style="margin:12px 0 0">
            <div><div class="muted small">${T('Bugünkü TL karşılığı', 'Worth in today\'s TL')}</div><b>${tl(o.netReal)}</b><div class="small ${o.purchasingPowerRatio >= 1 ? 'pos' : 'warn-t'}">${T(`anaparanın ${pctPoss(o.purchasingPowerRatio)}`, `${pct(o.purchasingPowerRatio)} of the principal`)}</div></div>
            <div><div class="muted small">${T('Bugünkü dolar', 'In today\'s dollars')}</div><b>${usd(o.netUSDToday)}</b><div class="small ${o.usdGainLoss >= 0 ? 'pos' : 'neg'}">${o.usdGainLossPercent >= 0 ? '+' : ''}${pct(o.usdGainLossPercent)} · ${T('16.09', '16 Sep')}: ${usd(o.claimUSD1609)}</div></div>
          </div>
        </section>
        ${howCalc(o, e, params)}
        <h2>${T('Avukat ücretin', 'Your lawyer\'s fee')}</h2>
        <form class="box form" id="lawForm">
          <div class="two">
            <div class="f"><label for="lawFixed">${T('Sabit ücret (TL)', 'Fixed fee (TL)')}</label><input id="lawFixed" inputmode="decimal" value="${esc(numOut(params.lawyerFixedFee ?? 50000))}"><div class="hint">${T('Davayı kazansan da kaybetsen de ödenir. İstanbul Barosu\'nun 2026 tavsiye çizelgesi duruşmasız tam yargı davası için dava değerinin %16\'sını, en az 101.500 TL öneriyor; bağlayıcı değildir, ortak davalarda farklı olabilir.', 'Paid whether you win or lose. The İstanbul Bar Association\'s 2026 recommended schedule suggests 16% of the claim value, at least TL 101,500, for a full-remedy action (tam yargı davası) without a hearing; it is not binding, and joint lawsuits may differ.')}</div></div>
            <div class="f"><label for="lawRate">${T('Başarı ücreti (%)', 'Success fee (%)')}</label><input id="lawRate" inputmode="decimal" value="${esc(numOut(Math.round((params.lawyerSuccessRate ?? 0.06) * 100000) / 1000))}"><div class="hint">${T('Kazanılırsa, alınan toplam tutar üzerinden.', 'If you win, on the total amount received.')}</div></div>
          </div>
          <label class="check"><input type="checkbox" id="lawOffset" ${params.awardedFeeOffset ? 'checked' : ''}><span>${T('Karşı vekâlet ücreti avukat ücretimden düşülür', 'The attorney\'s fee awarded from the other side is deducted from my lawyer\'s fee')}<br><small class="muted">${T('Avukat sözleşmende bu madde varsa işaretle.', 'Tick this if your contract with your lawyer has this clause.')}</small></span></label>
          <div class="warnbox" id="lawErr" hidden></div>
          <button class="btn primary" type="submit">${T('Kaydet', 'Save')}</button>
          <p class="hint" style="margin:0">${T(`“${esc(p.name)}” defteri için. iPhone uygulamasındaki Ayarlar › Parametreler'deki avukat ücretiyle aynı alan; yedekle taşınır.`, `For “${esc(p.name)}”'s ledger. Same field as the lawyer's fee in Settings › Parameters in the iPhone app; it moves with the backup.`)}</p>
        </form>
        <h2>${T('Hesap dökümü', 'Breakdown')}</h2>
        <div class="box"><div class="kv">
          ${row(T('Anapara (dava değeri)', 'Principal (amount in dispute)'), o.principal)}
          ${row(T(`Faiz (%${nf(o.interestRate * 100, 2)} × ${o.years} yıl, basit)`, `Interest (${nf(o.interestRate * 100, 2)}% × ${o.years} years, simple)`), o.interest, '+')}
          ${row(T('Brüt hüküm', 'Gross judgment'), o.grossJudgment, '', true)}
          ${o.unrecoveredCosts > 0 ? row(T('Yargılama giderleri (cebinde kalan)', 'Court costs (out of your pocket)'), o.unrecoveredCosts, '−') : ''}
          ${row(T('Avukat sabit ücreti', 'Lawyer\'s fixed fee'), o.lawyerFixedFee, '−')}
          ${row(T(`Avukat başarı ücreti (%${nf((params.lawyerSuccessRate || 0) * 100, 2)})`, `Lawyer's success fee (${nf((params.lawyerSuccessRate || 0) * 100, 2)}%)`), o.lawyerSuccessFee, '−')}
          ${o.awardedFeeOffset > 0 ? row(T('Karşı vekâlet ücreti mahsubu (sözleşmene göre)', 'Offset of the awarded attorney\'s fee (per your contract)'), o.awardedFeeOffset, '+') : ''}
          <span class="sep"></span>
          ${row(T('Net ele geçen', 'Net amount in hand'), o.netNominal, '', true)}
        </div></div>
        <h2>${T('Bugünkü satın alma gücü (reel TL)', 'Purchasing power today (real TL)')}</h2>
        ${matrix(x => x ? `<span class="${x.netReal >= claim ? 'pos' : 'warn-t'}">${short(x.netReal)}</span>` : '–')}
        <p class="hint">${T(`Anapara: ${tl(claim)}. Turuncu: dava kazanılsa bile faiz, masraf ve enflasyon birlikte satın alma gücünü anaparanın altına düşürüyor.`, `Principal: ${tl(claim)}. Orange: even if the lawsuit is won, interest, costs and inflation together push purchasing power below the principal.`)}</p>
        <h2>${T('Yıl yıl seyir', 'Year by year')} – ${esc(scenLabel(dava.scenario))}</h2>
        <div class="box">${projectionSVG(H.lawsuitProjection(claim, dava.scenario, params), claim)}
          <p class="hint">${T('Masraflar düşülmemiş brüt alacak. Reel çizgi anaparanın altına iniyorsa faiz enflasyonu karşılamıyor demektir.', 'Gross claim before costs. If the real line drops below the principal, interest isn\'t keeping up with inflation.')}</p></div>
        <h2>${T('Kaybedilirse ödenecek', 'What you\'d pay if you lose')}</h2>
        <div class="box">
          <div class="neg" style="font-size:22px;font-weight:750;font-variant-numeric:tabular-nums">${range}</div>
          <div class="muted small">${T('Makul senaryo: karşı tarafa sabit (maktu) vekâlet ücreti; duruşmasız / duruşmalı', 'Reasonable scenario: a fixed attorney\'s fee to the other side; without / with a hearing')}</div>
          <div class="warn-t" style="font-size:17px;font-weight:700;margin-top:10px;font-variant-numeric:tabular-nums">${minus(e.totalProportional)}</div>
          <div class="muted small">${T('En kötü senaryo · mahkeme nispi ücret hesaplar ve istinafta düzeltilmezse', 'Worst case · if the court calculates a proportional fee and it isn\'t corrected on appeal (istinaf)')}</div>
          <div class="kv" style="margin-top:12px">
            <span>${T('Karşı vekâlet – maktu', 'Opposing attorney\'s fee – fixed')}<small>${params.opposingAttorneyFee == null ? T('2026 AAÜT (RG 03.11.2026), idare mahkemesi: duruşmasız 40.000, duruşmalı 52.000 TL. Dava tamamen reddedilirse ücret maktudur (m.13/4).', '2026 attorney fee tariff (AAÜT, Official Gazette 3 Nov 2026), administrative court: TL 40,000 without a hearing, TL 52,000 with one. If the case is dismissed entirely, the fee is fixed (art. 13/4).') : T('Parametrelerde girilen tutar', 'Amount entered in the parameters')}</small></span><span class="v">${e.opposingMaktuLow === e.opposingMaktuHigh ? minus(e.opposingMaktuHigh) : T(`−${nf(e.opposingMaktuLow, 0)} / ${nf(e.opposingMaktuHigh, 0)} TL`, `−₺${nf(e.opposingMaktuLow, 0)} / ₺${nf(e.opposingMaktuHigh, 0)}`)}</span>
            <span>${T('Karşı vekâlet – nispi (risk)', 'Opposing attorney\'s fee – proportional (risk)')}<small>${T('Mahkeme yanlışlıkla nispi hesaplarsa: AAÜT Üçüncü Kısım dilimleri; maktunun altına inmez, reddedilen miktarı geçemez', 'If the court wrongly calculates a proportional fee: AAÜT Part Three brackets; never below the fixed fee and never above the amount dismissed')}</small></span><span class="v">${minus(e.opposingProportional)}</span>
            <span>${T('Bilirkişi, posta, keşif avansları', 'Court expert, postage and site inspection advances')}</span><span class="v">${minus(e.expenses)}</span>
            <span>${T('Maktu harçlar', 'Fixed court fees')}<small>${T('Başvuru, vekâlet ve ret kararı harcı (2026). Peşin harcın fazlası iade edilir (Harçlar K. m.31)', 'Filing, power of attorney and dismissal decision fees (2026). The excess of the upfront fee is refunded (Fees Law art. 31)')}</small></span><span class="v">${minus(e.fixedCourtFees)}</span>
            ${e.istinafFee > 0 ? `<span>${T('İstinaf başvuru harcı', 'Appeal (istinaf) filing fee')}<small>${T('Bölge mahkemesine başvuru (2026 harç tarifesi)', 'Application to the regional court (2026 fee tariff)')}</small></span><span class="v">${minus(e.istinafFee)}</span>` : ''}
            ${e.istinafHearingFee > 0 ? `<span>${T('İstinaf duruşması – karşı vekâlet', 'Appeal (istinaf) hearing – opposing attorney\'s fee')}<small>${T('2026 AAÜT: bir duruşma 28.000 TL; birden fazla duruşma ya da keşif olursa 55.000 TL', '2026 AAÜT: TL 28,000 for one hearing; TL 55,000 with more than one hearing or a site inspection')}</small></span><span class="v">${minus(e.istinafHearingFee)}</span>` : ''}
            ${e.temyizFee > 0 ? `<span>${T('Temyiz harçları', 'Appeal (temyiz) fees')}<small>${T('Başvuru 3.608,50 TL + Danıştay ya da Yargıtay karar harcı 1.526,20 TL (2026 harç tarifesi)', 'Filing fee TL 3,608.50 + Council of State or Court of Cassation decision fee TL 1,526.20 (2026 fee tariff)')}</small></span><span class="v">${minus(e.temyizFee)}</span>` : ''}
            ${e.temyizHearingFee > 0 ? `<span>${T('Temyiz duruşması – karşı vekâlet', 'Appeal (temyiz) hearing – opposing attorney\'s fee')}<small>${T("2026 AAÜT: Danıştay / Yargıtay'da temyiz duruşması 50.000 TL", '2026 AAÜT: TL 50,000 for a hearing at the Council of State / Court of Cassation')}</small></span><span class="v">${minus(e.temyizHearingFee)}</span>` : ''}
            ${e.otherAppealCosts > 0 ? `<span>${T('Diğer üst mahkeme masrafları', 'Other higher court costs')}<small>${T('Parametrelerde girilen tutar', 'Amount entered in the parameters')}</small></span><span class="v">${minus(e.otherAppealCosts)}</span>` : ''}
          </div>
          <div class="okbox" style="margin-top:12px">
            <b>${T('Kaybedersen üst mahkemeye gidilirse', 'If you lose and the case goes to a higher court')}</b>
            <label class="check"><input type="checkbox" data-ap="istinaf" ${ap.istinaf ? 'checked' : ''}><span>${T('İstinaf (bölge mahkemesi)', 'Appeal (istinaf, regional court)')}</span></label>
            ${ap.istinaf ? `<label class="check" style="margin-left:24px"><input type="checkbox" data-ap="istinafHearing" ${ap.istinafHearing ? 'checked' : ''}><span>${T('İstinafta duruşma olur', 'There is a hearing at the appeal (istinaf)')}</span></label>` : ''}
            <label class="check"><input type="checkbox" data-ap="temyiz" ${ap.temyiz ? 'checked' : ''}><span>${T('Temyiz (Danıştay ya da Yargıtay)', 'Appeal (temyiz, Council of State or Court of Cassation)')}</span></label>
            ${ap.temyiz ? `<label class="check" style="margin-left:24px"><input type="checkbox" data-ap="temyizHearing" ${ap.temyizHearing ? 'checked' : ''}><span>${T('Temyizde duruşma olur', 'There is a hearing at the appeal (temyiz)')}</span></label>` : ''}
            <p class="hint" style="margin:6px 0 0">${T('Duruşma olmazsa karşı tarafa ek vekâlet ücreti çıkmaz, yalnızca harçlar ödenir (temyizde başvuru ve karar harcı). Temyiz her davada açık değildir, dava değerine bağlıdır. Avukatın üst mahkeme için ayrıca ücret istiyorsa onu yukarıdaki sabit ücrete ekle.', 'With no hearing, there is no extra attorney\'s fee for the other side; only the court fees are paid (at temyiz, the filing and decision fees). Temyiz isn\'t available in every case; it depends on the amount in dispute. If your lawyer charges separately for a higher court, add it to the fixed fee above.')}</p>
          </div>
          <p class="hint">${T(`Kendi avukatına ödeyeceğin ${tl(e.ownLawyerFee)} (sabit ücret) bu toplama dahil değil: davayı kazansan da kaybetsen de ödenir. Kazanırsan karşı taraftan alınan vekâlet ücreti de avukatına aittir (Avukatlık K. m.164).`, `The ${tl(e.ownLawyerFee)} you pay your own lawyer (fixed fee) isn't included in this total: it is paid whether you win or lose. If you win, the attorney's fee awarded from the other side also belongs to your lawyer (Attorneys Law art. 164).`)}</p>
          <p class="hint">${T(`Dava açarken peşin harç olarak ${tl(e.upfrontCourtFee)} ödenir. Dava reddedilirse kalan 3/4 istenmez; maktu harcı aşan kısım talep üzerine iade edilir.`, `When filing, ${tl(e.upfrontCourtFee)} is paid as the upfront court fee. If the case is dismissed, the remaining 3/4 isn't charged; the part above the fixed fee is refunded on request.`)}</p>
          <p class="hint">${T("Kaybeden tazminat ödemez; yalnız yargılama giderlerini ve karşı vekâlet ücretini öder. AYM bireysel başvuruda ve AİHM'de karşı tarafa ödeme yoktur. Kaybetme maliyeti senaryodan ve süreden bağımsızdır.", 'The losing side doesn\'t pay compensation; it pays only court costs and the opposing attorney\'s fee. There is no payment to the other side in an individual application to the Constitutional Court (AYM) or at the European Court of Human Rights. The cost of losing doesn\'t depend on the scenario or duration.')}</p>
        </div>
        <h3>${T('Kazanırsan / kaybedersen (bugünkü TL)', 'If you win / if you lose (today\'s TL)')}</h3>
        ${matrix(x => { if (!x) return '–'; const b = be(x.netReal, e.totalMaktuHigh + e.ownLawyerFee); return `<span class="pos">+${short(x.netReal)}</span><br><span class="neg">−${short(e.totalMaktuHigh)}</span>${b != null ? `<br><span class="muted">${T(`en az ${pct(b)}`, `at least ${pct(b)}`)}</span>` : ''}`; })}
        <p class="hint">${T(`Yeşil: kazanılırsa masraflar sonrası net alacağın bugünkü TL karşılığı. Kırmızı: kaybedilirse karşı tarafa ve mahkemeye ödenecek. "En az %": dava açmanın, hiç açmamaya göre kârlı olması için gereken kazanma olasılığı (kendi avukat ücretin iki durumda da ödendiği için hesaba katıldı); nispi senaryoda bu oran ${pct(be(o.netReal, e.totalProportional + e.ownLawyerFee))} olur (seçili senaryo ve süre). Basit beklenen değer hesabıdır, hukuki değerlendirme değildir.`, `Green: if you win, your net claim after costs in today's TL. Red: what you'd pay the other side and the court if you lose. "At least %": the chance of winning needed for filing to pay off compared with not filing (your own lawyer's fee is included because it is paid either way); in the proportional fee scenario this is ${pct(be(o.netReal, e.totalProportional + e.ownLawyerFee))} (for the selected scenario and duration). This is a simple expected-value calculation, not a legal assessment.`)}</p>
        <div class="okbox small">${T("Faiz, enflasyon, kur ve harç varsayımları defterin parametrelerinden gelir (iPhone uygulamasının Ayarlar › Parametreler'i ya da hesap defteri Excel'i). Bunlar webde şimdilik değiştirilemez; yedekle taşınır.", 'Interest, inflation, exchange rate and court fee assumptions come from the ledger\'s parameters (Settings › Parameters in the iPhone app, or the hesap defteri Excel file). They can\'t be changed on the web for now; they move with the backup.')}</div>
        <p class="foot-note">${T('Senaryolar tahmindir; sonuçlar varsayımlar kadar iyidir. Faiz türü, harç ve avukat ücretlerini avukatınla netleştir.', 'Scenarios are estimates; results are only as good as the assumptions. Check the interest type, court fees and lawyer\'s fees with your lawyer.')}</p>`;
    },
    bind() {
      $$('[data-sc]').forEach(b => b.onclick = () => { dava.scenario = b.dataset.sc; render(); });
      $$('[data-yr]').forEach(b => b.onclick = () => { dava.years = +b.dataset.yr; render(); });
      $$('[data-ap]').forEach(c => c.onchange = () => commit(l => {
        const q = l.profiles.find(x => x.id === l.activeProfileID);
        q.parameters.appeals = Object.assign(H.appealPlan(q.parameters), { [c.dataset.ap]: c.checked });
      }, { undo: false }));
      const f = $('#lawForm');
      if (f) f.onsubmit = async e => {
        e.preventDefault();
        const err = $('#lawErr'); err.hidden = true;
        const fixed = numIn($('#lawFixed').value), rate = numIn($('#lawRate').value);
        if (fixed == null || fixed < 0) { err.hidden = false; err.textContent = T('Sabit ücreti TL olarak yaz (ör. 50.000). Yoksa 0 yaz.', 'Enter the fixed fee in TL (e.g. 50,000). If there is none, enter 0.'); return; }
        if (rate == null || rate < 0 || rate > 100) { err.hidden = false; err.textContent = T('Başarı ücretini yüzde olarak yaz (ör. 6). Yoksa 0 yaz.', 'Enter the success fee as a percentage (e.g. 6). If there is none, enter 0.'); return; }
        const offset = $('#lawOffset').checked;
        await commit(l => {
          const q = l.profiles.find(x => x.id === l.activeProfileID);
          q.parameters.lawyerFixedFee = fixed;
          q.parameters.lawyerSuccessRate = Math.round(rate * 1000) / 100000;
          q.parameters.awardedFeeOffset = offset;
        }, { toast: T('Avukat ücreti kaydedildi.', 'Lawyer\'s fee saved.') });
      };
    },
  };

  // ---------- Ayarlar ----------
  VIEWS.ayarlar = {
    html() {
      const p = profile();
      const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
      return `<h1>${T('Ayarlar', 'Settings')}</h1>
        <h2>${T('Kişiler', 'People')}</h2>
        <p class="muted small">${T('Ailenin ya da yakınlarının kayıtlarını ayrı defterlerde tut.', 'Keep the records of your family or people close to you in separate ledgers.')}</p>
        <ul class="list">${ledger.profiles.map(x => `<li><button class="it" data-switch="${esc(x.id)}">
          <span class="av" style="background:${COLORS[(x.colorIndex || 0) % COLORS.length]}">${esc(initials(x.name))}</span>
          <span class="l"><b>${esc(x.name)}</b><small>${records(x.trades.length, x.payments.length)}</small></span>
          <span class="r">${x.id === p.id ? `<span class="tag buy">${T('açık', 'open')}</span>` : ''}</span></button></li>`).join('')}</ul>
        <div class="actions"><button class="btn ghost small" id="addP">${T('Kişi ekle', 'Add a person')}</button><button class="btn ghost small" id="renP">${T(`“${esc(p.name)}” adını değiştir`, `Rename “${esc(p.name)}”`)}</button>${ledger.profiles.length > 1 ? `<button class="btn ghost small" id="delP" style="color:#b23a2e">${T(`“${esc(p.name)}” defterini sil`, `Delete “${esc(p.name)}”'s ledger`)}</button>` : ''}</div>
        <h2>${T('Dava hesabı esası', 'Lawsuit calculation basis')}</h2>
        <div class="seg2" role="group" aria-label="${T('Dava hesabı esası', 'Lawsuit calculation basis')}">
          <button type="button" data-cb="16.09.2026 değeri" aria-pressed="${basis() !== 'Net yatırım'}">${basisLabel('16.09.2026 değeri')}</button>
          <button type="button" data-cb="Net yatırım" aria-pressed="${basis() === 'Net yatırım'}">${basisLabel('Net yatırım')}</button>
        </div>
        <p class="hint">${T(`“${esc(p.name)}” defteri için. iPhone uygulamasındaki Ayarlar › Parametreler'deki seçimle aynıdır ve yedekle taşınır.`, `For “${esc(p.name)}”'s ledger. It is the same as the choice in Settings › Parameters in the iPhone app and moves with the backup.`)}</p>
        <h2>${T('Ana ekrana ekle', 'Add to home screen')}</h2>
        <div class="box small">${standalone ? T('✓ Defter ana ekrandan uygulama gibi açılıyor. İnternet olmadan da açılır.', '✓ The ledger opens from your home screen like an app. It opens offline too.')
          : `${installPrompt ? `<div class="actions" style="margin:0 0 8px"><button class="btn primary small" id="install">${T('Ana ekrana ekle', 'Add to home screen')}</button></div>` : ''}
            ${T("Android'de Chrome'un sağ üstteki <b>⋮</b> menüsünden <b>“Ana ekrana ekle”</b> ya da <b>“Uygulamayı yükle”</b>yi seç. Defter ana ekranda simgeyle durur, uygulama gibi açılır ve internetsiz de çalışır.", 'On Android, choose <b>“Add to Home screen”</b> or <b>“Install app”</b> from the <b>⋮</b> menu at the top right of Chrome. The ledger sits on your home screen with an icon, opens like an app and works offline too.')}`}</div>
        <h2>${T('Fon listesi', 'Fund list')}</h2>
        <div class="box small">${T(`Fon fiyatları ve 16.09 fiyatları: <b>${showDay(catalog.updated)}</b> tarihli liste${catalog.bundled ? ' (sitenin kopyası)' : ''}. Defter açılışta internet varsa günceller.`, `Fund prices and 16 Sep prices: list dated <b>${showDay(catalog.updated)}</b>${catalog.bundled ? ' (the site\'s copy)' : ''}. The ledger updates it on opening when there is internet.`)}
          <div class="actions"><button class="btn ghost small" id="refCat">${T('Şimdi güncelle', 'Update now')}</button></div></div>
        <h2>${T('Gizlilik', 'Privacy')}</h2>
        <div class="box small">${T('Kayıtların yalnızca bu cihazda, bu tarayıcıda durur; hiçbir sunucuya gönderilmez. Hesap, üyelik, çerez ya da reklam yok. Defter internete yalnızca herkese açık fon listesini indirmek için çıkar.', 'Your records stay only on this device, in this browser; they aren\'t sent to any server. No account, sign-up, cookies or ads. The ledger goes online only to download the public fund list.')} <a href="${T('../gizlilik.html', '../en/gizlilik.html')}">${T('Gizlilik', 'Privacy')}</a></div>
        <h2>${T("iPhone ya da iPad'in mi var?", 'Have an iPhone or iPad?')}</h2>
        <div class="box small">${T("Fon Defterim'in iPhone uygulamasında dava hesabı, hatırlatmalar ve otomatik yedek de var. Buradan aldığın yedeği uygulamada açabilirsin.", 'The Fon Defterim iPhone app also has lawsuit calculations, reminders and automatic backups. You can open a backup made here in the app.')} <a href="https://apps.apple.com/app/id6836281635" rel="noopener">${T("App Store'da Fon Defterim", 'Fon Defterim on the App Store')}</a></div>
        <h2>${T('Tehlikeli bölge', 'Danger zone')}</h2>
        <div class="actions"><button class="btn ghost small" id="eraseAll" style="color:#b23a2e">${T('Bu cihazdaki defteri sıfırla', 'Reset the ledger on this device')}</button></div>
        <p class="foot-note">${T('Fon Defterim · Hukuki ya da yatırım tavsiyesi değildir.', 'Fon Defterim · Not legal or investment advice.')}</p>`;
    },
    bind() {
      $$('[data-switch]').forEach(b => b.onclick = () => commit(l => { l.activeProfileID = b.dataset.switch; }, { noCount: true }));
      $$('[data-cb]').forEach(b => b.onclick = () => commit(l => { const p = l.profiles.find(x => x.id === l.activeProfileID); p.parameters.claimBasis = b.dataset.cb; }, { toast: T('Dava hesabı esası değişti.', 'Lawsuit calculation basis changed.'), undo: false }));
      $('#addP').onclick = addPerson;
      $('#renP').onclick = async () => {
        const name = await dialog({ title: T('Adı değiştir', 'Rename'), input: { label: T('Ad', 'Name'), value: profile().name, max: 60 }, ok: T('Kaydet', 'Save'), cancel: T('Vazgeç', 'Cancel') });
        if (name && name.trim()) commit(l => { l.profiles.find(x => x.id === l.activeProfileID).name = name.trim(); }, { toast: T('Ad değişti.', 'Name changed.'), undo: false });
      };
      const del = $('#delP');
      if (del) del.onclick = async () => {
        const p = profile();
        const ok = await dialog({ title: T(`“${p.name}” defteri silinsin mi?`, `Delete “${p.name}”'s ledger?`), body: T(`${p.trades.length} işlem ve ${p.payments.length} ödeme silinir. Hemen ardından “Geri al” ile vazgeçebilirsin.`, `${records(p.trades.length, p.payments.length).replace(' · ', ' and ')} will be deleted. You can change your mind right after with “Undo”.`), ok: T('Sil', 'Delete'), cancel: T('Vazgeç', 'Cancel'), danger: true });
        if (ok) commit(l => { l.profiles = l.profiles.filter(x => x.id !== p.id); l.activeProfileID = l.profiles[0].id; }, { toast: T(`“${p.name}” silindi.`, `“${p.name}” deleted.`) });
      };
      const ins = $('#install');
      if (ins) ins.onclick = async () => { installPrompt.prompt(); await installPrompt.userChoice.catch(() => null); installPrompt = null; render(); };
      $('#refCat').onclick = async () => { const ok = await refreshCatalog(true); toast(ok ? T('Fon listesi güncellendi.', 'Fund list updated.') : (navigator.onLine ? T('Liste zaten güncel.', 'The list is already up to date.') : T('İnternet yok; saklı liste kullanılıyor.', 'No internet; using the saved list.'))); render(); };
      $('#eraseAll').onclick = async () => {
        const ok = await dialog({ title: T('Defter sıfırlansın mı?', 'Reset the ledger?'), body: T('Bu cihazdaki tüm kişiler ve kayıtlar silinir. Defterin şimdiki hâli otomatik kopya olarak saklanır (Yedek › Otomatik kopyalar). Yedek dosyaların etkilenmez.', 'All people and records on this device will be deleted. The current state of the ledger is kept as an automatic copy (Backup › Automatic copies). Your backup files aren\'t affected.'), ok: T('Sıfırla', 'Reset'), cancel: T('Vazgeç', 'Cancel'), danger: true });
        if (!ok) return;
        await D.snapshot(ledger, 'Defteri sıfırlamadan önce');
        const fresh = D.newLedger(); fresh.acceptedDisclaimer = true;
        commit(l => { Object.keys(l).forEach(k => delete l[k]); Object.assign(l, fresh); }, { toast: T('Defter sıfırlandı.', 'Ledger reset.'), go: '#ozet' });
      };
    },
  };
  async function addPerson() {
    const name = await dialog({ title: T('Kişi ekle', 'Add a person'), body: T('ör. Annem, Eşim', 'e.g. Mum, My partner'), input: { label: T('Ad', 'Name'), max: 60 }, ok: T('Ekle', 'Add'), cancel: T('Vazgeç', 'Cancel') });
    if (!name || !name.trim()) return;
    commit(l => { const p = D.newProfile(name.trim(), l.profiles.length % COLORS.length); l.profiles.push(p); l.activeProfileID = p.id; }, { toast: T(`“${name.trim()}” eklendi.`, `“${name.trim()}” added.`), undo: false });
  }

  // Üstteki kişi düğmesi: hızlı geçiş
  $('#who').onclick = async () => {
    const dlg = $('#dlg');
    dlg.innerHTML = `<div class="in"><h2>${T('Kimin defteri?', 'Whose ledger?')}</h2><ul class="list">${ledger.profiles.map(x => `<li><button class="it" data-pick="${esc(x.id)}" type="button">
      <span class="av" style="background:${COLORS[(x.colorIndex || 0) % COLORS.length]}">${esc(initials(x.name))}</span><span class="l"><b>${esc(x.name)}</b><small>${records(x.trades.length, x.payments.length)}</small></span>${x.id === ledger.activeProfileID ? `<span class="tag buy">${T('açık', 'open')}</span>` : ''}</button></li>`).join('')}</ul>
      <div class="actions"><button class="btn ghost" type="button" id="pickAdd">${T('Kişi ekle', 'Add a person')}</button><button class="btn primary" type="button" id="pickClose">${T('Kapat', 'Close')}</button></div></div>`;
    dlg.onclose = null;
    dlg.showModal();
    $$('[data-pick]', dlg).forEach(b => b.onclick = () => { dlg.close(); if (b.dataset.pick !== ledger.activeProfileID) commit(l => { l.activeProfileID = b.dataset.pick; }, { noCount: true }); });
    $('#pickAdd', dlg).onclick = () => { dlg.close(); setTimeout(addPerson, 50); };
    $('#pickClose', dlg).onclick = () => dlg.close();
  };

  // ---------- İlk açılış ----------
  async function welcome() {
    const ok = await dialog({
      title: T('Fon Defterim web defteri', 'Fon Defterim web ledger'),
      body: T(`<p>Tasfiyedeki fonlardaki işlemlerini ve ödemelerini kaydet; net yatırımını, 16.09.2026 değerini ve kalan alacağını gör.</p>
        <p><b>Kayıtların yalnızca bu cihazda kalır</b>, hiçbir yere gönderilmez. Bu yüzden arada bir <b>yedek al</b>.</p>
        <p class="small">Hukuki ya da yatırım tavsiyesi değildir. Resmî tutarları tasfiye süreci belirler; buradaki rakamlar kontrol amaçlıdır.</p>`,
        `<p>Record your trades and payments in funds under liquidation; see your net investment, value on 16 Sep 2026 and remaining claim.</p>
        <p><b>Your records stay only on this device</b> and aren't sent anywhere. That's why you should <b>make a backup</b> now and then.</p>
        <p class="small">This is not legal or investment advice. Official amounts are set by the liquidation process; the figures here are for checking only.</p>`),
      ok: T('Anladım, başla', 'Got it, let\'s start'),
    });
    void ok;
    await commit(l => { l.acceptedDisclaimer = true; }, { noCount: true });
  }

  async function start() {
    try {
      ledger = await D.load();
      meta = await D.meta();
      catalog = (await D.loadCatalog()) || bundledCatalog();
    } catch (e) {
      app.innerHTML = `<div class="warnbox"><b>${T('Defter açılamadı.', 'The ledger couldn\'t open.')}</b> ${esc(e.message || e)}<br>${T("Gizli sekmede ya da çok eski bir tarayıcıda olabilirsin. Chrome'un normal sekmesinde aç.", 'You may be in a private tab or a very old browser. Open it in a normal Chrome tab.')}</div>`;
      return;
    }
    const first = !ledger;
    if (first) { ledger = D.newLedger(); await D.save(ledger, { noCount: true }); meta = await D.meta(); }
    render();
    window.addEventListener('hashchange', render);
    if (first || !ledger.acceptedDisclaimer) welcome();
    refreshCatalog().then(changed => { if (changed) render(); });
    refreshTufe().then(changed => { if (changed) render(); });
    window.addEventListener('online', () => refreshCatalog().then(c => { if (c) render(); }));
  }

  // Ana ekrana ekleme ve internetsiz açılış
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; if (route().name === 'ayarlar') render(); });
  window.addEventListener('appinstalled', () => { installPrompt = null; D.persist(); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
    let hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => { /* internetsiz açılış olmadan da çalışır */ });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) { hadController = true; return; }
      toast(T('Defterin yeni sürümü hazır.', 'A new version of the ledger is ready.'), () => location.reload());
      const b = $('#toast button'); if (b) b.textContent = T('Yenile', 'Refresh');
    });
  }

  start();
})();
