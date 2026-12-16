'use strict';
// Route finding: seat change on the same train, transfers with waiting,
// prices, sorting, the departure-time range and the settings that shape
// which routes count.
//
// Scenario (6 December, all trains full end to end, 2 wheelchair seats each):
//   18:05 has seats Ankara→Polatlı (₺240) and Polatlı→İstanbul (₺380)
//   17:25 / 17:50 have seats Ankara→Polatlı (₺240 / ₺245)
//   18:30 has seats only Polatlı→Eskişehir (₺300) and Eskişehir→İstanbul (₺160)

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const H = require('./helpers');

// The panel stops searching at the first train that goes on its own; these
// tests are about the routes, so they search every piece themselves.
const PIECES = [['ANK', 'POL'], ['ANK', 'ESK'], ['POL', 'ESK'], ['POL', 'IST'], ['ESK', 'IST']];
async function journey(server, { range, settings, all = true } = {}) {
  const win = await H.openPage(server);
  if (settings) setSettings(win, settings);
  await H.search(win, server, 'ANK', 'IST');
  if (range) H.setRange(win, ...range);
  if (all) for (const [a, b] of PIECES) await H.search(win, server, a, b);
  else await H.runAllSearches(win, server);
  return win;
}

function setSettings(win, values) {
  H.root(win).querySelector('[aria-label="Ayarlar"]').click();
  const inputs = H.all(win, 'input[type=number]'); // min transfer, max wait
  const order = ['minTransferMin', 'maxWaitMin'];
  for (const [k, v] of Object.entries(values)) {
    const i = inputs[order.indexOf(k)];
    i.value = String(v);
    i.dispatchEvent(new win.Event('change'));
  }
  H.clickText(win, '.btn', 'Bitti');
}

