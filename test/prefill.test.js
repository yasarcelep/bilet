'use strict';
// Writing the next search into ebilet's form. The script must fill both
// stations and focus the search button, and must never press it.

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const H = require('./helpers');

const field = (win, id) => win.document.getElementById(id).value;
const filled = (win, from, to) => field(win, 'fromTrainInput').startsWith(from + ' ,') && field(win, 'toTrainInput').startsWith(to + ' ,');

describe('form doldurma', () => {
  let server;
  before(async () => { server = await H.startServer(); });
  after(() => server.close());
  beforeEach(() => server.reset());

  it('sıradaki aramayı forma yazar, Ara butonuna odaklanır ama basmaz; ne yapılacağını söyler', async () => {
    const win = await H.openPage(server, { form: true });
    await H.search(win, server, 'ANK', 'IST');
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ESKİŞEHİR'), 'form to hold Ankara Gar → Eskişehir', 6000);
    await H.waitFor(() => /Şimdi Enter tuşuna bas/.test(H.text(win, '.next .do')), 'ready message');
    assert.match(H.text(win, '.next'), /Ankara Gar → Eskişehir/);
    assert.match(H.text(win, '.next .do'), /Tarih 6 Aralık olmalı/);
    const btn = win.document.getElementById('searchSeferButton');
    assert.equal(win.document.activeElement, btn, 'search button focused, ready for Enter');
    assert.equal(btn.clicks, 0, 'never pressed by the script');
  });

  it('Ara düğmesi seçiliyken sayfanın geri kalanını karartır ve "Ara" yazar', async () => {
    const win = await H.openPage(server, { form: true });
    const btn = win.document.getElementById('searchSeferButton');
    btn.getBoundingClientRect = () => ({ left: 100, top: 200, right: 180, bottom: 236, width: 80, height: 36 });
    const spot = () => H.root(win).querySelector('.spot');
    assert.equal(spot().hidden, true, 'no dimming before anything is filled');
    await H.search(win, server, 'ANK', 'IST');
    await H.waitFor(() => !spot().hidden, 'spotlight', 6000);
    assert.equal(spot().style.left, '94px');
    assert.match(H.textOf(spot()), /Ara · Enter tuşuna bas/);
    btn.blur();                                         // the user clicked elsewhere
    assert.equal(spot().hidden, true);
    assert.match(H.text(win, '.next .do'), /Ara'ya bas/);
    btn.focus();
    assert.equal(spot().hidden, false);
    H.root(win).querySelector('[aria-label="Küçült"]').click();
    assert.equal(spot().hidden, true, 'not over a collapsed panel');
  });

  it('her aramadan sonra bir sonrakine geçer', async () => {
    // only a change of train at Polatlı at first, so it goes on to the 17:25's own 3-ticket route
    delete server.scenario.seats['210116|ANK>POL'];
    server.scenario.seats['210462|POL>ESK'] = [1, 120];
    const win = await H.openPage(server, { form: true });
    await H.search(win, server, 'ANK', 'IST');
    const steps = [['ANKARA GAR', 'ESKİŞEHİR'], ['ANKARA GAR', 'POLATLI YHT'], ['POLATLI YHT', 'İSTANBUL(SÖĞÜTLÜÇEŞME)'], ['POLATLI YHT', 'ESKİŞEHİR'], ['ESKİŞEHİR', 'İSTANBUL(SÖĞÜTLÜÇEŞME)']];
    const keys = { 'ANKARA GAR': 'ANK', 'POLATLI YHT': 'POL', 'ESKİŞEHİR': 'ESK', 'İSTANBUL(SÖĞÜTLÜÇEŞME)': 'IST' };
    for (const [a, b] of steps) {
      await H.waitFor(() => filled(win, a, b), `fill ${a} → ${b}`, 6000);
      await H.search(win, server, keys[a], keys[b]);
    }
    assert.equal(H.phase(win), 'done', 'the 17:25 goes the whole way: no more searches');
    assert.equal(win.document.getElementById('searchSeferButton').clicks, 0);
  });

  it('site formu sıfırlarsa yeniden doldurur', async () => {
    const win = await H.openPage(server, { form: true });
    await H.search(win, server, 'ANK', 'IST');
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ESKİŞEHİR'), 'first fill', 6000);
    win.document.getElementById('toTrainInput').value = 'İSTANBUL(SÖĞÜTLÜÇEŞME) , BİLECİK'; // the site puts the old search back
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ESKİŞEHİR'), 'refill', 6000);
  });

  it('otomatik doldurma kapalıysa yalnızca "Formu doldur" ile yazar', async () => {
    const win = await H.openPage(server, { form: true });
    H.root(win).querySelector('[aria-label="Ayarlar"]').click();
    const auto = H.all(win, 'input[type=checkbox]')[0];
    auto.checked = false; auto.dispatchEvent(new win.Event('change'));
    H.clickText(win, '.btn', 'Bitti');
    await H.search(win, server, 'ANK', 'IST');
    await H.sleep(2500);
    assert.equal(field(win, 'toTrainInput'), '', 'not filled on its own');
    H.clickText(win, '.next .btn', 'Formu doldur');
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ESKİŞEHİR'), 'manual fill', 6000);
  });

  it('form yoksa bunu söyler, aramayı atlamaz', async () => {
    const win = await H.openPage(server);   // no form on this page
    await H.search(win, server, 'ANK', 'IST');
    await H.waitFor(() => /Arama formu bulunamadı/.test(H.text(win, '.next')), 'no-form message', 6000);
    assert.deepEqual(H.nextSearch(win), ['ANK', 'ESK'], 'still the same search');
    assert.equal(Object.keys(win.__bilet.store.missed).length, 0);
  });

  it('listede olmayan istasyonu beklemeden atlar, sonda söyler; "Tekrar dene" yeniden dener', async () => {
    const win = await H.openPage(server, { form: true, missing: ['POL'] });
    await H.search(win, server, 'ANK', 'IST');
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ESKİŞEHİR'), 'first fill', 6000);
    await H.search(win, server, 'ANK', 'ESK');
    // Ankara Gar → Polatlı cannot be written: it moves on by itself
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ERYAMAN YHT'), 'skips to the next search', 9000);
    assert.equal(H.phase(win), 'run');
    assert.doesNotMatch(H.text(win, '.next'), /bulunamadı/, 'no word about it while searching');
    assert.ok(!server.scenario.requests.includes('ANK>POL'));
    await H.runAllSearches(win, server);
    assert.equal(H.phase(win), 'done');
    assert.match(H.text(win, '.next'), /Aramalar bitti · 3 \/ 4 yapıldı/);
    assert.match(H.text(win, '.next .warnbox'), /ebilet'te bulunamadı: Polatlı YHT Bu istasyon ebilet'in istasyon listesinde çıkmadı, 1 arama atlandı/);
    H.openTab(win, 'Geçmiş');
    assert.match(H.text(win, '[role=tabpanel]'), /atlandı · Polatlı YHT ebilet'te bulunamadı/);
    // the site lists it again: "Tekrar dene" searches it
    win.__missing.clear();
    H.clickText(win, '.next .btn', 'Tekrar dene');
    assert.equal(H.phase(win), 'run');
    assert.deepEqual(H.nextSearch(win), ['ANK', 'POL']);
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'POLATLI YHT'), 'retried', 6000);
    assert.equal(Object.keys(win.__bilet.store.missed).length, 0);
  });

  it('bulunamayan istasyonun diğer aramalarını hiç denemeden atlar', async () => {
    delete server.scenario.seats['210116|ANK>POL'];      // no train goes on from Polatlı: Eskişehir is tried twice
    const win = await H.openPage(server, { form: true, missing: ['ESK'] });
    await H.search(win, server, 'ANK', 'IST');
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'POLATLI YHT'), 'skips Ankara Gar → Eskişehir', 9000);
    await H.search(win, server, 'ANK', 'POL');
    await H.waitFor(() => filled(win, 'POLATLI YHT', 'İSTANBUL(SÖĞÜTLÜÇEŞME)'), 'Polatlı → İstanbul', 6000);
    const t0 = Date.now();
    await H.search(win, server, 'POL', 'IST');
    await H.waitFor(() => H.phase(win) === 'done', 'Polatlı → Eskişehir skipped', 6000);
    assert.ok(Date.now() - t0 < 3500, 'known missing: no waiting for the list');
    assert.ok(!server.scenario.requests.some((p) => p.includes('ESK')));
    assert.match(H.text(win, '.next .warnbox'), /ebilet'te bulunamadı: Eskişehir .*2 arama atlandı/);
  });
});
