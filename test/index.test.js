'use strict';
// The landing page embeds the script for its "copy" button. It must be the
// same script as src/, or people copy an old version.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { render, SRC, INDEX } = require('../scripts/build-index');

describe('index.html', () => {
  it('içindeki kod src/ ile aynı (değilse: npm run build)', () => {
    const html = fs.readFileSync(INDEX, 'utf8');
    assert.ok(html === render(html, fs.readFileSync(SRC, 'utf8')), 'index.html eski; npm run build çalıştır');
  });
});