describe('rota hesabı', () => {
  let server;
  before(async () => { server = await H.startServer(); });
  after(() => server.close());
  beforeEach(() => server.reset());

  it('aynı trende koltuk değiştirerek gidilen rotayı bulur ve en ucuzu öne koyar', async () => {
    const win = await journey(server);
    const [best] = H.routes(win);
    assert.equal(best.price, '₺620');
    assert.equal(best.times, '18:05 → 22:35');
    assert.match(best.meta, /2 bilet · aynı tren · 3 boş koltuk/);
    assert.deepEqual(best.transfers, ['Polatlı YHT · aynı trende koltuk değiştir']);
    assert.match(best.text, /18:05 Ankara Gar Ekonomi ₺240/);
    assert.match(best.text, /18:41 Polatlı YHT Ekonomi ₺380/);
  });

  it('istasyonda bekleyip başka trene aktarmayı bekleme süresiyle gösterir', async () => {
    const win = await journey(server);
    const r = H.routes(win).find((x) => x.times === '17:25 → 22:35');
    assert.ok(r, 'a 17:25 route exists');
    assert.equal(r.price, '₺620');
    assert.match(r.meta, /2 bilet · 1 aktarma · 4 boş koltuk/);
    assert.deepEqual(r.transfers, ['Polatlı YHT · 40 dk bekle, sonraki trene bin']);
  });

  it('üç biletlik rotalarda hem aktarmayı hem koltuk değişimini sırayla gösterir', async () => {
    const win = await journey(server);
    const r = H.routes(win).find((x) => x.times === '18:05 → 23:00');
    assert.ok(r);
    assert.equal(r.price, '₺700');
    assert.deepEqual(r.transfers, ['Polatlı YHT · 25 dk bekle, sonraki trene bin', 'Eskişehir · aynı trende koltuk değiştir']);
  });

  it('varsayılan olarak bütün kalkışlara bakar; rota sayısı sekmede görünür', async () => {
    const win = await journey(server);
    assert.equal(H.text(win, '.tab em'), '6');
    assert.match(H.text(win, '.next .rng'), /Kalkış saati: tüm gün/);
    const deps = new Set(H.routes(win).map((r) => r.times.slice(0, 5)));
    assert.deepEqual([...deps].sort(), ['17:25', '17:50', '18:05'], 'every train with a first seat');
  });

  it('sıralama: en erken varış ve en az bilet', async () => {
    const win = await journey(server);
    H.openTab(win, 'Rotalar');
    H.clickText(win, '.seg button', 'En erken varış');
    const arr = H.routes(win).map((r) => r.times.split(' → ')[1]);
    assert.deepEqual(arr, [...arr].sort());
    H.clickText(win, '.seg button', 'En az bilet');
    const tickets = H.routes(win).map((r) => Number(r.meta.match(/(\d) bilet/)[1]));
    assert.deepEqual(tickets, [...tickets].sort());
  });

  it('en az aktarma süresine uymayan rotaları çıkarır', async () => {
    const win = await journey(server, { settings: { minTransferMin: 60 } });
    const times = H.routes(win).map((r) => `${r.price} ${r.times}`);
    assert.deepEqual(times, ['₺620 18:05 → 22:35', '₺700 17:25 → 23:00']); // same train, and the 65-minute wait
  });

  it('en çok bekleme süresini aşan rotaları çıkarır', async () => {
    const win = await journey(server, { settings: { maxWaitMin: 30 } });
    const times = H.routes(win).map((r) => `${r.price} ${r.times}`);
    assert.deepEqual(times, ['₺620 18:05 → 22:35', '₺625 17:50 → 22:35', '₺700 18:05 → 23:00']);
  });

  it('saat aralığı seçilince yalnız o aralıkta kalkan ilk biletleri sayar', async () => {
    const win = await journey(server, { range: ['17:45', '18:10'] });
    const deps = new Set(H.routes(win).map((r) => r.times.slice(0, 5)));
    assert.deepEqual([...deps].sort(), ['17:50', '18:05']);
    assert.match(H.text(win, '.next .rng'), /Kalkış saati: 17:45–18:10 arası/);
    H.setRange(win);                                       // all day again
    assert.equal(H.routes(win).length, 6);
  });

  it('aralıkta yer yoksa bunu ve ne yapılabileceğini söyler', async () => {
    const win = await journey(server, { range: ['18:30', '18:30'], all: false });   // 18:30 has no seat from Ankara
    H.openTab(win, 'Rotalar');
    assert.equal(H.all(win, '.rc').length, 0);
    assert.match(H.text(win), /Bu saat aralığında şu an yer yok/);
    assert.match(H.text(win), /Saat aralığını genişletebilir/);
  });

  it('aralık aramalar sürerken seçilir; aramalar durur, Uygula ile sürer', async () => {
    const win = await H.openPage(server);
    await H.search(win, server, 'ANK', 'IST');
    assert.equal(H.phase(win), 'run');
    H.root(win).querySelector('[data-k=range]').click();
    assert.equal(H.phase(win), 'paused', 'no form filling while the range is edited');
    assert.equal(H.root(win).activeElement.dataset.k, 'rf', 'focus on the first time box');
    H.clickText(win, '.rng .btn', 'Vazgeç');
    assert.equal(H.phase(win), 'run', 'back to where it was');
    H.setRange(win, '21:00', '23:00');
    assert.equal(H.phase(win), 'run');
    assert.equal(win.__bilet.store.journey.range.from, '21:00');
  });

  it('tek bilet yeterliyse aynı treni ikiye bölmez', async () => {
    server.scenario.seats['210116|ANK>IST'] = [1, 585];
    const win = await journey(server);
    const rs = H.routes(win);
    assert.ok(rs.some((r) => r.price === '₺585' && /tek bilet/.test(r.meta)));
    assert.ok(!rs.some((r) => r.times === '18:05 → 22:35' && /aynı tren/.test(r.meta)), 'no 2-ticket split of the 18:05');
  });

  it('yeri olan doğrudan tren de rotalar arasında, tek bilet olarak çıkar', async () => {
    server.scenario.seats['210566|ANK>IST'] = [3, 585];
    const win = await journey(server);
    const rs = H.routes(win);
    assert.ok(rs.some((r) => r.times === '21:00 → 01:30' && r.price === '₺585' && /tek bilet/.test(r.meta)));
    assert.equal(rs.length, 7);
  });
});
