'use strict';
// Test harness: a local stand-in for ebilet's train-availability endpoint, a
// jsdom page that loads the userscript unmodified, and helpers that search
// with a real XMLHttpRequest and read the panel through its shadow root.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const SCRIPT = fs.readFileSync(path.join(__dirname, '..', 'src', 'ebilet-koltuk-bulucu.user.js'), 'utf8');

/* ------------------------------------------------------------------ *
 *  A small line: Ankara Gar → Eryaman → Polatlı → Eskişehir → İstanbul  *
 * ------------------------------------------------------------------ */
const ST = {
  ANK: { id: 98, name: 'ANKARA GAR' },
  ERY: { id: 1306, name: 'ERYAMAN YHT' },
  POL: { id: 244, name: 'POLATLI YHT' },
  ESK: { id: 93, name: 'ESKİŞEHİR' },
  IST: { id: 1325, name: 'İSTANBUL(SÖĞÜTLÜÇEŞME)' },
};
const ORDER = ['ANK', 'ERY', 'POL', 'ESK', 'IST'];
const MIN_FROM_START = { ANK: 0, ERY: 14, POL: 36, ESK: 86, IST: 270 };
const keyOf = (id) => Object.keys(ST).find((k) => ST[k].id === id);

// Default day: 6 December 2026 (Istanbul). The site sends the UTC start of that day.
const DAY_API = '05-12-2026 21:00:00';
const NEXT_DAY_API = '06-12-2026 21:00:00';

/**
 * A scenario says which trains run and how many sellable seats each has on
 * each stop pair. seats key: "<trainId>|<FROM>><TO>" -> [economySeats, price].
 * Unlisted pairs are full. Every train also has 1–2 wheelchair seats (DSB),
 * which the script must ignore.
 */
function defaultScenario() {
  return {
    trains: { 210462: '17:25', 209996: '17:50', 210116: '18:05', 210294: '18:30', 210566: '21:00' },
    seats: {
      '210462|ANK>POL': [11, 240],
      '209996|ANK>POL': [5, 245],
      '210116|ANK>POL': [3, 240],
      '210116|POL>IST': [4, 380],
      '210294|POL>ESK': [2, 300],
      '210294|ESK>IST': [6, 160],
      '210462|ESK>IST': [1, 160],
    },
    business: {},            // same shape as seats, for a BUSİNESS class
    skips: {},               // trainId -> station keys the train passes without stopping
    slow: {},                // trainId -> how many times longer it takes than the others
    noService: new Set(['ANK>ERY']),   // answered with HTTP 400 code 604
    refuse: new Set(),       // answered with HTTP 400 (another code), every time
    failOnce: new Set(),     // answered once with HTTP 500
    requests: [],            // every search the server saw: "FROM>TO"
  };
}

function makeTrain(sc, id, from, to, date) {
  const [hh, mm] = sc.trains[id].split(':').map(Number);
  const day = date === NEXT_DAY_API ? 7 : 6;
  const base = Date.UTC(2026, 11, day, hh - 3, mm);
  const segments = [];
  const skip = sc.skips[id] || [];
  const stops = ORDER.slice(ORDER.indexOf(from), ORDER.indexOf(to) + 1).filter((k) => k === from || k === to || !skip.includes(k));
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1];
    segments.push({
      id: Number(`${id}${i}`),
      departureTime: base + MIN_FROM_START[a] * (sc.slow[id] || 1) * 60000,
      arrivalTime: base + MIN_FROM_START[b] * (sc.slow[id] || 1) * 60000,
      segment: { departureStation: { id: ST[a].id, name: ST[a].name }, arrivalStation: { id: ST[b].id, name: ST[b].name } },
    });
  }
  const [eco, ecoPrice] = sc.seats[`${id}|${from}>${to}`] || [0, null];
  const [biz, bizPrice] = sc.business[`${id}|${from}>${to}`] || [0, null];
  const dsb = { cabinClass: { id: 12, code: 'DSB', name: 'TEKERLEKLİ SANDALYE' }, availabilityCount: 2, minPrice: 99 };
  return {
    id: Number(id) + (day === 7 ? 1 : 0),
    number: String(81000 + (Number(id) % 1000)),
    type: (sc.types || {})[id] || 'YHT',
    segments,
    cabinClassAvailabilities: [dsb],
    availableFareInfo: [{
      fareFamily: { id: 1, name: 'STANDART' },
      cabinClasses: [
        { cabinClass: { id: 1, code: 'C', name: 'BUSİNESS' }, availabilityCount: biz, minPrice: biz ? bizPrice : null },
        { cabinClass: { id: 2, code: 'Y', name: 'EKONOMİ' }, availabilityCount: eco, minPrice: eco ? ecoPrice : null },
        dsb,
      ],
    }],
  };
}

