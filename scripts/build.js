'use strict';
// Builds the site into public/: the landing page with the current script
// embedded for its "Kodu kopyala" button and the real panel as its sample
// picture (scripts/panel-sample.js), and the script itself so
// Tampermonkey can install it from the page. public/ is not committed;
// GitHub Actions builds it and deploys it to Cloudflare (wrangler.jsonc).
//   npm run build

const fs = require('node:fs');
const path = require('node:path');
const { panelSample } = require('./panel-sample');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src', 'ebilet-koltuk-bulucu.user.js');
const PAGE = path.join(ROOT, 'site', 'index.html');
const OUT = path.join(ROOT, 'public');
const PRE = /(<pre id="code"[^>]*>)[\s\S]*?(<\/pre>)/;
const SAMPLE = /<div inert><!-- npm run build: [^>]*--><\/div>/;

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// {{price}}, {{dep}} … in the page are the sample's best route (see panel-sample.js).
const FACT = /\{\{(\w+)\}\}/g;

function render(html, script, sample) {
  if (!PRE.test(html)) throw new Error('site/index.html: no <pre id="code"> block');
  if (!SAMPLE.test(html)) throw new Error('site/index.html: no panel sample placeholder');
  return html
    .replace(FACT, (_, k) => {
      if (!(k in sample.facts)) throw new Error(`site/index.html: unknown {{${k}}}`);
      return sample.facts[k];
    })
    .replace(PRE, (_, open, close) => open + escapeHtml(script.replace(/\n$/, '')) + close)
    .replace(SAMPLE, () => `<div inert><template shadowrootmode="open">${sample.html}</template></div>`);
}

async function build(out = OUT) {
  const script = fs.readFileSync(SRC, 'utf8');
  const sample = await panelSample();
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), render(fs.readFileSync(PAGE, 'utf8'), script, sample));
  fs.copyFileSync(SRC, path.join(out, path.basename(SRC)));
  return out;
}

if (require.main === module) build().then((out) => console.log('yazıldı:', path.relative(ROOT, out)), (e) => { console.error(e); process.exit(1); });

module.exports = { render, build, SRC, PAGE };
