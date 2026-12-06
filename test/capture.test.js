'use strict';
// Reading the site's own search responses: what is captured, what is ignored,
// and how empty or failed searches are handled.

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const H = require('./helpers');

describe('yakalama ve ayrıştırma', () => {
  let server;
  before(async () => { server = await H.startServer(); });
  after(() => server.close());
  beforeEach(() => server.reset());

  it('sitenin XHR aramasını yakalar ve seferleri saat sırasıyla listeler', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    H.openTab(win, 'Seferler');
    const rows = H.all(win, '.row').map((r) => H.textOf(r));
    assert.deepEqual(rows.map((r) => r.slice(0, 13)), ['17:25 → 21:55', '17:50 → 22:20', '18:05 → 22:35', '18:30 → 23:00', '21:00 → 01:30']);
    assert.ok(H.text(win).includes('Son arama: Ankara Gar → İstanbul(Söğütlüçeşme) · 6 Aralık'));
  });

  it('tekerlekli sandalye (DSB) koltuklarını boş yer saymaz', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST'); // every train: 0 economy, 2 wheelchair
    H.openTab(win, 'Seferler');
    for (const r of H.all(win, '.row')) assert.match(H.textOf(r), /dolu$/);
  });

  it('ayar açılınca engelli (DSB) koltuklarını da sayar, kapanınca geri alır', async () => {
    const setDsb = (win, on) => {
      H.clickText(win, 'header .icon', '⚙');
      const cb = H.all(win, '.set label').find((l) => /Engelli koltuklarını da say/.test(H.textOf(l))).querySelector('input');
      assert.equal(cb.checked, !on, 'starts in the other state');
      cb.click();
      H.clickText(win, '.btn', 'Bitti');
    };
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST'); // every train: 0 economy, 2 wheelchair at ₺99
    setDsb(win, true);
    H.openTab(win, 'Seferler');
    for (const r of H.all(win, '.row')) assert.match(H.textOf(r), /2 boş · ₺99$/, 'no new search needed');
    H.openTab(win, 'Rotalar');
    assert.match(H.text(win, '[role=tabpanel]'), /Tekerlekli Sandalye ₺99/i, 'the route names the class');
    // survives a reload, and turning it off restores the old counts
    const again = await H.openPage(server, { storage: H.snapshotStorage(win) });
    await H.search(again, server, 'ANK', 'IST');
    assert.ok(H.routes(again).some((r) => r.price === '₺99'), 'still counted after reload');
    setDsb(again, false);
    assert.deepEqual(H.routes(again), [], 'off again: no seats, no routes');
  });

  it('engelli koltuğu ayarı kapalıyken eski davranış: hiçbir rota DSB kullanmaz', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.runAllSearches(win, server);
    assert.doesNotMatch(H.text(win), /Tekerlekli/i);
  });

  it('boş yer sayısını ve en ucuz satılabilir sınıfın fiyatını gösterir', async () => {
    server.scenario.business['210462|ANK>POL'] = [2, 400];
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'POL');
    H.openTab(win, 'Seferler');
    const r1725 = H.all(win, '.row').map((r) => H.textOf(r)).find((t) => t.startsWith('17:25'));
    assert.equal(r1725, '17:25 → 18:01 13 boş · ₺240'); // 11 economy + 2 business, cheapest ₺240
  });

  it('başka API çağrılarını (takvim gibi) görmezden gelir', async () => {
    const win = await H.openPage(server);
    await new Promise((resolve) => {
      const x = new win.XMLHttpRequest();
      x.open('POST', server.origin + '/tms/train/availability-calendar');
      x.onload = () => setTimeout(resolve, 20);
      x.send('{}');
    });
    assert.equal(win.__tcddSplit.lastSearch, null);
    assert.equal(H.phase(win), 'start');
    assert.equal(win.__tcddSplit.store.log.length, 0);
  });

  it('"sefer yok" (HTTP 400, kod 604) yanıtını boş sonuç olarak kaydeder', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'ERY');
    assert.equal(H.phase(win), 'start', 'nothing to search for a trip without trains');
    assert.match(H.text(win, '.next'), /Sefer bulunamadı 6 Aralık günü Ankara Gar → Eryaman YHT arasında sefer yok/);
    assert.equal(win.__tcddSplit.lastSearch.trains.length, 0);
    assert.equal(win.__tcddSplit.store.log.length, 1);
  });

  it('başka hatalarda mesaj gösterir ve geçmişe hata olarak yazar', async () => {
    server.scenario.failOnce.add('ANK>ESK');
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    const status = await H.search(win, server, 'ANK', 'ESK');
    assert.equal(status, 500);
    assert.match(H.text(win, '.next'), /Site bu aramaya yanıt vermedi \(HTTP 500 — Internal error\)/);
    assert.deepEqual(H.nextSearch(win), ['ANK', 'ESK'], 'the failed search is asked for again');
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /Ankara Gar → Eskişehir hata \(HTTP 500 · Internal error\)/);
  });

  it('fetch ile yapılan aramaları da yakalar', async () => {
    // jsdom has no fetch: give the page one backed by Node's, before the script loads
    const win = await H.openPage(server, {
      beforeScript(w) {
        w.fetch = (url, init) => fetch(new URL(url, server.origin), init).then(async (r) => {
          const body = await r.text();
          return { ok: r.ok, status: r.status, clone: () => ({ text: async () => body }), text: async () => body };
        });
      },
    });
    await win.fetch('/tms/train/train-availability?x=1', {
      method: 'POST',
      body: JSON.stringify({ searchRoutes: [{ departureStationId: 98, departureStationName: 'ANKARA GAR', arrivalStationId: 244, arrivalStationName: 'POLATLI YHT', departureDate: H.DAY_API }] }),
    });
    await H.sleep(50);
    H.openTab(win, 'Seferler');
    assert.ok(H.text(win).includes('Son arama: Ankara Gar → Polatlı YHT'));
  });

  it('script iki kez yüklenirse ikinci kopya hiçbir şey yapmaz', async () => {
    const win = await H.openPage(server);
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'ebilet-koltuk-bulucu.user.js'), 'utf8');
    win.eval(src);
    assert.equal(win.document.querySelectorAll('#tcdd-split-panel').length, 1);
    await H.search(win, server, 'ANK', 'IST');
    H.openTab(win, 'Geçmiş');
    assert.equal(H.all(win, '.log').length, 1, 'one search, logged once');
  });
});
