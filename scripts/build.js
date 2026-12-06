'use strict';
// Builds the site into public/: the landing page with the first lines of the
// current script (the rest is fetched from the script file when it is opened or
// copied, so the page stays light) and the real panel as its sample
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
const PRE = /<pre id="code"([^>]*)>[\s\S]*?(<\/pre>)/;
// Lines shown in the folded code box before the script is fetched.
const PREVIEW = 18;
const SAMPLE = /<div inert><!-- npm run build: [^>]*--><\/div>/;

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// {{price}}, {{dep}} … in the page are the sample's best route (see panel-sample.js);
// {{version}} is the script's.
const FACT = /\{\{(\w+)\}\}/g;

function render(html, script, sample) {
  if (!PRE.test(html)) throw new Error('site/index.html: no <pre id="code"> block');
  if (!SAMPLE.test(html)) throw new Error('site/index.html: no panel sample placeholder');
  const ver = (script.match(/@version\s+(\S+)/) || [])[1] || '';
  return html
    .replace(FACT, (_, k) => {
      if (k === 'version') return ver;
      if (!(k in sample.facts)) throw new Error(`site/index.html: unknown {{${k}}}`);
      return sample.facts[k];
    })
    .replace(PRE, (_, attrs, close) => {
      const lines = script.replace(/\n$/, '').split('\n');
      return `<pre id="code"${attrs} data-lines="${lines.length}" data-version="${escapeHtml(ver)}" data-src="${path.basename(SRC)}">` +
        escapeHtml(lines.slice(0, PREVIEW).join('\n')) + close;
    })
    .replace(SAMPLE, () => `<div inert><template shadowrootmode="open">${sample.html}</template></div>`);
}

/** The ==UserScript== block of a script, for its .meta.js. */
function metaOf(script) {
  const m = script.match(/^\/\/ ==UserScript==[\s\S]*?^\/\/ ==\/UserScript==\n/m);
  if (!m) throw new Error('src: no ==UserScript== block');
  return m[0];
}

async function build(out = OUT) {
  const script = fs.readFileSync(SRC, 'utf8');
  const sample = await panelSample();
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), render(fs.readFileSync(PAGE, 'utf8'), script, sample));
  fs.copyFileSync(SRC, path.join(out, path.basename(SRC)));
  // Tampermonkey checks @updateURL for a newer @version: the header alone is enough.
  fs.writeFileSync(path.join(out, path.basename(SRC).replace(/\.user\.js$/, '.meta.js')), metaOf(script));
  // llms.txt, robots.txt, sitemap.xml, the icons: served as they are.
  for (const f of fs.readdirSync(path.dirname(PAGE))) {
    if (f !== path.basename(PAGE)) fs.copyFileSync(path.join(path.dirname(PAGE), f), path.join(out, f));
  }
  return out;
}

if (require.main === module) build().then((out) => console.log('yazıldı:', path.relative(ROOT, out)), (e) => { console.error(e); process.exit(1); });

module.exports = { render, build, metaOf, SRC, PAGE, PREVIEW };