/* ------------------------------------------------------------------ *
 *  Local server                                                        *
 * ------------------------------------------------------------------ */
async function startServer() {
  const state = { sc: defaultScenario() };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const send = (status, obj) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
      if (req.method === 'POST' && req.url.startsWith('/tms/train/train-availability')) {
        const body = JSON.parse(raw);
        const r = body.searchRoutes[0];
        const from = keyOf(r.departureStationId), to = keyOf(r.arrivalStationId);
        const pair = `${from}>${to}`;
        const sc = state.sc;
        sc.requests.push(pair);
        if (sc.failOnce.has(pair)) { sc.failOnce.delete(pair); return send(500, { message: 'Internal error' }); }
        if (sc.noService.has(pair)) return send(400, { code: 604, message: 'Sefer bulunamadı' });
        if (sc.refuse.has(pair)) return send(400, { code: 400, message: 'Geçersiz istek' });
        const trains = Object.keys(sc.trains).map((id) => makeTrain(sc, id, from, to, r.departureDate));
        return send(200, { legCount: 1, trainLegs: [{ resultCount: trains.length, trainAvailabilities: trains.map((t) => ({ trains: [t] })) }] });
      }
      if (req.method === 'POST' && req.url.startsWith('/tms/train/availability-calendar')) {
        return send(200, { days: [] });
      }
      send(404, {});
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    get scenario() { return state.sc; },
    reset() { state.sc = defaultScenario(); return state.sc; },
    close: () => new Promise((r) => server.close(r)),
  };
}

/* ------------------------------------------------------------------ *
 *  Page                                                                *
 * ------------------------------------------------------------------ */
// A copy of ebilet's search form: a toggle input inside a .dropdown, a text
// box that filters stations, and station buttons labelled
// "İstasyon NAME , CITY". Picking one writes "NAME , CITY" into the toggle.
const FORM_HTML = `
<div class="dropdown searchDropdown" id="fromWrap">
  <input id="fromTrainInput" name="Tren kalkış" type="text" readonly>
  <div class="menu"><input type="text" placeholder="Şehir veya istasyon girin."><div class="list"></div></div>
</div>
<div class="dropdown searchDropdown" id="toWrap">
  <input id="toTrainInput" name="Tren varış" type="text" readonly>
  <div class="menu"><input type="text" placeholder="Şehir veya istasyon girin."><div class="list"></div></div>
</div>
<button id="searchSeferButton" type="button">Sefer Ara</button>`;

const CITY = { ANK: 'ANKARA', ERY: 'ANKARA', POL: 'ANKARA', ESK: 'ESKİŞEHİR', IST: 'İSTANBUL' };

