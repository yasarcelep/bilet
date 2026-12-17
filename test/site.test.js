'use strict';
// The landing page: the build embeds the current script, and the page itself
// is usable with a keyboard and a screen reader.

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { build, SRC, PREVIEW } = require('../scripts/build');

describe('tanıtım sayfası', () => {
  let out, dom, doc;
  before(async () => {
    out = await build(fs.mkdtempSync(path.join(os.tmpdir(), 'site-')));
    dom = new JSDOM(fs.readFileSync(path.join(out, 'index.html'), 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true });
    doc = dom.window.document;
  });

  it('sayfaya yalnız kodun ilk satırlarını koyar, tamamını kurulabilir dosya olarak yazar', () => {
    const src = fs.readFileSync(SRC, 'utf8');
    const pre = doc.getElementById('code');
    assert.equal(pre.textContent, src.split('\n').slice(0, PREVIEW).join('\n'), 'only a preview in the page');
    assert.equal(pre.dataset.src, 'ebilet-koltuk-bulucu.user.js');
    assert.equal(+pre.dataset.lines, src.replace(/\n$/, '').split('\n').length);
    assert.equal(doc.getElementById('meta').textContent, `v${src.match(/@version\s+(\S+)/)[1]} • ${pre.dataset.lines} satır`);
    assert.ok(fs.statSync(path.join(out, 'index.html')).size < 60000, 'the page stays light');
    assert.match(doc.head.innerHTML, /rel="stylesheet" media="print" onload=/, 'fonts do not hold the page');
    assert.equal(fs.readFileSync(path.join(out, 'ebilet-koltuk-bulucu.user.js'), 'utf8'), src);
    const links = [...doc.querySelectorAll('a[href="ebilet-koltuk-bulucu.user.js"]')];
    assert.equal(links.length, 1, 'one install link');
    assert.ok(links[0].closest('#p-tm'), 'only inside the Tampermonkey tab');
  });

  it('dili, başlığı, ana bölgesi ve atlama bağlantısı var', () => {
    assert.equal(doc.documentElement.lang, 'tr');
    assert.match(doc.title, /^bilet — /);
    assert.equal(doc.querySelector(".logo").textContent, "bilet");
    assert.equal(doc.querySelector(".logo i"), null, "no logo mark");
    assert.ok(doc.querySelector('meta[name=description]').content);
    assert.equal(doc.querySelector('a.skip').getAttribute('href'), '#main');
    assert.ok(doc.querySelector('main#main'));
    assert.equal(doc.querySelector('h1') != null, true);
    for (const k of ['og:title', 'og:description', 'og:type', 'og:locale']) assert.ok(doc.querySelector(`meta[property="${k}"]`)?.content, k);
    assert.equal(doc.querySelector('meta[name="twitter:card"]').content, 'summary');
    assert.equal(doc.querySelector('meta[property="og:url"]').content, 'https://bilet.sarman.tools/');
    assert.equal(doc.querySelector('link[rel=canonical]').href, 'https://bilet.sarman.tools/');
    assert.doesNotMatch(doc.documentElement.outerHTML, /VOICE|claude:/, 'no leftovers from the design tool');
  });

  it('örnek görünüm gerçek panelden alınır', () => {
    const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
    const tpl = html.match(/<div inert><template shadowrootmode="open">([\s\S]*?)<\/template><\/div>/);
    assert.ok(tpl, 'sample is in a declarative shadow root, not clickable');
    const sample = new JSDOM(`<body>${tpl[1]}</body>`).window.document;
    assert.ok(sample.querySelector('style').textContent.includes('.card{'), "the panel's own CSS");
    assert.equal(sample.querySelector('h2').textContent, 'bilet');
    assert.equal(sample.querySelector('[role=tab][aria-selected=true]').id, 'bilet-tab-routes');
    assert.match(sample.body.textContent, /Yer bulundu · \d+ arama/);
    assert.match(sample.body.textContent, /Kalkış saati: tüm gün/);
    assert.doesNotMatch(sample.body.textContent, /Hedefler/);
    assert.match(sample.body.textContent, /₺440/);
    assert.match(sample.body.textContent, /18:05 → 22:35/);
  });

  it('görsellerin metin karşılığı var', () => {
    const mock = doc.querySelector('.panel[role=img]');
    assert.match(mock.getAttribute('aria-label'), /Ankara Gar → İstanbul.*Aramalar bitti.*₺440.*Eskişehir'de aynı trende koltuk değiştiriliyor/);
    const rails = [...doc.querySelectorAll('.rail')];
    assert.ok(rails.length >= 2);
    for (const r of rails) assert.ok(r.getAttribute('role') === 'img' && r.getAttribute('aria-label'), 'rail has alt text');
    for (const i of doc.querySelectorAll('img')) assert.ok(i.hasAttribute('alt'));
  });

  it('kurulum sekmeleri klavyeyle çalışır', () => {
    const tm = doc.getElementById('t-tm'), con = doc.getElementById('t-console');
    assert.equal(doc.getElementById(con.getAttribute('aria-controls')).getAttribute('role'), 'tabpanel');
    assert.equal(con.getAttribute('aria-selected'), 'true', 'console is the default');
    assert.equal(doc.getElementById('p-tm').hidden, true);
    assert.equal(tm.tabIndex, -1);
    con.focus();
    con.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal(doc.activeElement, tm);
    assert.equal(tm.getAttribute('aria-selected'), 'true');
    assert.equal(doc.getElementById('p-tm').hidden, false);
    assert.equal(doc.getElementById('p-console').hidden, true);
  });

  it('konsol tek seferlik olduğunu söyler, kalıcı kurulum için Tampermonkey sekmesine götürür', () => {
    const con = doc.getElementById('p-console').textContent;
    assert.match(doc.getElementById('t-console').textContent, /Tek seferlik/);
    assert.match(doc.getElementById('t-tm').textContent, /Kalıcı/);
    assert.match(con, /Konsol, her tarayıcıda olan geliştirici penceresi/);
    assert.match(con, /Sekmeyi kapatınca ya da yenileyince panel de kod da gider/);
    assert.doesNotMatch(con, /Sayfa yenilenince kodu tekrar yapıştırman gerekir/);
    doc.getElementById('t-console').click();
    doc.getElementById('toTm').click();
    assert.equal(doc.getElementById('t-tm').getAttribute('aria-selected'), 'true');
    assert.equal(doc.getElementById('p-tm').hidden, false);
    assert.equal(doc.activeElement, doc.getElementById('t-tm'));
  });

  it('sayfadaki rakamlar örnek paneldeki en iyi rotayla aynı', () => {
    const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
    assert.doesNotMatch(html, /\{\{\w+\}\}/, 'every placeholder filled');
    assert.equal(doc.querySelector('.found').textContent, 'Yer varDolu görünen trende, 2 biletle');
    assert.ok(!doc.querySelector('.found').closest('[role=img]'), 'badge is read as text, outside the picture');
    const cards = [...doc.querySelectorAll('.cmp')].map((c) => c.textContent);
    assert.match(cards[0], /^ebilet'in gösterdiği18:05 treni/);
    const rails = [...doc.querySelectorAll('.cmp .rail')];
    assert.deepEqual(rails.map((r) => r.getAttribute('aria-label')),
      ['Ankara → İstanbul: dolu.', "Ankara → Eskişehir: 1 koltuk boş. Eskişehir'de koltuğunu değiştir. Eskişehir → İstanbul: 1 koltuk boş."], 'one line each');
    assert.deepEqual(rails.map((r) => [...r.querySelectorAll('.badge')].map((b) => b.textContent)), [['Dolu'], ['1 koltuk boş', '1 koltuk boş']]);
    assert.equal(rails[1].querySelector('.sw').textContent, '⇄ koltuğunu değiştir');
    assert.doesNotMatch(cards.join(' ') + doc.querySelector('.found').textContent, /₺/, 'no made-up fares in the page text');
    assert.match(doc.querySelector('.cap').textContent, /uydurma verilerle\. Fiyatlar gerçek değil/);
    const label = doc.querySelector('.panel').getAttribute('aria-label');
    assert.match(label, /^Panel örneği, uydurma verilerle/);
    assert.match(label, /Aramalar bitti: 3 \/ 3 arama yapıldı/);
    assert.match(label, /en ucuz rota ₺440: 18:05 kalkış.*22:35 varış, 2 bilet, aynı tren/i);
  });

  it('kod kutusu katlı açılır, açınca kodu bir kez çeker, kopyalama hep tüm kodu alır', async () => {
    const pre = doc.getElementById('code'), more = doc.getElementById('more');
    const src = fs.readFileSync(SRC, 'utf8');
    const lines = src.replace(/\n$/, '').split('\n').length;
    const fetched = [];
    dom.window.fetch = async (u) => { fetched.push(u); return { ok: true, text: async () => src }; };
    assert.ok(pre.classList.contains('folded'));
    assert.equal(more.getAttribute('aria-expanded'), 'false');
    assert.equal(more.getAttribute('aria-controls'), 'code');
    assert.equal(more.textContent, `Kodun tamamını göster (${lines} satır)`);
    more.click();
    for (let i = 0; i < 50 && pre.classList.contains('folded'); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(!pre.classList.contains('folded'));
    assert.equal(pre.textContent, src.replace(/\n$/, ''), 'the whole code once opened');
    assert.deepEqual(fetched, ['ebilet-koltuk-bulucu.user.js']);
    assert.equal(more.getAttribute('aria-expanded'), 'true');
    assert.equal(more.textContent, 'Kodu katla');
    more.click();
    assert.ok(pre.classList.contains('folded'));
    let copied = '';
    Object.defineProperty(dom.window.navigator, 'clipboard', { value: { writeText: async (t) => { copied = t; } }, configurable: true });
    doc.getElementById('copy').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(copied, fs.readFileSync(SRC, 'utf8').replace(/\n$/, ''));
    copied = '';
    const step = doc.querySelector('#p-console .steps li #copyStep');
    assert.ok(step, 'the first console step copies the code itself');
    step.click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(copied, fs.readFileSync(SRC, 'utf8').replace(/\n$/, ''));
  });

  it('kullanım adımları kodu çalıştırdıktan sonrasını anlatır, diğer trenlere bakılmadığını söyler', () => {
    const h2 = [...doc.querySelectorAll('h2')].map((h) => h.textContent);
    assert.ok(h2.includes('Kodu çalıştırdıktan sonra') && !h2.includes('Panelde'));
    const steps = [...doc.querySelectorAll('h2 ~ .steps')].map((o) => o.textContent).join(' ');
    assert.match(steps, /öbür trenlere bakmadan durur.*Başka saatlere de bak/);
  });

  it('dış bağlantılar yeni sekmede açılır ve bunu ekran okuyucuya söyler', () => {
    const outer = [...doc.querySelectorAll('a[href]')].filter((a) => !a.getAttribute('href').startsWith('#'));
    assert.ok(outer.length >= 8);
    for (const a of outer) {
      assert.equal(a.target, '_blank', a.href);
      assert.match(a.rel, /noopener/, a.href);
      assert.match(a.querySelector('.vh')?.textContent || '', /yeni sekmede/, a.href);
    }
    assert.equal(doc.querySelector('#p-console a').getAttribute('href'), 'https://ebilet.tcddtasimacilik.gov.tr/');
  });

  it('metin: sorun önce, TCDD notu üstte, güncel engelli koltuğu bilgisi, kopuk Enter eki yok', () => {
    assert.match(doc.querySelector('.eyebrow').textContent, /TCDD Taşımacılık ile bağlantısı yoktur/);
    assert.equal(doc.querySelector('h1').textContent, 'Dolu görünen trende yer bul.');
    assert.match(doc.querySelector('.lead').textContent, /^ebilet, yolun başından sonuna boş tek bir koltuk yoksa/);
    assert.ok(doc.querySelector('.hero #compare .rail'), 'the rail picture is in the hero');
    assert.match(doc.querySelector('.hero .warn[role=note]').textContent, /^⚠ Aktarma senin sorumluluğunda.*sorumluluğu bilet'te değil/);
    assert.ok(!doc.querySelector('.hero .panel'), 'the panel sample is below, not in the hero');
    assert.deepEqual([...doc.querySelectorAll('.trust li')].map((l) => l.textContent.replace(' (yeni sekmede açılır)', '')),
      ['Ücretsiz', 'Kaynak kodu ortada (SSPL-1.0)', 'Kurulum gerekmez', 'Veri tarayıcında kalır', 'Erişilebilir: WCAG 2.2 AA hedefli']);
    const a11y = doc.querySelector('.trust a[href="#erisilebilirlik"]');
    assert.equal(doc.getElementById('erisilebilirlik').querySelector('h3').textContent, 'Erişilebilir', 'the accessibility item links to its card');
    assert.ok(a11y);
    assert.match(doc.getElementById('erisilebilirlik').textContent, /henüz denenmedi/, 'says what was not tested');
    assert.doesNotMatch(doc.body.textContent, /açık kaynak|open source/i);
    const feat = doc.querySelector('.feat').textContent;
    assert.match(feat, /Ayarlar'dan açılabilir/);
    assert.doesNotMatch(feat, /hesaba katılmaz/);
    assert.doesNotMatch(doc.querySelector('main').innerHTML, /<\/kbd>'/, 'no suffix glued to a key');
    assert.doesNotMatch(fs.readFileSync(SRC, 'utf8'), /Enter\\?'(a|e)\b/, 'the panel says "Enter tuşuna" too');
  });

  it('kod henüz çekilmemişken de kopyalama tüm kodu alır; çekilemezse dosyaya bağlantı verir', async () => {
    const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
    const src = fs.readFileSync(SRC, 'utf8');
    const fresh = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
      w.fetch = async () => ({ ok: true, text: async () => src });
    } });
    let copied = '';
    Object.defineProperty(fresh.window.navigator, 'clipboard', { value: { writeText: async (t) => { copied = t; } }, configurable: true });
    fresh.window.document.getElementById('copyTop').click();
    for (let i = 0; i < 50 && !copied; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(copied, src.replace(/\n$/, ''));
    const down = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
      w.fetch = async () => ({ ok: false, status: 503, text: async () => '' });
    } });
    Object.defineProperty(down.window.navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
    down.window.document.getElementById('copy').click();
    const msg = down.window.document.getElementById('copymsg');
    for (let i = 0; i < 50 && !msg.textContent; i++) await new Promise((r) => setTimeout(r, 10));
    assert.match(msg.textContent, /Kod yüklenemedi\. Dosyayı aç/);
    assert.equal(msg.querySelector('a').getAttribute('href'), 'ebilet-koltuk-bulucu.user.js');
  });

  it('Tampermonkey güncellemeleri siteden: .meta.js yalnız başlık, sürüm kodla aynı', () => {
    const src = fs.readFileSync(SRC, 'utf8');
    const meta = fs.readFileSync(path.join(out, 'ebilet-koltuk-bulucu.meta.js'), 'utf8');
    assert.match(meta, /^\/\/ ==UserScript==\n[\s\S]*\/\/ ==\/UserScript==\n$/);
    assert.ok(src.startsWith(meta));
    assert.match(meta, /@updateURL\s+https:\/\/bilet\.sarman\.tools\/ebilet-koltuk-bulucu\.meta\.js\n/);
    assert.match(meta, /@downloadURL\s+https:\/\/bilet\.sarman\.tools\/ebilet-koltuk-bulucu\.user\.js\n/);
    assert.equal(src.match(/const VERSION = '([^']+)'/)[1], src.match(/@version\s+(\S+)/)[1], 'VERSION and @version agree');
  });

  it('favicon var; başlıklar seviye atlamaz', () => {
    for (const l of doc.querySelectorAll('link[rel=icon], link[rel=apple-touch-icon]')) {
      assert.ok(fs.existsSync(path.join(out, l.getAttribute('href'))), l.getAttribute('href'));
    }
    assert.ok(fs.existsSync(path.join(out, 'favicon.ico')), 'browsers ask for /favicon.ico');
    let prev = 1;
    for (const hd of doc.querySelectorAll('main h1, main h2, main h3, main h4, h1, h2, h3, h4')) {
      const n = +hd.tagName[1];
      assert.ok(n <= prev + 1, `${hd.tagName} "${hd.textContent}" after h${prev}`);
      prev = n;
    }
  });

  it('LLM\'ler ve arama motorları için: llms.txt, robots.txt, sitemap, yapılandırılmış veri', () => {
    const src = fs.readFileSync(SRC, 'utf8');
    const llms = fs.readFileSync(path.join(out, 'llms.txt'), 'utf8');
    assert.match(llms, /^# bilet\n\n> /, 'llms.txt: a title and a summary line');
    assert.match(llms, /https:\/\/bilet\.sarman\.tools\/ebilet-koltuk-bulucu\.user\.js/);
    assert.doesNotMatch(llms, /açık kaynak|open source/i);
    // Without a charset, browsers read the Turkish letters as Latin-1 (gÃ¶rÃ¼nen).
    const headers = fs.readFileSync(path.join(out, '_headers'), 'utf8');
    for (const f of ['llms.txt', 'robots.txt', 'sitemap.xml', 'ebilet-koltuk-bulucu.user.js', 'ebilet-koltuk-bulucu.meta.js']) {
      assert.match(headers, new RegExp(`^/${f.replace(/\./g, '\\.')}\\n  Content-Type: [^\\n]*; charset=utf-8$`, 'm'), `${f}: charset=utf-8`);
    }
    assert.match(fs.readFileSync(path.join(out, 'robots.txt'), 'utf8'), /Allow: \/[\s\S]*Sitemap: https:\/\/bilet\.sarman\.tools\/sitemap\.xml/);
    assert.match(fs.readFileSync(path.join(out, 'sitemap.xml'), 'utf8'), /<loc>https:\/\/bilet\.sarman\.tools\/<\/loc>/);
    const ld = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent);
    assert.equal(ld['@type'], 'SoftwareApplication');
    assert.equal(ld.license, 'https://spdx.org/licenses/SSPL-1.0.html');
    assert.match(src, /^\/\/ @license\s+SSPL-1\.0$/m);
    assert.equal(ld.softwareVersion, src.match(/@version\s+(\S+)/)[1]);
    assert.equal(doc.querySelector('link[rel=alternate][type="text/markdown"]').getAttribute('href'), '/llms.txt');
  });

  it('altbilgide lisans ve kaynak kodu bağlantısı var', () => {
    const links = [...doc.querySelectorAll('footer a')].map((a) => [a.textContent.replace(' (yeni sekmede açılır)', ''), a.href]);
    assert.deepEqual(links, [
      ['SSPL-1.0', 'https://github.com/yasarcelep/bilet/blob/main/LICENSE'],
      ['github.com/yasarcelep/bilet', 'https://github.com/yasarcelep/bilet'],
    ]);
  });

  it('kopyalama sonucu ekran okuyucuya duyurulur', async () => {
    Object.defineProperty(dom.window.navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
    doc.getElementById('copyTop').click();
    const msg = doc.getElementById('copymsg');
    for (let i = 0; i < 50 && !msg.textContent; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(msg.getAttribute('role'), 'status');
    assert.match(msg.textContent, /kopyala/i);
  });
});
