'use strict';
// Accessibility of the panel: keyboard focus that survives redraws, the tabs
// pattern, names that match what is on screen (voice control), screen-reader
// announcements and the optional speech.

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const H = require('./helpers');

const live = (win) => H.root(win).querySelector('[role=status]').textContent;
const alert = (win) => H.root(win).querySelector('[role=alert]').textContent;
const focused = (win) => H.root(win).activeElement;

/** A speechSynthesis stand-in that records what it was asked to say. */
function fakeSpeech(voices) {
  return (win) => {
    const spoken = [];
    win.SpeechSynthesisUtterance = function (text) { this.text = text; };
    win.speechSynthesis = {
      getVoices: () => voices,
      speak: (u) => spoken.push(u),
      cancel: () => {},
      addEventListener: () => {},
    };
    win.__spoken = spoken;
  };
}
const LOCAL_TR = { name: 'Yelda', lang: 'tr-TR', localService: true };
const NETWORK_TR = { name: 'Google Türkçe', lang: 'tr-TR', localService: false };

describe('erişilebilirlik', () => {
  let server;
  before(async () => { server = await H.startServer(); });
  after(() => server.close());
  beforeEach(() => server.reset());

  it('panel adlandırılmış bir bölge, başlıkları ve dili var', async () => {
    const win = await H.openPage(server);
    const card = H.root(win).querySelector('.card');
    assert.equal(card.getAttribute('aria-label'), 'Koltuk Bulucu');
    assert.equal(H.root(win).querySelector('h2').textContent, 'Koltuk Bulucu');
    assert.equal(win.document.getElementById('tcdd-split-panel').lang, 'tr');
  });

  it('arama sonucu ekran okuyucuya duyurulur', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    await H.waitFor(() => live(win), 'announcement');
    assert.equal(live(win), 'Ankara Gar → Bozüyük YHT: 5 tren, hepsi dolu.');
    H.tick(win, '18:30');
    await H.search(win, server, 'ANK', 'ESK');
    await H.waitFor(() => /Eskişehir/.test(live(win)), 'second announcement');
    assert.equal(live(win), 'Ankara Gar → Eskişehir: 5 tren, hepsi dolu. Henüz rota yok. Sıradaki arama: Ankara Gar → Polatlı YHT.');
  });

  it('site hata verince duyuru acil (alert) olarak yapılır', async () => {
    server.scenario.failOnce.add('ANK>BOZ');
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    await H.waitFor(() => alert(win), 'alert');
    assert.match(alert(win), /yanıt vermedi \(HTTP 500/);
  });

  it('panel yeniden çizilince klavye odağı aynı düğmede kalır', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    const fill = H.all(win, '.next .btn').find((b) => H.textOf(b) === 'Formu doldur');
    fill.focus();
    await H.search(win, server, 'ANK', 'ESK');      // a search redraws the whole panel
    assert.equal(focused(win).dataset.k, 'fill');
    assert.notEqual(focused(win), fill, 'a new button, but focus moved to it');
  });

  it('tik atınca odak aynı seferde kalır ve durum okunur', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.openTab(win, 'Seferler');
    H.rowAt(win, '17:25').focus();
    H.rowAt(win, '17:25').dispatchEvent(new win.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    assert.equal(focused(win), H.rowAt(win, '17:25'));
    assert.equal(focused(win).getAttribute('aria-checked'), 'true');
    assert.equal(focused(win).querySelector('.box').getAttribute('aria-hidden'), 'true');
  });

  it('arama sonrası yeniden çizim odağı ebilet formundan çalmaz', async () => {
    const win = await H.openPage(server, { form: true });
    await H.search(win, server, 'ANK', 'BOZ');
    const sb = win.document.getElementById('searchSeferButton');
    sb.focus();
    await H.search(win, server, 'ANK', 'POL');
    assert.equal(win.document.activeElement, sb);
  });

  it('sekmeler WAI-ARIA kalıbında: ok tuşları, tabpanel bağlantısı, tek sekme durağı', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    const tabs = () => H.all(win, '[role=tab]');
    assert.deepEqual(tabs().map((t) => t.tabIndex), [-1, 0, -1], 'only the open tab is in the tab order');
    const panel = H.root(win).querySelector('[role=tabpanel]');
    assert.equal(panel.getAttribute('aria-labelledby'), 'tcdd-tab-trains');
    assert.ok(tabs().every((t) => t.getAttribute('aria-controls') === panel.id));
    tabs()[1].focus();
    focused(win).dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal(focused(win).id, 'tcdd-tab-log');
    assert.equal(focused(win).getAttribute('aria-selected'), 'true');
    assert.match(H.text(win, '[role=tabpanel]'), /Ankara Gar → Bozüyük YHT/);
    focused(win).dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal(focused(win).id, 'tcdd-tab-routes', 'wraps around');
    focused(win).dispatchEvent(new win.KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    assert.equal(focused(win).id, 'tcdd-tab-log');
  });

  it('düğmelerin adı ekranda görünen yazıyı içerir (sesli komutla tıklanabilir)', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '17:25', '18:30');
    H.openTab(win, 'Rotalar');
    const names = H.all(win, '.target .icon').map((b) => b.getAttribute('aria-label'));
    assert.deepEqual(names, ['17:25 hedefini kaldır', '18:30 hedefini kaldır']);
    for (const b of H.all(win, 'button')) {
      const label = b.getAttribute('aria-label');
      if (label && /\w/.test(H.textOf(b))) assert.ok(label.includes(H.textOf(b)), `"${label}" hides "${H.textOf(b)}"`);
      assert.ok(label || H.textOf(b), 'every button has a name');
    }
    H.clickText(win, 'header .icon', '–');
    const pill = H.root(win).querySelector('.pill');
    assert.equal(pill.getAttribute('aria-label'), null, 'pill is named by its own text');
    assert.equal(pill.getAttribute('aria-expanded'), 'false');
  });

  it('ilerleme çubuğu ekran okuyucuya kaçıncı aramada olunduğunu söyler', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    const bar = H.root(win).querySelector('[role=progressbar]');
    assert.equal(bar.getAttribute('aria-valuenow'), '1');
    assert.equal(bar.getAttribute('aria-valuemax'), '4');
    assert.equal(bar.getAttribute('aria-valuetext'), '1 / 4 arama yapıldı');
  });

  it('Alt+Shift+K küçültülmüş paneli açar ve odağı panele getirir', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    H.clickText(win, 'header .icon', '–');
    win.document.body.focus();
    win.document.dispatchEvent(new win.KeyboardEvent('keydown', { code: 'KeyK', key: 'K', altKey: true, shiftKey: true, bubbles: true }));
    assert.ok(H.root(win).querySelector('.card'), 'panel is open');
    assert.equal(focused(win).dataset.k, 'fill', 'focus on "Formu doldur"');
  });

  it('sesli bildirim kapalıyken hiç konuşmaz', async () => {
    const win = await H.openPage(server, { beforeScript: fakeSpeech([LOCAL_TR]) });
    await H.search(win, server, 'ANK', 'BOZ');
    assert.deepEqual(win.__spoken, []);
  });

  it('sesli bildirim açılınca sonuçları cihazdaki Türkçe sesle okur', async () => {
    const win = await H.openPage(server, { beforeScript: fakeSpeech([NETWORK_TR, LOCAL_TR]) });
    H.clickText(win, 'header .icon', '⚙');
    const cb = H.all(win, '.set label').find((l) => /Sesli bildirim/.test(H.textOf(l))).querySelector('input');
    cb.click();
    assert.equal(win.__spoken.at(-1).text, 'Sesli bildirim açık.');
    assert.equal(win.__spoken.at(-1).voice, LOCAL_TR, 'never the network voice');
    await H.search(win, server, 'ANK', 'BOZ');
    assert.equal(win.__spoken.at(-1).text, 'Ankara Gar, Bozüyük YHT: 5 tren, hepsi dolu.');
    // the setting survives a reload
    const again = await H.openPage(server, { storage: H.snapshotStorage(win), beforeScript: fakeSpeech([LOCAL_TR]) });
    await H.search(again, server, 'ANK', 'POL');
    assert.match(again.__spoken.at(-1).text, /^Ankara Gar, Polatlı YHT/);
  });

  it('yalnız ağ üzerinden çalışan ses varsa konuşmaz ve nedenini söyler', async () => {
    const win = await H.openPage(server, { beforeScript: fakeSpeech([NETWORK_TR]) });
    H.clickText(win, 'header .icon', '⚙');
    assert.match(H.text(win), /cihazda çalışan bir Türkçe ses bulunamadı/);
    H.all(win, '.set label').find((l) => /Sesli bildirim/.test(H.textOf(l))).querySelector('input').click();
    await H.search(win, server, 'ANK', 'BOZ');
    assert.deepEqual(win.__spoken, []);
  });
});