// win.__missing: station keys the list leaves out, as ebilet's list sometimes does.
function wireForm(win, missing = []) {
  const doc = win.document;
  win.__missing = new Set(missing);
  for (const wrapId of ['fromWrap', 'toWrap']) {
    const wrap = doc.getElementById(wrapId);
    const toggle = wrap.querySelector('input[readonly]');
    const box = wrap.querySelector('.menu input');
    const list = wrap.querySelector('.list');
    toggle.addEventListener('click', () => wrap.classList.add('show'));
    box.addEventListener('input', () => {
      const q = box.value.toLocaleUpperCase('tr-TR');
      list.innerHTML = '';
      for (const k of Object.keys(ST)) {
        if (win.__missing.has(k) || !ST[k].name.includes(q.split(' ')[0])) continue;
        const b = doc.createElement('button');
        b.className = 'dropdown-item station';
        b.textContent = `İstasyon ${ST[k].name} , ${CITY[k]}`;
        b.addEventListener('click', () => { toggle.value = `${ST[k].name} , ${CITY[k]}`; wrap.classList.remove('show'); });
        list.appendChild(b);
      }
    });
  }
  const btn = doc.getElementById('searchSeferButton');
  btn.clicks = 0;
  btn.addEventListener('click', () => { btn.clicks++; });
}

// jsdom has no layout and no innerText. The script uses both to find visible
// form fields and read button labels, so give them simple stand-ins.
function polyfill(win) {
  Object.defineProperty(win.HTMLElement.prototype, 'innerText', {
    configurable: true,
    get() { return this.textContent; },
    set(v) { this.textContent = v; },
  });
  Object.defineProperty(win.HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get() { return this.isConnected && !this.hidden ? this.ownerDocument.body : null; },
  });
}

/**
 * Open a page on the fake site with the script loaded.
 * opts.form: include the ebilet-like search form
 * opts.missing: station keys the form's station list leaves out
 * opts.storage: localStorage entries to start with (to simulate a reload)
 */
async function openPage(server, opts = {}) {
  // Quiet console (the script logs a line on load); page errors are still collected.
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(e.message));
  vc.on('error', (...a) => errors.push(a.map(String).join(' ')));
  const dom = new JSDOM(`<!doctype html><html><head></head><body>${opts.form ? FORM_HTML : ''}</body></html>`, {
    url: server.origin + '/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc,
  });
  const win = dom.window;
  polyfill(win);
  win.__errors = errors;
  for (const [k, v] of Object.entries(opts.storage || {})) win.localStorage.setItem(k, v);
  if (opts.form) wireForm(win, opts.missing);
  if (opts.beforeScript) opts.beforeScript(win);
  win.eval(SCRIPT);
  await waitFor(() => win.document.getElementById('bilet-panel'), 'panel to appear');
  return win;
}

function snapshotStorage(win) {
  const out = {};
  for (let i = 0; i < win.localStorage.length; i++) { const k = win.localStorage.key(i); out[k] = win.localStorage.getItem(k); }
  return out;
}

/** Search the way the site does: a POST from the page, through XMLHttpRequest. */
function search(win, server, from, to, date = DAY_API) {
  return new Promise((resolve, reject) => {
    const x = new win.XMLHttpRequest();
    x.open('POST', `${server.origin}/tms/train/train-availability?environment=dev&userId=1`);
    x.setRequestHeader('Content-Type', 'application/json');
    x.onload = () => setTimeout(() => resolve(x.status), 20);
    x.onerror = () => reject(new Error('xhr failed'));
    x.send(JSON.stringify({
      searchRoutes: [{ departureStationId: ST[from].id, departureStationName: ST[from].name, arrivalStationId: ST[to].id, arrivalStationName: ST[to].name, departureDate: date }],
      passengerTypeCounts: [{ id: 0, count: server.scenario.people || 1 }], searchReservation: false, searchType: 'DOMESTIC', blTrainTypes: ['TURISTIK_TREN'],
    }));
  });
}

/* ------------------------------------------------------------------ *
 *  Reading and driving the panel                                       *
 * ------------------------------------------------------------------ */
const root = (win) => win.document.getElementById('bilet-panel').shadowRoot;
const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
// Visible text with a space between separate pieces, like a reader sees it
// ("₺620 18:05 → 22:35", not "₺62018:05 → 22:35").
function textOf(el) {
  const parts = [];
  const walk = (n) => {
    if (n.nodeType === 3) parts.push(n.nodeValue);
    else if (n.nodeType === 1 && n.tagName !== 'STYLE') n.childNodes.forEach(walk);
  };
  walk(el);
  return norm(parts.join(' '));
}
const text = (win, sel = '.card, .pill') => { const e = root(win).querySelector(sel); return e ? textOf(e) : ''; };
const all = (win, sel) => [...root(win).querySelectorAll(sel)];

