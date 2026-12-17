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

  it('önce yolun süre olarak ortasındaki durağa bakar (Polatlı değil Eskişehir), yer çıkarsa oradan sona', async () => {
    server.scenario.seats['210294|ANK>ESK'] = [2, 260];
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.deepEqual(H.nextSearch(win), ['ANK', 'ESK'], 'Eskişehir: 86 of 270 minutes, Polatlı only 36');
    // Ankara → Eskişehir has a seat on the 18:30, Eskişehir → İstanbul too: done
    assert.deepEqual(await H.runAllSearches(win, server), ['ANK>ESK', 'ESK>IST']);
    assert.match(H.text(win, '.next'), /Yer bulundu · 3 arama 18:30 treninde baştan sona yer var, aramalar durdu\. 4 trene daha bakılmadı \(17:25, 17:50, 18:05, 21:00\)\. .*Başka saatlere de bak/);
  });

  it('ortadaki durağa yer yoksa daha yakına bakar; bir tren baştan sona gidince durur', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.match(H.text(win, '.next'), /Sıradaki arama · 2 \/ 4/);
    const asked = await H.runAllSearches(win, server);
    // no seat to Eskişehir; Ankara → Polatlı has, Polatlı → İstanbul too on the 18:05: done
    assert.deepEqual(asked, ['ANK>ESK', 'ANK>POL', 'POL>IST']);
    assert.match(H.text(win, '.next'), /Yer bulundu · 4 arama/);
  });

  it('2 kişilik aramada her parçada en az 2 koltuk arar', async () => {
    server.scenario.seats['210116|POL>IST'] = [1, 380];   // one seat on the 18:05's second piece
    server.scenario.seats['210462|POL>ESK'] = [2, 120];   // the 17:25 goes on with 3 tickets, 2 seats each
    server.scenario.seats['210462|ESK>IST'] = [2, 160];
    server.scenario.people = 2;
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.match(H.text(win, 'header'), /6 Aralık · 2 kişi/);
    const asked = await H.runAllSearches(win, server);
    assert.deepEqual(asked, ['ANK>ESK', 'ANK>POL', 'POL>IST', 'POL>ESK', 'ESK>IST'], 'one seat Polatlı → İstanbul is not enough');
    assert.ok(H.routes(win).every((r) => !/^18:05 → 22:35/.test(r.times)), 'the 18:05 has a single seat to İstanbul: not for two');
    assert.ok(H.routes(win).some((r) => r.times.startsWith('17:25')));
  });

  it('2 kişide fiyat iki kişinin toplamı; koltuklar iki sınıfa dağılıyorsa ucuzdan başlar', async () => {
    server.scenario.seats['210294|ANK>IST'] = [1, 990];      // one economy seat
    server.scenario.business['210294|ANK>IST'] = [1, 1485];  // and one business seat
    server.scenario.seats['210566|ANK>IST'] = [3, 990];
    server.scenario.business['210566|ANK>IST'] = [2, 1485];
    server.scenario.people = 2;
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.runAllSearches(win, server);
    H.openTab(win, 'Rotalar');
    const rs = H.routes(win);
    const mixed = rs.find((r) => r.times.startsWith('18:30') && /tek bilet/.test(r.meta));
    const two = rs.find((r) => r.times.startsWith('21:00') && /tek bilet/.test(r.meta));
    assert.equal(two.price, '₺1.980');
    assert.match(two.meta, /fiyat 2 kişinin toplamı/);
    assert.equal(mixed.price, '₺2.475');
    assert.match(H.textOf(H.all(win, '.rc').find((c) => /18:30/.test(H.textOf(c)) && /2\.475/.test(H.textOf(c)))), /1 × Ekonomi ₺990 \+ 1 × Business ₺1\.485/);
    assert.match(two.text, /Bu parçada ayrıca Business ₺1\.485 \(2 boş\)/, 'the business price is shown too');
    assert.equal(rs[0].price, '₺1.980', 'the cheaper one first');
  });

  it('"Başka saatlere de bak" yeri bulunan treni bir kenara koyup diğer kalkışlara bakar', async () => {
    server.scenario.seats['210462|POL>ESK'] = [1, 120];   // the 17:25 can go the whole way with 3 tickets
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.deepEqual(await H.runAllSearches(win, server), ['ANK>ESK', 'ANK>POL', 'POL>IST'], 'the 18:05 goes: stop');
    H.clickText(win, '.next .btn', 'Başka saatlere de bak');
    assert.equal(H.phase(win), 'run');
    assert.deepEqual(await H.runAllSearches(win, server), ['POL>ESK', 'ESK>IST'], 'searched pieces are not asked again');
    assert.ok(H.routes(win).some((r) => r.times.startsWith('17:25') && /aynı tren/.test(r.meta)));
    assert.ok(H.routes(win).some((r) => r.times.startsWith('18:05')), 'the first one is still listed');
    assert.match(H.text(win, '.next'), /Başka saatlere de bak/, 'still other departures to look at');
    H.clickText(win, '.next .btn', 'Başka saatlere de bak');
    await H.runAllSearches(win, server);
    assert.doesNotMatch(H.text(win, '.next'), /Başka saatlere de bak/, 'no train left that goes the whole way');
  });

  it('saat aralığı varışa göre de seçilir: yalnız o saatte varan trenler ve rotalar', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    H.root(win).querySelector('[data-k=range]').click();
    assert.equal(H.root(win).querySelector('[data-k=rby-dep]').getAttribute('aria-pressed'), 'true', 'departure by default');
    H.clickText(win, '.rng .btn', 'Vazgeç');
    H.setRange(win, '22:00', '22:40', 'arr');           // the 17:50 (22:20) and the 18:05 (22:35)
    assert.match(H.text(win), /Varış saati: 22:00–22:40 arası/);
    await H.runAllSearches(win, server);
    const routes = H.routes(win);
    assert.ok(routes.some((r) => /^18:05 → 22:35/.test(r.times)), routes.map((r) => r.times).join('; '));
    assert.ok(routes.every((r) => { const m = r.times.match(/→ (\d\d):(\d\d)/); return m && m[1] + m[2] >= '2200' && m[1] + m[2] <= '2240'; }),
      routes.map((r) => r.times).join('; '));
  });

  it('ortadaki durağa yer yoksa daha yakın durağa bakar; yer olmayan durağın devamını sormaz', async () => {
    const sc = server.scenario;
    for (const k of Object.keys(sc.seats)) if (k.includes('|ANK>POL')) delete sc.seats[k];
    sc.noService = new Set();
    sc.seats['210116|ANK>ERY'] = [2, 100];
    sc.seats['210116|ERY>IST'] = [2, 500];
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.deepEqual(await H.runAllSearches(win, server), ['ANK>ESK', 'ANK>POL', 'ANK>ERY', 'ERY>IST']);
  });

  it('aktarmalı rota bulununca durmaz, aynı trende giden rotayı arar', async () => {
    const sc = server.scenario;
    delete sc.seats['210116|ANK>POL'];          // 17:25 → Polatlı, then the 18:05 on: a change of train
    sc.seats['210462|POL>ESK'] = [1, 120];      // the 17:25 goes on with 3 tickets
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    const asked = await H.runAllSearches(win, server);
    assert.deepEqual(asked, ['ANK>ESK', 'ANK>POL', 'POL>IST', 'POL>ESK', 'ESK>IST']);
    assert.ok(H.routes(win).some((r) => r.times.startsWith('17:25') && /aynı tren/.test(r.meta)), H.routes(win).map((r) => r.times + ' ' + r.meta).join('; '));
  });

  it('önce çok trenin durduğu ana duraklara bakar, az trenin durduğu ara duraklar sonra', async () => {
    // only two trains stop at Eskişehir; all five stop at Polatlı
    for (const t of ['210462', '209996', '210116']) server.scenario.skips[t] = ['ESK'];
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.deepEqual(H.nextSearch(win), ['ANK', 'POL']);
    assert.deepEqual(await H.runAllSearches(win, server), ['ANK>POL', 'POL>IST'], 'Eskişehir is not a main stop here');
  });

  it('YHT varken ekspres (AH) tren hızlı gitse de yavaş sayılır; yalnız YHT değilken sayılmaz', async () => {
    server.scenario.types = { 210566: 'AH' };
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.deepEqual([...win.__bilet.store.journey.slow], [210566]);
    server.scenario.types = Object.fromEntries(Object.keys(server.scenario.trains).map((id) => [id, 'AH']));
    const win2 = await H.openPage(server);
    await H.search(win2, server, 'ANK', 'IST');
    assert.deepEqual([...win2.__bilet.store.journey.slow], []);
  });

  it('yavaş trenler ve yalnız onların durduğu duraklar aranmaz; ayardan açılır', async () => {
    // the 21:00 is a slow train (three times as long) and the only one stopping at Eryaman
    server.scenario.slow['210566'] = 3;
    for (const t of ['210462', '209996', '210116', '210294']) server.scenario.skips[t] = ['ERY'];
    server.scenario.noService = new Set();
    server.scenario.seats = {};
    server.scenario.seats['210566|ANK>ERY'] = [2, 50];
    server.scenario.seats['210566|ERY>IST'] = [2, 400];
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.deepEqual([...win.__bilet.store.journey.slow], [210566]);
    const asked = await H.runAllSearches(win, server);
    assert.ok(!asked.some((p) => p.includes('ERY')), `asked ${asked.join(', ')}`);
    H.openTab(win, 'Rotalar');
    assert.doesNotMatch(H.text(win, '[role=tabpanel]'), /21:00/, 'no route on the slow train');
    H.openTab(win, 'Seferler');
    assert.match(H.text(win, '[role=tabpanel]'), /· yavaş, aranmıyor/);
    H.clickText(win, 'header .icon', '⚙');
    H.all(win, '.set label').find((l) => /Yavaş trenlere de bak/.test(H.textOf(l))).querySelector('input').click();
    H.clickText(win, '.btn', 'Bitti');
    await H.search(win, server, 'ANK', 'IST');
    assert.deepEqual(H.nextSearch(win), ['ANK', 'ERY'], 'now its stop is searched too');
  });

  it('bir trende baştan sona yer varsa başka arama istemez', async () => {
    // only the 21:00 stops at Eryaman, and it has a seat end to end
    server.scenario.seats['210566|ANK>IST'] = [4, 500];
    for (const t of ['210462', '209996', '210116', '210294']) server.scenario.skips[t] = ['ERY'];
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.deepEqual([...win.__bilet.store.journey.trainStops[210462].map((s) => s.id)], [98, 244, 93, 1325]);
    assert.deepEqual(await H.runAllSearches(win, server), []);
  });

  it("ebilet'in satmadığı parçayı aramaz (sitenin kendi istasyon listesinden)", async () => {
    const S = { ANK: 98, ERY: 1306, POL: 244, ESK: 93, IST: 1325 };
    const all = Object.values(S);
    // the list ebilet keeps in localStorage: Ankara Gar does not sell to Eskişehir
    const fromToStations = Object.entries(S).map(([k, id]) => ({ id, pairs: all.filter((x) => x !== id && !(k === 'ANK' && x === S.ESK)) }));
    const win = await H.openPage(server, { storage: { vuex: JSON.stringify({ station: { fromToStations } }) } });
    await H.search(win, server, 'ANK', 'IST');
    const asked = await H.runAllSearches(win, server);
    assert.deepEqual(asked, ['ANK>POL', 'POL>IST']);
  });

  it('ebilet bir aramaya hata verirse (HTTP 400) beklemeden atlar, sonda yazar; Tekrar dene yeniden sorar', async () => {
    server.scenario.refuse.add('ANK>ESK');
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    const asked = await H.runAllSearches(win, server);
    assert.deepEqual(asked, ['ANK>ESK', 'ANK>POL', 'POL>IST'], 'moves on by itself');
    assert.equal(H.phase(win), 'done');
    assert.match(H.text(win, '.next'), /Aramalar bitti · 3 \/ 4 yapıldı/);
    assert.match(H.text(win, '.next .warnbox'), /ebilet hata verdi: Ankara Gar → Eskişehir.*HTTP 400.*arama atlandı/);
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /Ankara Gar → Eskişehir atlandı · hata \(HTTP 400 · Geçersiz istek\)/);
    server.scenario.refuse.clear();
    H.clickText(win, '.next .btn', 'Tekrar dene');
    assert.deepEqual(H.nextSearch(win), ['ANK', 'ESK']);
    await H.runAllSearches(win, server);
    assert.equal(H.routes(win).length, 3);
    assert.match(H.text(win, '.next'), /Yer bulundu/);
  });

  it('script siteye kendisi hiç istek atmaz', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    const before = server.scenario.requests.length;
    await H.sleep(1500); // auto-fill and timers get their chance
    assert.equal(server.scenario.requests.length, before);
  });

  it('"Atla" sıradaki aramayı istek atmadan geçer', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.deepEqual(H.nextSearch(win), ['ANK', 'ESK']);
    const before = server.scenario.requests.length;
    H.clickText(win, '.next .btn', 'Atla');
    assert.deepEqual(H.nextSearch(win), ['ANK', 'POL'], 'skipped counts as no seat: a nearer stop');
    assert.equal(server.scenario.requests.length, before);
  });

  it('sayfa yenilense de aramalar korunur; yolculuk yeniden aranınca rotalar hemen gelir', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.runAllSearches(win, server);
    const again = await H.openPage(server, { storage: H.snapshotStorage(win) });
    assert.equal(H.phase(again), 'start', 'nothing shown before a search');
    const before = server.scenario.requests.length;
    await H.search(again, server, 'ANK', 'IST');
    assert.equal(server.scenario.requests.length, before + 1, 'no piece asked for again');
    assert.equal(H.phase(again), 'done');
    assert.match(H.text(again, 'header'), /Ankara Gar → İstanbul\(Söğütlüçeşme\) · 6 Aralık/);
    assert.equal(H.text(again, '.tab em'), '3');
    assert.equal(H.routes(again).length, 3);
    assert.equal(H.nextSearch(again), null);
  });

  it('"Tekrar kontrol et" o rotanın parçalarını yeniden sorar ve dolan yeri yakalar', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.runAllSearches(win, server);
    H.openTab(win, 'Rotalar');
    H.all(win, '.rc .btn.link')[0].click();           // cheapest: 18:05 Ankara→Polatlı→İstanbul
    assert.deepEqual(H.nextSearch(win), ['ANK', 'POL']);
    server.scenario.seats['210116|ANK>POL'] = [0, null]; // meanwhile those seats sold out
    await H.runAllSearches(win, server);
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /18:05 kalkış: 3 → 0 boş · doldu/);
    assert.equal(H.routes(win)[0].times.slice(0, 5), '17:25', 'the cheapest is now the 17:25');
  });

  it('"Hepsini yeniden kontrol et" açılan yeri gösterir ve rotalara ekler', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.runAllSearches(win, server);
    server.scenario.seats['210294|ANK>IST'] = [2, 585]; // two seats opened end to end
    H.clickText(win, '.next .btn', 'Hepsini yeniden kontrol et');
    await H.runAllSearches(win, server);
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /18:30 kalkış: 0 → 2 boş · yer açıldı/);
    const direct = H.routes(win).find((r) => r.times === '18:30 → 23:00');
    assert.ok(direct && direct.price === '₺585' && /tek bilet/.test(direct.meta), 'the opened seats make a one-ticket route');
  });

  it('bir tren sonuçlardan kaybolursa yerini dolu sayar', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'POL');
    delete server.scenario.trains['210116'];            // the 18:05 no longer listed
    await H.search(win, server, 'ANK', 'POL');
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /18:05 kalkış: 3 → 0 boş · doldu/);
  });

  it('ara parça başka güne aranırsa tarihi düzeltmesini söyler, sayılmaz', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.search(win, server, 'ANK', 'ESK', H.NEXT_DAY_API);   // the form still had the wrong date
    assert.match(H.text(win, '.next'), /Bu arama 7 Aralık için yapıldı, yolculuğun 6 Aralık/);
    assert.match(H.text(win, 'header'), /6 Aralık/, 'still the same journey');
    assert.deepEqual(H.nextSearch(win), ['ANK', 'ESK'], 'asked for again');
    H.openTab(win, 'Seferler');
    assert.match(H.text(win), /Farklı gün.*7 Aralık için, yolculuğun 6 Aralık/);
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win), /Ankara Gar → Eskişehir · 7 Aralık/);
  });

  it('yolculuk aramasında hiç sefer yoksa bunu söyler', async () => {
    server.scenario.trains = {};
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.equal(H.phase(win), 'start', 'nothing to search');
    assert.match(H.text(win), /Sefer bulunamadı/);
    assert.match(H.text(win), /Başka bir gün ya da yakın bir istasyon dene/);
  });

  it('hiçbir parçada yer yoksa ne yapılabileceğini anlatır', async () => {
    server.scenario.seats = {};
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.runAllSearches(win, server);
    H.openTab(win, 'Rotalar');
    const t = H.text(win);
    assert.match(t, /Bu gün şu an yer yok/);
    assert.match(t, /🔔 zil/);
    assert.match(t, /Hepsini yeniden kontrol et/);
  });

  it('ilerleme sayacı yolculukla ilgisiz aramaları saymaz', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    await H.search(win, server, 'IST', 'ANK');   // the way back, same day: not part of this journey
    await H.search(win, server, 'ANK', 'IST');
    assert.match(H.text(win, '.next'), /Sıradaki arama · 2 \/ 4/);
  });

  it('0.13.1 ve öncesinin eski anahtardaki verisi yeni anahtara taşınır', async () => {
    const first = await H.openPage(server);
    await H.search(first, server, 'ANK', 'IST');
    const st = H.snapshotStorage(first);
    const old = { 'tcddSplit.v6': st['bilet.v6'], 'tcddSplit.v6.ui': JSON.stringify({ collapsed: true }) };
    const win = await H.openPage(server, { storage: old });
    assert.ok(win.__bilet.store.journey, 'the journey came along');
    assert.ok(H.root(win).querySelector('.pill'), 'and the collapsed panel');
    const now = H.snapshotStorage(win);
    assert.equal(now['tcddSplit.v6'], undefined, 'old key removed');
    assert.equal(now['tcddSplit.v6.ui'], undefined);
  });

  it('aramalar sürdükçe yolculuk 6 saat dolunca silinmez', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    // the journey was started 5.5 hours ago; the user is still searching
    const st = H.snapshotStorage(win);
    const data = JSON.parse(st['bilet.v6']);
    data.journey.ts = Date.now() - 5.5 * 3600e3;
    st['bilet.v6'] = JSON.stringify(data);
    const later = await H.openPage(server, { storage: st });
    await H.search(later, server, 'ANK', 'ESK');
    // an hour after that search
    const shifted = (w) => { const now = w.Date.now; w.Date.now = () => now() + 3600e3; };
    const again = await H.openPage(server, { storage: H.snapshotStorage(later), beforeScript: shifted });
    assert.ok(again.__bilet.store.journey, 'the journey is still stored');
    await H.search(again, server, 'ANK', 'IST');
    assert.match(H.text(again, '.next'), /Sıradaki arama · 3 \/ 5/, 'and carries on');
  });
});
