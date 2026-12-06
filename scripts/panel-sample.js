'use strict';
// The landing page's "Örnek görünüm" is the real panel, not a drawing of it:
// the script runs in jsdom with the test scenario (Ankara Gar → İstanbul, changing seats at Eskişehir, all
// departures, paused part way through the searches) and the Rotalar view is
// copied out with the panel's own CSS. So the picture can never fall behind
// the script. The page's {{dep}}, {{tickets}} … come from the same route.
// The scenario's prices are made up; the page says so.
// Used by scripts/build.js.

const H = require('../test/helpers');

async function panelSample() {
  const server = await H.startServer();
  try {
    // The 18:05 changes seats at Eskişehir, as in the picture beside the page's title.
    const sc = server.scenario;
    delete sc.seats['210116|ANK>POL']; delete sc.seats['210116|POL>IST'];
    sc.seats['210116|ANK>ESK'] = [1, 290]; sc.seats['210116|ESK>IST'] = [1, 150];   // cheaper than waiting for the 18:30
    const win = await H.openPage(server, { form: true });
    await H.search(win, server, 'ANK', 'IST');
    for (let i = 0; i < 4; i++) {
      const next = H.nextSearch(win);
      await H.search(win, server, next[0], next[1]);
    }
    // the tabs are shown while the searches are paused
    if (H.phase(win) === 'run') H.pause(win);
    H.openTab(win, 'Rotalar');
    const root = H.root(win);
    const css = root.querySelector('style').textContent;
    const view = root.lastElementChild.innerHTML;
    // The numbers of the best route, for the page text around the picture.
    const best = root.querySelector('.rc.best');
    const legs = [...best.querySelectorAll('.stop .c')].map((c) => c.textContent.match(/₺[\d.,]+/)[0]);
    const stops = [...best.querySelectorAll('.stop b')].map((b) => b.textContent);
    const facts = {
      price: best.querySelector('.price').textContent,
      dep: stops[0], arr: stops.at(-1),
      tickets: String(legs.length), leg1: legs[0], leg2: legs[1],
      kind: /aynı tren/.test(best.querySelector('.meta').textContent) ? 'aynı tren' : 'aktarmalı',
      routes: root.querySelector('.tab em').textContent,
      progress: root.querySelector('[role=progressbar]').getAttribute('aria-valuetext'),
      via: best.querySelector('.xfer.same').textContent.split(' · ')[0],
      next: [...root.querySelectorAll('.next .msg')].map((e) => e.textContent).find((t) => t.startsWith('Sıradaki arama: ')).slice(16),
    };
    win.close();
    // Shown in a figure, not fixed to the corner of the screen.
    const fit = '.card{width:100%;max-height:560px}.body{overflow:hidden;-webkit-mask-image:linear-gradient(#000 80%,transparent);mask-image:linear-gradient(#000 80%,transparent)}';
    return { html: `<style>${css}${fit}</style>${view}`, facts };
  } finally {
    await server.close();
  }
}

module.exports = { panelSample };