function clickText(win, sel, label) {
  const el = all(win, sel).find((e) => textOf(e).includes(label));
  if (!el) throw new Error(`no ${sel} with "${label}" — panel: ${text(win)}`);
  el.click();
}
/** The step the panel is on: start, run, paused or done. */
function phase(win) {
  const n = root(win).querySelector('.next');
  if (!n) return null;
  for (const p of ['guide', 'paused', 'done']) if (n.classList.contains(p)) return p === 'guide' ? 'start' : p;
  return 'run';
}
/** Open a tab; while the searches run there are none, so pause first. */
function openTab(win, label) {
  if (phase(win) === 'run') pause(win);
  clickText(win, '.tab', label);
}
/** "Duraklat" while the searches run (the tabs come back). */
function pause(win) { clickText(win, '.next .btn', 'Duraklat'); }
function resume(win) { clickText(win, '.next .btn', 'Devam et'); }

/** The Seferler row whose departure is "HH:MM". */
const rowAt = (win, t) => all(win, '.row').find((r) => textOf(r.querySelector('.tm')).startsWith(t));

/** Set the departure-time range ("HH:MM", "HH:MM"), or with by 'arr' the arrival one; no arguments: all day. */
function setRange(win, from, to, by) {
  root(win).querySelector('[data-k=range]').click();
  if (from == null) return clickText(win, '.rng .btn', 'Tüm gün');
  if (by) root(win).querySelector(`[data-k=rby-${by}]`).click();
  const [f, t] = all(win, '.rng input[type=time]');
  f.value = from; f.dispatchEvent(new win.Event('input'));
  t.value = to; t.dispatchEvent(new win.Event('input'));
  clickText(win, '.rng .btn', 'Uygula');
}

/** The next search the panel asks for, as ["FROM", "TO"] keys, or null. */
function nextSearch(win) {
  const r = root(win).querySelector('.next .route');
  if (!r) return null;
  const [a, b] = r.textContent.split(' → ').map((n) => n.trim().toLocaleUpperCase('tr-TR'));
  const k = (n) => Object.keys(ST).find((x) => ST[x].name.replace('YHT', '').trim() === n.replace('YHT', '').trim());
  return [k(a), k(b)];
}

/** Keep doing the search the panel asks for until it has none left. */
async function runAllSearches(win, server, limit = 20) {
  const done = [];
  for (let i = 0; i < limit; i++) {
    const n = nextSearch(win);
    if (!n) return done;
    done.push(n.join('>'));
    await search(win, server, n[0], n[1]);
  }
  throw new Error('panel kept asking for searches: ' + done.join(', '));
}

/** Route cards as plain objects, in the order shown (all of them, not only the first five). */
function routes(win) {
  const running = phase(win) === 'run';
  if (running) pause(win);
  openTab(win, 'Rotalar');
  const more = all(win, '.btn').find((b) => textOf(b).startsWith('Tüm rotalar'));
  if (more) more.click();
  const out = all(win, '.rc').map((c) => ({
    price: textOf(c.querySelector('.price')),
    times: textOf(c.querySelector('.times')),
    meta: textOf(c.querySelector('.meta')),
    transfers: [...c.querySelectorAll('.xfer')].map(textOf),
    text: textOf(c),
  }));
  if (running) resume(win);
  return out;
}

async function waitFor(fn, what, ms = 4000) {
  const t0 = Date.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what);
    await new Promise((r) => setTimeout(r, 25));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = {
  ST, DAY_API, NEXT_DAY_API, startServer, openPage, snapshotStorage, search,
  root, text, textOf, rowAt, all, clickText, phase, openTab, pause, resume, setRange, nextSearch, runAllSearches, routes, waitFor, sleep, norm,
};
