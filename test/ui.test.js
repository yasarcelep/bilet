'use strict';
// The panel itself: empty states, tabs, ticking, collapse, settings,
// removing targets and clearing data.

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
    const host = win.document.getElementById('tcdd-split-panel');
    assert.ok(host.shadowRoot, 'rendered in a shadow root');
    assert.equal(host.children.length, 0, 'nothing in the page DOM besides the host');
    assert.match(H.text(win, 'header'), /Koltuk Bulucu/);
    assert.match(H.text(win), /Arama bekleniyor/);
    H.openTab(win, 'Rotalar');
    assert.match(H.text(win), /Henüz yolculuk seçilmedi/);
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /Henüz arama yok/);
  });

  it('seferlere tıklayarak ya da klavyeyle tik atılır ve kaldırılır', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.openTab(win, 'Seferler');
    const row = () => H.rowAt(win, '17:25');
    row().click();
    H.openTab(win, 'Seferler');
    assert.equal(row().getAttribute('aria-checked'), 'true');
    row().dispatchEvent(new win.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    H.openTab(win, 'Seferler');
    assert.equal(row().getAttribute('aria-checked'), 'false');
    assert.doesNotMatch(H.text(win, 'header'), /Bozüyük/, 'no journey left after unticking the only one');
  });

  it('"Dolu olanların hepsini seç" yalnızca dolu kalkışları hedefe ekler', async () => {
    server.scenario.seats['210566|ANK>BOZ'] = [3, 585];  // 21:00 has seats end to end
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.openTab(win, 'Seferler');
    H.clickText(win, '.btn', 'Dolu olanların hepsini seç');
    H.openTab(win, 'Rotalar');
    const targets = H.all(win, '.target').map((t) => H.textOf(t).slice(0, 5));
    assert.deepEqual(targets, ['17:25', '17:50', '18:05', '18:30']);
  });

  it('hedef ✕ ile kaldırılır', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '17:25', '18:30');
    H.openTab(win, 'Rotalar');
    H.all(win, '.target .icon')[0].click();
    assert.deepEqual(H.all(win, '.target').map((t) => H.textOf(t).slice(0, 5)), ['18:30']);
  });

  it('küçültülünce özet gösterir; tercih yenilemeden sonra da kalır', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.runAllSearches(win, server);
    H.root(win).querySelector('[aria-label="Küçült"]').click();
    assert.equal(H.text(win, '.pill'), 'Koltuk Bulucu 6 rota · en ucuz ₺620');
    const again = await H.openPage(server, { storage: H.snapshotStorage(win) });
    assert.ok(H.root(again).querySelector('.pill'), 'still collapsed after reload');
    H.root(again).querySelector('.pill').click();
    assert.ok(H.root(again).querySelector('.card'));
  });

  it('ayarlar kaydedilir ve yenilemeden sonra geçerli kalır', async () => {
    const win = await H.openPage(server);
    H.root(win).querySelector('[aria-label="Ayarlar"]').click();
    const [windowMin, minTransfer, maxWait] = H.all(win, 'input[type=number]');
    windowMin.value = '45'; windowMin.dispatchEvent(new win.Event('change'));
    maxWait.value = '9999'; maxWait.dispatchEvent(new win.Event('change'));   // clamped to 720
    const auto = H.all(win, 'input[type=checkbox]')[0];
    auto.checked = false; auto.dispatchEvent(new win.Event('change'));
    assert.equal(maxWait.value, '720');
    assert.equal(minTransfer.value, '10');
    const again = await H.openPage(server, { storage: H.snapshotStorage(win) });
    H.root(again).querySelector('[aria-label="Ayarlar"]').click();
    const vals = H.all(again, 'input[type=number]').map((i) => i.value);
    assert.deepEqual(vals, ['45', '10', '720']);
    assert.equal(H.all(again, 'input[type=checkbox]')[0].checked, false);
  });

  it('"Tüm verileri sil" yolculuğu, aramaları ve geçmişi temizler', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    H.root(win).querySelector('[aria-label="Ayarlar"]').click();
    H.clickText(win, '.btn', 'Tüm verileri sil');
    assert.match(H.text(win, 'header'), /ebilet'te yolculuğunu ara/);
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /Henüz arama yok/);
  });

  it('sayfa ya da panel hiçbir senaryoda JavaScript hatası vermez', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.runAllSearches(win, server);
    for (const tab of ['Rotalar', 'Seferler', 'Geçmiş']) H.openTab(win, tab);
    H.openTab(win, 'Rotalar');
    for (const s of ['En erken varış', 'En az bilet', 'En ucuz']) H.clickText(win, '.seg button', s);
    assert.deepEqual(win.__errors, []);
  });

  it('fiyatı bilinmeyen rotalarda küçük panel uydurma fiyat göstermez', async () => {
    server.scenario.seats = { '210294|ANK>BOZ': [3, null] };  // seats, but the site sent no price
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.runAllSearches(win, server);
    H.clickText(win, 'header .icon', '–');
    assert.equal(H.text(win, '.pill'), 'Koltuk Bulucu 1 rota');
  });
});
