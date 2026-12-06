'use strict';
// Route finding: seat change on the same train, transfers with waiting,
// prices, sorting, and the settings that shape which routes count.
//
// Scenario (6 December, all trains full end to end, 2 wheelchair seats each):
//   18:05 has seats Ankara→Polatlı (₺240) and Polatlı→Bozüyük (₺380)
//   17:25 / 17:50 have seats Ankara→Polatlı (₺240 / ₺245)
//   18:30 has seats only Polatlı→Eskişehir (₺300) and Eskişehir→Bozüyük (₺160)

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const H = require('./helpers');

async function journey(server, { tick = ['18:30'], settings } = {}) {
  const win = await H.openPage(server);
  if (settings) setSettings(win, settings);
  await H.search(win, server, 'ANK', 'BOZ');
  H.tick(win, ...tick);
  await H.runAllSearches(win, server);
  return win;
}

function setSettings(win, values) {
  H.root(win).querySelector('[aria-label="Ayarlar"]').click();
  const inputs = H.all(win, 'input[type=number]'); // window, min transfer, max wait
  const order = ['windowMin', 'minTransferMin', 'maxWaitMin'];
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
    assert.equal(best.times, '18:05 → 19:46');
    assert.match(best.meta, /2 bilet · aynı tren · 3 koltuk/);
    assert.deepEqual(best.transfers, ['Polatlı YHT · aynı trende koltuk değiştir']);
    assert.match(best.text, /18:05 Ankara Gar Ekonomi ₺240/);
    assert.match(best.text, /18:41 Polatlı YHT Ekonomi ₺380/);
  });

  it('istasyonda bekleyip başka trene aktarmayı bekleme süresiyle gösterir', async () => {
    const win = await journey(server);
    const r = H.routes(win).find((x) => x.times === '17:25 → 19:46');
    assert.ok(r, 'a 17:25 route exists');
    assert.equal(r.price, '₺620');
    assert.match(r.meta, /2 bilet · 1 aktarma · 4 koltuk/);
    assert.deepEqual(r.transfers, ['Polatlı YHT · 40 dk bekle, sonraki trene bin']);
  });

  it('üç biletlik rotalarda hem aktarmayı hem koltuk değişimini sırayla gösterir', async () => {
    const win = await journey(server);
    const r = H.routes(win).find((x) => x.times === '18:05 → 20:11');
    assert.ok(r);
    assert.equal(r.price, '₺700');
    assert.deepEqual(r.transfers, ['Polatlı YHT · 25 dk bekle, sonraki trene bin', 'Eskişehir · aynı trende koltuk değiştir']);
  });

  it('rota sayısını sekmede, en iyi seçeneği hedef satırında gösterir', async () => {
    const win = await journey(server);
    assert.equal(H.text(win, '.tab em'), '6');
    H.openTab(win, 'Rotalar');
    assert.equal(H.text(win, '.target'), '18:30 ₺620 · kalkış 18:05, varış 19:46 2 bilet, aynı tren · +5 seçenek ✕');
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
    assert.deepEqual(times, ['₺620 18:05 → 19:46', '₺700 17:25 → 20:11']); // same train, and the 65-minute wait
  });

  it('en çok bekleme süresini aşan rotaları çıkarır', async () => {
    const win = await journey(server, { settings: { maxWaitMin: 30 } });
    const times = H.routes(win).map((r) => `${r.price} ${r.times}`);
    assert.deepEqual(times, ['₺620 18:05 → 19:46', '₺625 17:50 → 19:46', '₺700 18:05 → 20:11']);
  });

  it('saat penceresi 0 olunca yalnızca tik atılan treni ilk bilet sayar', async () => {
    const win = await journey(server, { settings: { windowMin: 0 } });
    H.openTab(win, 'Rotalar');
    assert.equal(H.all(win, '.rc').length, 0);
    assert.match(H.text(win), /Seçili saatler için şu an yer yok/);
    assert.match(H.text(win, '.target'), /şu an yer yok/);
  });

  it('tek bilet yeterliyse aynı treni ikiye bölmez', async () => {
    server.scenario.seats['210116|ANK>BOZ'] = [1, 585];
    const win = await journey(server);
    const rs = H.routes(win);
    assert.ok(rs.some((r) => r.price === '₺585' && /tek bilet/.test(r.meta)));
    assert.ok(!rs.some((r) => r.times === '18:05 → 19:46' && /aynı tren/.test(r.meta)), 'no 2-ticket split of the 18:05');
  });

  it('birden çok hedefte her biri için en iyi rotayı ayrı gösterir', async () => {
    server.scenario.seats['210566|ANK>BOZ'] = [3, 585];
    const win = await journey(server, { tick: ['18:30', '21:00'] });
    H.openTab(win, 'Rotalar');
    const targets = H.all(win, '.target').map((t) => H.textOf(t));
    assert.equal(targets.length, 2);
    assert.match(targets[0], /^18:30 ₺620/);
    assert.match(targets[1], /^21:00 ₺585 · varış 22:41 tek bilet/);
  });
});
