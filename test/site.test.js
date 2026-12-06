'use strict';
// The landing page: the build embeds the current script, and the page itself
// is usable with a keyboard and a screen reader.

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { build, SRC } = require('../scripts/build');

describe('tanıtım sayfası', () => {
  let out, dom, doc;
  before(async () => {
    out = await build(fs.mkdtempSync(path.join(os.tmpdir(), 'site-')));
    dom = new JSDOM(fs.readFileSync(path.join(out, 'index.html'), 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true });
    doc = dom.window.document;
  });

  it('build scripti hem sayfaya gömer hem de kurulabilir dosya olarak yazar', () => {
    const src = fs.readFileSync(SRC, 'utf8');
    assert.equal(doc.getElementById('code').textContent, src.replace(/\n$/, ''));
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
    assert.match(sample.body.textContent, /Duraklatıldı/);
    assert.match(sample.body.textContent, /Sıradaki arama/);
    assert.match(sample.body.textContent, /Kalkış saati: tüm gün/);
    assert.doesNotMatch(sample.body.textContent, /Hedefler/);
    assert.match(sample.body.textContent, /₺440/);
    assert.match(sample.body.textContent, /18:05 → 22:35/);
  });

  it('görsellerin metin karşılığı var', () => {
    const mock = doc.querySelector('.panel[role=img]');
    assert.match(mock.getAttribute('aria-label'), /Ankara Gar → İstanbul.*sıradaki arama.*₺440.*Eskişehir'de aynı trende koltuk değiştiriliyor/);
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
    assert.match(label, /Aramalar duraklatılmış: \d+ \/ \d+ arama yapıldı/);
    const shown = html.match(/Sıradaki arama: ([^<]+)</)[1];
    assert.ok(label.includes(`sıradaki arama ${shown}.`), 'the same next search as in the picture');
    assert.match(label, /en ucuz rota ₺440: 18:05 kalkış.*22:35 varış, 2 bilet, aynı tren/i);
  });

  it('kod kutusu katlı açılır, düğmeyle açılıp kapanır, kopyalama hep tüm kodu alır', async () => {
    const pre = doc.getElementById('code'), more = doc.getElementById('more');
    const lines = fs.readFileSync(SRC, 'utf8').replace(/\n$/, '').split('\n').length;
    assert.ok(pre.classList.contains('folded'));
    assert.equal(more.getAttribute('aria-expanded'), 'false');
    assert.equal(more.getAttribute('aria-controls'), 'code');
    assert.equal(more.textContent, `Kodun tamamını göster (${lines} satır)`);
    more.click();
    assert.ok(!pre.classList.contains('folded'));
    assert.equal(more.getAttribute('aria-expanded'), 'true');
    assert.equal(more.textContent, 'Kodu katla');
    more.click();
    assert.ok(pre.classList.contains('folded'));
    let copied = '';
    Object.defineProperty(dom.window.navigator, 'clipboard', { value: { writeText: async (t) => { copied = t; } }, configurable: true });
    doc.getElementById('copy').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(copied, fs.readFileSync(SRC, 'utf8').replace(/\n$/, ''));
  });

  it('metin: sorun önce, TCDD notu üstte, güncel engelli koltuğu bilgisi, kopuk Enter eki yok', () => {
    assert.match(doc.querySelector('.eyebrow').textContent, /TCDD Taşımacılık ile bağlantısı yoktur/);
    assert.equal(doc.querySelector('h1').textContent, 'Dolu görünen trende yer bul.');
    assert.match(doc.querySelector('.lead').textContent, /^ebilet, yolun başından sonuna boş tek bir koltuk yoksa/);
    assert.ok(doc.querySelector('.hero #compare .rail'), 'the rail picture is in the hero');
    assert.match(doc.querySelector('.hero .warn[role=note]').textContent, /^⚠ Aktarma senin sorumluluğunda.*sorumluluğu bilet'te değil/);
    assert.ok(!doc.querySelector('.hero .panel'), 'the panel sample is below, not in the hero');
    assert.deepEqual([...doc.querySelectorAll('.trust li')].map((l) => l.textContent),
      ['Ücretsiz', 'Özgür yazılım (GPL-3.0)', 'Kurulum gerekmez', 'Veri tarayıcında kalır', 'Erişilebilir: WCAG 2.2 AA hedefli']);
    const a11y = doc.querySelector('.trust a[href="#erisilebilirlik"]');
    assert.ok(doc.getElementById('erisilebilirlik').querySelector('h2').textContent === 'Erişilebilirlik', 'the accessibility item links to its section');
    assert.ok(a11y);
    assert.match(doc.getElementById('erisilebilirlik').textContent, /Bilinen sınırlar:.*henüz denenmedi/, 'says what was not tested');
    assert.doesNotMatch(doc.body.textContent, /açık kaynak|open source/i);
    const feat = doc.querySelector('.feat').textContent;
    assert.match(feat, /Ayarlar'dan açılabilir/);
    assert.doesNotMatch(feat, /hesaba katılmaz/);
    assert.doesNotMatch(doc.querySelector('main').innerHTML, /<\/kbd>'/, 'no suffix glued to a key');
    assert.doesNotMatch(fs.readFileSync(SRC, 'utf8'), /Enter\\?'(a|e)\b/, 'the panel says "Enter tuşuna" too');
  });

  it('altbilgide lisans ve kaynak kodu bağlantısı var', () => {
    const links = [...doc.querySelectorAll('footer a')].map((a) => [a.textContent, a.href]);
    assert.deepEqual(links, [
      ['GPL-3.0', 'https://github.com/yasarcelep/bilet/blob/main/LICENSE'],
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
