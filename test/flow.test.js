'use strict';
// The search flow and tracking: which search comes next, skipping, saving
// across reloads, re-checking, change tracking, and the "nothing found" cases.

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const H = require('./helpers');

describe('arama akışı ve takip', () => {
  let server;
  before(async () => { server = await H.startServer(); });
  after(() => server.close());
  beforeEach(() => server.reset());

  it('aramaları en uzak parçadan başlayarak sırayla ister ve bitince durur', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    assert.match(H.text(win, '.next'), /Sıradaki arama · 2 \/ 4/);
    const asked = await H.runAllSearches(win, server);
    // Eryaman answers "no service"; the panel must move past it
    assert.deepEqual(asked, ['ANK>ESK', 'ANK>POL', 'ANK>ERY', 'POL>BOZ', 'POL>ESK', 'ESK>BOZ']);
    assert.match(H.text(win, '.next'), /Tüm aramalar tamam · 7/);
    // never asks for pairs that start at a station it cannot reach (Eryaman)
    assert.ok(!server.scenario.requests.some((p) => p.startsWith('ERY>')));
  });

  it('script siteye kendisi hiç istek atmaz', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    const before = server.scenario.requests.length;
    await H.sleep(1500); // auto-fill and timers get their chance
    assert.equal(server.scenario.requests.length, before);
  });

  it('"Atla" sıradaki aramayı istek atmadan geçer', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    assert.deepEqual(H.nextSearch(win), ['ANK', 'ESK']);
    const before = server.scenario.requests.length;
    H.clickText(win, '.next .btn', 'Atla');
    assert.deepEqual(H.nextSearch(win), ['ANK', 'POL']);
    assert.equal(server.scenario.requests.length, before);
  });

  it('sayfa yenilense de yolculuk, aramalar ve rotalar korunur', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.runAllSearches(win, server);
    const again = await H.openPage(server, { storage: H.snapshotStorage(win) });
    assert.match(H.text(again, 'header'), /Ankara Gar → Bozüyük YHT · 6 Aralık/);
    assert.equal(H.text(again, '.tab em'), '6');
    assert.equal(H.routes(again).length, 6);
    assert.equal(H.nextSearch(again), null);
  });

  it('"Tekrar kontrol et" o rotanın parçalarını yeniden sorar ve dolan yeri yakalar', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.runAllSearches(win, server);
    H.openTab(win, 'Rotalar');
    H.all(win, '.rc .btn.link')[0].click();           // cheapest: 18:05 Ankara→Polatlı→Bozüyük
    assert.deepEqual(H.nextSearch(win), ['ANK', 'POL']);
    server.scenario.seats['210116|ANK>POL'] = [0, null]; // meanwhile those seats sold out
    await H.runAllSearches(win, server);
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /18:05 kalkış: 3 → 0 boş · doldu/);
    H.openTab(win, 'Rotalar');
    assert.match(H.text(win, '.target'), /kalkış 17:25/);   // best option moved to the 17:25
  });

  it('"Hepsini yeniden kontrol et" açılan yeri gösterir ve hedefi günceller', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.runAllSearches(win, server);
    server.scenario.seats['210294|ANK>BOZ'] = [2, 585]; // two seats opened end to end
    H.clickText(win, '.next .btn', 'Hepsini yeniden kontrol et');
    await H.runAllSearches(win, server);
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /18:30 kalkış: 0 → 2 boş · yer açıldı/);
    H.openTab(win, 'Rotalar');
    assert.match(H.text(win, '.target'), /₺585 · varış 20:11/);
    assert.match(H.text(win, '.target'), /tek bilet/);
  });

  it('bir tren sonuçlardan kaybolursa yerini dolu sayar', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'POL');
    delete server.scenario.trains['210116'];            // the 18:05 no longer listed
    await H.search(win, server, 'ANK', 'POL');
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /18:05 kalkış: 3 → 0 boş · doldu/);
  });

  it('farklı güne yapılan aramada uyarır ve tik atmaya izin vermez', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.search(win, server, 'ANK', 'BOZ', H.NEXT_DAY_API);
    H.openTab(win, 'Seferler');
    assert.match(H.text(win), /Farklı gün.*7 Aralık için, yolculuğun 6 Aralık/);
    assert.equal(H.all(win, '.row[role=checkbox]').length, 0);
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /Ankara Gar → Bozüyük YHT · 7 Aralık/);
  });

  it('yolculuk aramasında hiç sefer yoksa bunu söyler', async () => {
    server.scenario.trains = {};
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.openTab(win, 'Seferler');
    assert.match(H.text(win), /Sefer bulunamadı/);
    assert.match(H.text(win), /Başka bir gün ya da yakın bir istasyon dene/);
  });

  it('hiçbir parçada yer yoksa ne yapılabileceğini anlatır', async () => {
    server.scenario.seats = {};
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.runAllSearches(win, server);
    H.openTab(win, 'Rotalar');
    const t = H.text(win);
    assert.match(t, /Seçili saatler için şu an yer yok/);
    assert.match(t, /🔔 zil/);
    assert.match(t, /Hepsini yeniden kontrol et/);
  });

  it('ilerleme sayacı yolculukla ilgisiz aramaları saymaz', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    await H.search(win, server, 'BOZ', 'ANK');   // the way back, same day: not part of this journey
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    assert.match(H.text(win, '.next'), /Sıradaki arama · 2 \/ 4/);
  });

  it('aramalar sürdükçe yolculuk 6 saat dolunca silinmez', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    // the journey was started 5.5 hours ago; the user is still searching
    const st = H.snapshotStorage(win);
    const data = JSON.parse(st['tcddSplit.v6']);
    data.journey.ts = Date.now() - 5.5 * 3600e3;
    st['tcddSplit.v6'] = JSON.stringify(data);
    const later = await H.openPage(server, { storage: st });
    await H.search(later, server, 'ANK', 'ESK');
    // an hour after that search
    const shifted = (w) => { const now = w.Date.now; w.Date.now = () => now() + 3600e3; };
    const again = await H.openPage(server, { storage: H.snapshotStorage(later), beforeScript: shifted });
    assert.match(H.text(again, 'header'), /Ankara Gar → Bozüyük YHT/);
  });
});
