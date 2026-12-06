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

  it('tik atılınca sıradaki aramayı forma yazar, Ara butonuna odaklanır ama basmaz', async () => {
    const win = await H.openPage(server, { form: true });
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ESKİŞEHİR'), 'form to hold Ankara Gar → Eskişehir', 6000);
    await H.waitFor(() => /Form hazır: Ankara Gar → Eskişehir/.test(H.text(win, '.next')), 'ready message');
    const btn = win.document.getElementById('searchSeferButton');
    assert.equal(win.document.activeElement, btn, 'search button focused, ready for Enter');
    assert.equal(btn.clicks, 0, 'never pressed by the script');
  });

  it('her aramadan sonra bir sonrakine geçer', async () => {
    const win = await H.openPage(server, { form: true });
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ESKİŞEHİR'), 'first fill', 6000);
    await H.search(win, server, 'ANK', 'ESK');
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'POLATLI YHT'), 'second fill', 6000);
    await H.search(win, server, 'ANK', 'POL');
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ERYAMAN YHT'), 'third fill', 6000);
    await H.search(win, server, 'ANK', 'ERY');  // "no service"
    await H.waitFor(() => filled(win, 'POLATLI YHT', 'BOZÜYÜK YHT'), 'moves on after no-service', 6000);
    assert.equal(win.document.getElementById('searchSeferButton').clicks, 0);
  });

  it('site formu sıfırlarsa yeniden doldurur', async () => {
    const win = await H.openPage(server, { form: true });
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ESKİŞEHİR'), 'first fill', 6000);
    win.document.getElementById('toTrainInput').value = 'BOZÜYÜK YHT , BİLECİK'; // the site puts the old search back
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ESKİŞEHİR'), 'refill', 6000);
  });

  it('otomatik doldurma kapalıysa yalnızca "Formu doldur" ile yazar', async () => {
    const win = await H.openPage(server, { form: true });
    H.root(win).querySelector('[aria-label="Ayarlar"]').click();
    const auto = H.all(win, 'input[type=checkbox]')[0];
    auto.checked = false; auto.dispatchEvent(new win.Event('change'));
    H.clickText(win, '.btn', 'Bitti');
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.sleep(2500);
    assert.equal(field(win, 'toTrainInput'), '', 'not filled on its own');
    H.clickText(win, '.next .btn', 'Formu doldur');
    await H.waitFor(() => filled(win, 'ANKARA GAR', 'ESKİŞEHİR'), 'manual fill', 6000);
  });

  it('form yoksa aramanın elle yapılması gerektiğini söyler', async () => {
    const win = await H.openPage(server);   // no form on this page
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    await H.waitFor(() => /Form bulunamadı/.test(H.text(win, '.next')), 'no-form message', 6000);
  });
});
