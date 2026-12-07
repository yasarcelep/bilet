'use strict';
// The panel itself: one step at a time (start, searches, paused, done),
// collapse, settings and clearing data.

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const H = require('./helpers');

describe('panel arayüzü', () => {
  let server;
  before(async () => { server = await H.startServer(); });
  after(() => server.close());
  beforeEach(() => server.reset());

  it('panel shadow root içinde açılır ve boş durumda ne yapılacağını söyler', async () => {
    const win = await H.openPage(server);
    const host = win.document.getElementById('bilet-panel');
    assert.ok(host.shadowRoot, 'rendered in a shadow root');
    assert.equal(host.children.length, 0, 'nothing in the page DOM besides the host');
    assert.match(H.text(win, 'header'), /bilet/);
    assert.equal(H.phase(win), 'start');
    assert.match(H.text(win), /1 Yolculuğu ara 2 Parçaları Enter ile ara 3 Rotayı seç/);
    assert.match(H.text(win), /ebilet'te yolculuğunu ara Nereden, nereye ve tarihi seç, Ara'ya bas/);
    assert.match(H.text(win), /hızlı trenlerine bakar\. Hepsi doluysa önce yolun ortasındaki ana durağı/);
    assert.equal(H.all(win, '.tab').length, 0, 'no tabs before the first search');
  });

  it('yolculuk araması yapılınca bütün kalkışlar için aramalar kendiliğinden başlar', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.equal(H.phase(win), 'run');
    assert.match(H.text(win, 'header'), /Ankara Gar → İstanbul\(Söğütlüçeşme\) · 6 Aralık/);
    assert.deepEqual(H.nextSearch(win), ['ANK', 'ESK'], 'the middle stop (in time) first');
    const j = win.__bilet.store.journey;
    assert.equal(j.range, null, 'all day');
    assert.deepEqual([...j.trains].sort(), [209996, 210116, 210294, 210462, 210566]);
    assert.match(H.text(win, '.next .rng'), /Kalkış saati: tüm gün Aralık seç/);
  });

  it('sayfa açılınca kayıtlı yolculuk için hiçbir şey yapmaz; aynı arama onu sürdürür', async () => {
    const first = await H.openPage(server);
    await H.search(first, server, 'ANK', 'IST');
    await H.search(first, server, 'ANK', 'POL');
    const win = await H.openPage(server, { storage: H.snapshotStorage(first), form: true });
    await H.sleep(1200);                                       // longer than the autofill delay
    assert.equal(H.phase(win), 'start', 'the start card, not the old journey');
    assert.equal(H.nextSearch(win), null);
    assert.equal(win.document.querySelector('#fromTrainInput').value, '', 'form left alone');
    await H.search(win, server, 'ANK', 'IST');
    assert.equal(H.phase(win), 'run');
    assert.match(H.text(win, '.next'), /Sıradaki arama · 3 \/ 4 Polatlı YHT → İstanbul/, 'carries on where it was');
  });

  it('aramalar sürerken yalnız sıradaki adım görünür; Duraklat sekmeleri açar', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.equal(H.phase(win), 'run');
    assert.equal(H.all(win, '.tab').length, 0, 'no Rotalar, Seferler, Geçmiş while searching');
    assert.equal(H.root(win).querySelector('.body'), null);
    H.pause(win);
    assert.equal(H.phase(win), 'paused');
    assert.deepEqual(H.all(win, '.tab').map(H.textOf), ['Rotalar', 'Seferler', 'Geçmiş']);
    assert.match(H.text(win, '.next'), /Duraklatıldı · 1 \/ 4 arama yapıldı/);
    assert.match(H.text(win, '.next'), /Sıradaki arama: Ankara Gar → Eskişehir/);
    assert.equal(H.nextSearch(win), null, 'the next search is not asked for while paused');
    H.resume(win);
    assert.equal(H.phase(win), 'run');
    assert.deepEqual(H.nextSearch(win), ['ANK', 'ESK']);
  });

  it('başka bir yolculuk aranınca ona geçer; eskisine dönünce yapılan aramalar boşa gitmez', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.runAllSearches(win, server);
    await H.search(win, server, 'ANK', 'IST', H.NEXT_DAY_API);   // the same trip, another day
    assert.match(H.text(win, 'header'), /7 Aralık/);
    assert.equal(H.phase(win), 'run');
    const before = server.scenario.requests.length;
    await H.search(win, server, 'ANK', 'IST');                    // back to the first day
    assert.equal(H.phase(win), 'done', 'its pieces were already searched');
    assert.equal(server.scenario.requests.length, before + 1);
  });

  it('küçültülünce özet gösterir; tercih yenilemeden sonra da kalır', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.runAllSearches(win, server);
    H.root(win).querySelector('[aria-label="Küçült"]').click();
    assert.equal(H.text(win, '.pill'), 'bilet 3 rota · en ucuz ₺620');
    const again = await H.openPage(server, { storage: H.snapshotStorage(win) });
    assert.ok(H.root(again).querySelector('.pill'), 'still collapsed after reload');
    H.root(again).querySelector('.pill').click();
    assert.ok(H.root(again).querySelector('.card'));
  });

  it('ayarlar kaydedilir ve yenilemeden sonra geçerli kalır', async () => {
    const win = await H.openPage(server);
    H.root(win).querySelector('[aria-label="Ayarlar"]').click();
    const [minTransfer, maxWait] = H.all(win, 'input[type=number]');
    minTransfer.value = '15'; minTransfer.dispatchEvent(new win.Event('change'));
    maxWait.value = '9999'; maxWait.dispatchEvent(new win.Event('change'));   // clamped to 720
    const auto = H.all(win, 'input[type=checkbox]')[0];
    auto.checked = false; auto.dispatchEvent(new win.Event('change'));
    assert.equal(maxWait.value, '720');
    const again = await H.openPage(server, { storage: H.snapshotStorage(win) });
    H.root(again).querySelector('[aria-label="Ayarlar"]').click();
    const vals = H.all(again, 'input[type=number]').map((i) => i.value);
    assert.deepEqual(vals, ['15', '720']);
    assert.equal(H.all(again, 'input[type=checkbox]')[0].checked, false);
  });

  it('"Tüm verileri sil" yolculuğu, aramaları ve geçmişi temizler', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    H.root(win).querySelector('[aria-label="Ayarlar"]').click();
    H.clickText(win, '.btn', 'Tüm verileri sil');
    assert.match(H.text(win, 'header'), /ebilet'te yolculuğunu ara/);
    assert.equal(H.phase(win), 'start');
    assert.equal(win.__bilet.store.log.length, 0);
    assert.equal(win.__bilet.store.journey, null);
    assert.equal(Object.keys(win.__bilet.store.names).length, 0, 'station names go too');
    assert.equal(win.__bilet.lastSeat, null);
  });

  it('listeden çıkan trenin çiftinde eski sınıf ve fiyat kalmaz', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'POL');
    delete server.scenario.trains[210462];
    await H.search(win, server, 'ANK', 'POL');
    const p = win.__bilet.store.pairs['210462|' + H.ST.ANK.id + '>' + H.ST.POL.id];
    assert.equal(p.gone, true);
    assert.deepEqual(JSON.parse(JSON.stringify([p.usable, p.price, p.cls, p.cl, p.all.cl])), [0, null, null, [], []]);
  });

  it('sayfa ya da panel hiçbir senaryoda JavaScript hatası vermez', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.runAllSearches(win, server);
    for (const tab of ['Rotalar', 'Seferler', 'Geçmiş']) H.openTab(win, tab);
    H.openTab(win, 'Rotalar');
    for (const s of ['En erken varış', 'En az bilet', 'En ucuz']) H.clickText(win, '.seg button', s);
    assert.deepEqual(win.__errors, []);
  });

  it('fiyatı bilinmeyen rotalarda küçük panel uydurma fiyat göstermez', async () => {
    server.scenario.seats = { '210294|ANK>IST': [3, null] };  // seats, but the site sent no price
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.runAllSearches(win, server);
    H.clickText(win, 'header .icon', '–');
    assert.equal(H.text(win, '.pill'), 'bilet 1 rota');
  });
});
