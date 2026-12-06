'use strict';
// Copies src/ebilet-koltuk-bulucu.user.js into index.html's <pre id="code">,
// so the "Kodu kopyala" button on the landing page always hands out the
// current script. Run after every change to the script: npm run build
// test/index.test.js fails if the two drift apart.

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src', 'ebilet-koltuk-bulucu.user.js');
const INDEX = path.join(ROOT, 'index.html');
const PRE = /(<pre id="code">)([\s\S]*?)(<\/pre>)/;

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function render(html, script) {
  if (!PRE.test(html)) throw new Error('index.html: no <pre id="code"> block');
  return html.replace(PRE, (_, open, __, close) => open + escapeHtml(script.replace(/\n$/, '')) + close);
}

if (require.main === module) {
  const html = fs.readFileSync(INDEX, 'utf8');
  const out = render(html, fs.readFileSync(SRC, 'utf8'));
  if (out === html) console.log('index.html güncel');
  else { fs.writeFileSync(INDEX, out); console.log('index.html güncellendi'); }
}

module.exports = { render, SRC, INDEX };
