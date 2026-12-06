'use strict';
// The landing page's "Örnek görünüm" is the real panel, not a drawing of it:
// the script runs in jsdom with the test scenario (Ankara Gar → Bozüyük,
// 18:30 target, part way through the searches) and the Rotalar view is
// copied out with the panel's own CSS. So the picture can never fall behind
// the script. Used by scripts/build.js.

const H = require('../test/helpers');

async function panelSample() {
  const server = await H.startServer();
  try {
    const win = await H.openPage(server, { form: true });
    await H.search(win, server, 'ANK', 'BOZ');
    H.tick(win, '18:30');
    for (let i = 0; i < 4; i++) {
      const next = H.nextSearch(win);
      await H.search(win, server, next[0], next[1]);
    }
    H.openTab(win, 'Rotalar');
    const root = H.root(win);
    const css = root.querySelector('style').textContent;
    const view = root.lastElementChild.innerHTML;
    win.close();
    // Shown in a figure, not fixed to the corner of the screen.
    const fit = '.card{width:100%;max-height:560px}.body{overflow:hidden;-webkit-mask-image:linear-gradient(#000 80%,transparent);mask-image:linear-gradient(#000 80%,transparent)}';
    return `<style>${css}${fit}</style>${view}`;
  } finally {
    await server.close();
  }
}

module.exports = { panelSample };
