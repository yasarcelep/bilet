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
    assert.equal(card.getAttribute('aria-label'), 'bilet');
    assert.equal(H.root(win).querySelector('h2').textContent, 'bilet');
    assert.equal(win.document.getElementById('bilet-panel').lang, 'tr');
  });

  it('arama sonucu ekran okuyucuya duyurulur', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.waitFor(() => live(win), 'announcement');
    assert.equal(live(win), 'Ankara Gar → İstanbul(Söğütlüçeşme): 5 tren, hepsi dolu. Henüz rota yok. Sıradaki arama: Ankara Gar → Polatlı YHT.');
    await H.search(win, server, 'ANK', 'ESK');
    await H.waitFor(() => /^Ankara Gar → Eskişehir/.test(live(win)), 'second announcement');
    assert.equal(live(win), 'Ankara Gar → Eskişehir: 5 tren, hepsi dolu. Henüz rota yok. Sıradaki arama: Ankara Gar → Polatlı YHT.');
  });

  it('site hata verince duyuru acil (alert) olarak yapılır', async () => {
    server.scenario.failOnce.add('ANK>IST');
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.waitFor(() => alert(win), 'alert');
    assert.match(alert(win), /yanıt vermedi \(HTTP 500/);
  });

  it('panel yeniden çizilince klavye odağı aynı düğmede kalır', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    const fill = H.all(win, '.next .btn').find((b) => H.textOf(b) === 'Formu doldur');
    fill.focus();
    await H.search(win, server, 'ANK', 'ESK');      // a search redraws the whole panel
    assert.equal(focused(win).dataset.k, 'fill');
    assert.notEqual(focused(win), fill, 'a new button, but focus moved to it');
  });

  it('Duraklat ve Devam et odağı aynı yerde tutar; saat aralığı etiketli bir grupta', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    H.pause(win);
    assert.equal(H.textOf(focused(win)), 'Devam et');
    H.resume(win);
    assert.equal(H.textOf(focused(win)), 'Duraklat');
    H.root(win).querySelector('[data-k=range]').click();
    const group = H.root(win).querySelector('.rng[role=group]');
    assert.equal(group.getAttribute('aria-label'), 'Kalkış saati aralığı');
    assert.deepEqual(H.all(win, '.rng label').map((l) => H.textOf(l.querySelector('span'))), ['En erken', 'En geç']);
    assert.equal(focused(win).dataset.k, 'rf');
  });

  it('arama sonrası yeniden çizim odağı ebilet formundan çalmaz', async () => {
    const win = await H.openPage(server, { form: true });
    await H.search(win, server, 'ANK', 'IST');
    const sb = win.document.getElementById('searchSeferButton');
    sb.focus();
    await H.search(win, server, 'ANK', 'POL');
    assert.equal(win.document.activeElement, sb);
  });

  it('sekmeler WAI-ARIA kalıbında: ok tuşları, tabpanel bağlantısı, tek sekme durağı', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    H.openTab(win, 'Seferler');
    const tabs = () => H.all(win, '[role=tab]');
    assert.deepEqual(tabs().map((t) => t.tabIndex), [-1, 0, -1], 'only the open tab is in the tab order');
    const panel = H.root(win).querySelector('[role=tabpanel]');
    assert.equal(panel.getAttribute('aria-labelledby'), 'bilet-tab-trains');
    assert.ok(tabs().every((t) => t.getAttribute('aria-controls') === panel.id));
    tabs()[1].focus();
    focused(win).dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal(focused(win).id, 'bilet-tab-log');
    assert.equal(focused(win).getAttribute('aria-selected'), 'true');
    assert.match(H.text(win, '[role=tabpanel]'), /Ankara Gar → İstanbul\(Söğütlüçeşme\)/);
    focused(win).dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal(focused(win).id, 'bilet-tab-routes', 'wraps around');
    focused(win).dispatchEvent(new win.KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    assert.equal(focused(win).id, 'bilet-tab-log');
  });

  it('düğmelerin adı ekranda görünen yazıyı içerir (sesli komutla tıklanabilir)', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.runAllSearches(win, server);
    H.openTab(win, 'Rotalar');
    const range = H.root(win).querySelector('[data-k=range]');
    assert.equal(range.getAttribute('aria-label'), 'Kalkış saati aralığı: tüm gün. Aralık seç');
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
    await H.search(win, server, 'ANK', 'IST');
    const bar = H.root(win).querySelector('[role=progressbar]');
    assert.equal(bar.getAttribute('aria-valuenow'), '1');
    assert.equal(bar.getAttribute('aria-valuemax'), '4');
    assert.equal(bar.getAttribute('aria-valuetext'), '1 / 4 arama yapıldı');
  });

  it('Alt+Shift+K küçültülmüş paneli açar ve odağı panele getirir', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    H.clickText(win, 'header .icon', '–');
    win.document.body.focus();
    win.document.dispatchEvent(new win.KeyboardEvent('keydown', { code: 'KeyK', key: 'K', altKey: true, shiftKey: true, bubbles: true }));
    assert.ok(H.root(win).querySelector('.card'), 'panel is open');
    assert.equal(focused(win).dataset.k, 'fill', 'focus on "Formu doldur"');
  });

  it('sesli bildirim kapalıyken hiç konuşmaz', async () => {
    const win = await H.openPage(server, { beforeScript: fakeSpeech([LOCAL_TR]) });
    await H.search(win, server, 'ANK', 'IST');
    assert.deepEqual(win.__spoken, []);
  });

  it('sesli bildirim açılınca sonuçları cihazdaki Türkçe sesle okur', async () => {
    const win = await H.openPage(server, { beforeScript: fakeSpeech([NETWORK_TR, LOCAL_TR]) });
    H.clickText(win, 'header .icon', '⚙');
    const cb = H.all(win, '.set label').find((l) => /Sesli bildirim/.test(H.textOf(l))).querySelector('input');
    cb.click();
    assert.equal(win.__spoken.at(-1).text, 'Sesli bildirim açık.');
    assert.equal(win.__spoken.at(-1).voice, LOCAL_TR, 'never the network voice');
    await H.search(win, server, 'ANK', 'IST');
    assert.equal(win.__spoken.at(-1).text, 'Ankara Gar, İstanbul(Söğütlüçeşme): 5 tren, hepsi dolu. Henüz rota yok. Sıradaki arama: Ankara Gar, Polatlı YHT.');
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
    await H.search(win, server, 'ANK', 'IST');
    assert.deepEqual(win.__spoken, []);
  });
});
