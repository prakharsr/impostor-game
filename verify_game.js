#!/usr/bin/env node
/* verify_game.js — stub-DOM verification harness for impostor-game.html
 * Read-only against the game file. Runs the REAL inline script against a
 * minimal DOM stub and checks: bank shape, role-assignment distribution,
 * min-civilians invariant for all toggle combos, starter rotation,
 * hold-gate + lazy-DOM hygiene, and static markup security properties.
 * Usage: node verify_game.js [path/to/impostor-game.html]
 */
'use strict';
const fs = require('fs');
const path = require('path');

const HTML_PATH = process.argv[2] || path.join(__dirname, 'impostor-game.html');
const html = fs.readFileSync(HTML_PATH, 'utf8');

let passes = 0, failures = 0;
const failDetails = [];
function check(name, cond, detail) {
  if (cond) { passes++; console.log('PASS  ' + name); }
  else { failures++; failDetails.push(name); console.log('FAIL  ' + name + (detail ? '  -- ' + detail : '')); }
}
function section(t) { console.log('\n== ' + t + ' =='); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------------- extract the inline script ---------------- */
const scriptMatches = html.match(/<script\b[^>]*>[\s\S]*?<\/script>/g) || [];
section('STATIC MARKUP CHECKS');
check('exactly one inline <script>, no src attribute',
  scriptMatches.length === 1 && !/\bsrc\s*=/.test(scriptMatches[0].slice(0, 80)),
  'found ' + scriptMatches.length);
const src = scriptMatches.length ? scriptMatches[0].replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '') : '';
check('no external resources (<link> / <img>)', !/<link\b/i.test(html) && !/<img\b/i.test(html));

const vp = html.match(/<meta name="viewport"[^>]*>/);
check('viewport allows pinch-zoom (no user-scalable / maximum-scale)  [H4]',
  !!vp && !/user-scalable/.test(vp[0]) && !/maximum-scale/.test(vp[0]), vp && vp[0]);

const sensitive = ['wordCard', 'wordText', 'roleNote', 'cover', 'coverView', 'coverSub', 'impView',
  'hintBox', 'hintText', 'hintToggle', 'roleBanner', 'roleIcon', 'roleLabel',
  'doneWord', 'doneRoles', 'historyList'];
const ariaBad = [];
for (const id of sensitive) {
  const m = html.match(new RegExp('<[a-zA-Z]+\\b[^>]*\\bid="' + id + '"[^>]*>'));
  if (!m) { ariaBad.push(id + ': opening tag not found'); continue; }
  if (/aria-live/.test(m[0])) ariaBad.push(id + ': carries aria-live');
}
check('no aria-live on any word/hint/role container  [C2]', ariaBad.length === 0, ariaBad.join('; '));
const liveAll = html.match(/aria-live="[^"]*"/g) || [];
check('exactly two aria-live regions in markup: srAnnounce=polite, pCount=off',
  liveAll.length === 2 && liveAll.includes('aria-live="polite"') && liveAll.includes('aria-live="off"'),
  JSON.stringify(liveAll));
const srM = html.match(/<div id="srAnnounce"[^>]*>/);
check('dedicated sr-only live region exists (role=status)', !!srM && /role="status"/.test(srM[0]) && /sr-only/.test(srM[0]));
check('wordText / hintText / doneWord start EMPTY in markup  [C1/H1/M6]',
  /<div id="wordText"[^>]*>\s*<\/div>/.test(html) &&
  /<div class="hint-text" id="hintText">\s*<\/div>/.test(html) &&
  /id="doneWord"[^>]*>\s*<\/div>/.test(html));
check('cover is focusable role=button with tabindex=0  [H3]', /<div id="cover" role="button" tabindex="0"/.test(html));
check('cover has keydown/keyup/blur hold handlers  [H3]',
  /cover\.addEventListener\('keydown'/.test(src) && /cover\.addEventListener\('keyup'/.test(src) && /cover\.addEventListener\('blur'/.test(src));
check('no innerHTML / document.write / storage / network in script  [M3]',
  !/innerHTML|insertAdjacentHTML|document\.write|localStorage|sessionStorage|fetch\(|XMLHttpRequest|eval\(/.test(src));

/* ---------------- minimal DOM stub ---------------- */
class El {
  constructor(tag) {
    this.tagName = String(tag).toLowerCase();
    this.id = '';
    this.attrs = Object.create(null);
    this.style = {};
    this.children = [];
    this.parent = null;
    this._text = '';
    this._classes = new Set();
    this.listeners = Object.create(null);
    this.disabled = false;
    this.value = '';
    this.type = '';
    this.placeholder = '';
    this.maxLength = -1;
    this.onclick = null;
  }
  get className() { return Array.from(this._classes).join(' '); }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get classList() {
    const self = this;
    return {
      add() { for (const c of arguments) self._classes.add(c); },
      remove() { for (const c of arguments) self._classes.delete(c); },
      contains(c) { return self._classes.has(c); },
      toggle(c) { if (self._classes.has(c)) { self._classes.delete(c); return false; } self._classes.add(c); return true; }
    };
  }
  get textContent() { let s = this._text; for (const c of this.children) s += c.textContent; return s; }
  set textContent(v) { this.children.length = 0; this._text = (v === null || v === undefined) ? '' : String(v); }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  setAttribute(k, v) { if (k === 'class') this.className = v; else this.attrs[k] = String(v); }
  getAttribute(k) { return k === 'class' ? this.className : (k in this.attrs ? this.attrs[k] : null); }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  focus() { if (DOC.activeElement !== undefined) DOC.activeElement = this; }
  querySelector(sel) { const r = this.querySelectorAll(sel); return r.length ? r[0] : null; }
  querySelectorAll(sel) { return matchAll(this, sel); }
}
function parseSel(sel) {
  return sel.split(',').map(g => g.trim().split(/\s+/).map(part => {
    const t = { tag: null, id: null, classes: [], attrs: [] };
    const m = part.match(/^([a-zA-Z][\w-]*)?((?:[#.][\w-]+|\[[^\]]+\])*)$/);
    if (!m) throw new Error('unsupported selector part: ' + part);
    if (m[1]) t.tag = m[1].toLowerCase();
    const tre = /([#.][\w-]+|\[[^\]]+\])/g; let tm;
    while ((tm = tre.exec(m[2] || ''))) {
      const tk = tm[1];
      if (tk[0] === '#') t.id = tk.slice(1);
      else if (tk[0] === '.') t.classes.push(tk.slice(1));
      else {
        const inner = tk.slice(1, -1), eq = inner.indexOf('=');
        if (eq >= 0) t.attrs.push({ name: inner.slice(0, eq), value: inner.slice(eq + 1).replace(/^["']|["']$/g, '') });
        else t.attrs.push({ name: inner, value: undefined });
      }
    }
    return t;
  }));
}
function matchPart(el, t) {
  if (t.tag && el.tagName !== t.tag) return false;
  if (t.id && el.id !== t.id) return false;
  for (const c of t.classes) if (!el._classes.has(c)) return false;
  for (const a of t.attrs) if (!(a.name in el.attrs)) return false;
  return true;
}
function matchesChain(el, parts) {
  function from(e, i) {
    if (i < 0) return true;
    if (!matchPart(e, parts[i])) return false;
    return e.parent ? from(e.parent, i - 1) : false;
  }
  return from(el, parts.length - 1);
}
function matchAll(root, sel) {
  const groups = parseSel(sel), out = [];
  (function walk(e) {
    for (const c of e.children.slice()) {
      for (const parts of groups) if (matchesChain(c, parts)) { out.push(c); break; }
      walk(c);
    }
  })(root);
  return out;
}
class TextNode {
  constructor(t) {
    this._t = String(t);
    this.tagName = '#text'; this.id = ''; this._classes = new Set();
    this.attrs = Object.create(null); this.children = []; this.parent = null; this.style = {};
  }
  get textContent() { return this._t; }
  set textContent(v) { this._t = String(v); }
}
const registry = Object.create(null);
const root = new El('div'); root.id = 'app';
const DOC = {
  body: root, activeElement: null,
  getElementById(id) { return registry[id] || null; },
  createElement(tag) { return new El(tag); },
  createTextNode(t) { return new TextNode(t); },
  querySelectorAll(sel) { return matchAll(root, sel); },
  querySelector(sel) { const r = matchAll(root, sel); return r.length ? r[0] : null; }
};
// sections -> .screen elements with their tabindex headings
const sectionRe = /<section class="([^"]*)" id="(\w+)"[^>]*>([\s\S]*?)<\/section>/g;
let sm;
while ((sm = sectionRe.exec(html))) {
  const scr = new El('section'); scr.className = sm[1]; scr.id = sm[2];
  registry[sm[2]] = scr; root.appendChild(scr);
  const hm = sm[3].match(/<h([12])\b[^>]*\bid="([^"]+)"[^>]*\btabindex="-1"/);
  if (hm && !registry[hm[2]]) {
    const h = new El('h' + hm[1]); h.id = hm[2]; h.setAttribute('tabindex', '-1');
    registry[hm[2]] = h; scr.appendChild(h);
  }
}
// every other id in the markup -> a stub element attached to root
const idRe = /id="([^"]+)"/g; let im;
while ((im = idRe.exec(html))) {
  if (registry[im[1]]) continue;
  const el = new El('div'); el.id = im[1]; registry[im[1]] = el; root.appendChild(el);
}

/* ---------------- evaluate the real game script ---------------- */
const tail = `
;__api.set = function(p){
  if ('numPlayers' in p) numPlayers = p.numPlayers;
  if ('numImpostors' in p) numImpostors = p.numImpostors;
  if ('hintsEnabled' in p) hintsEnabled = p.hintsEnabled;
  if ('undercoverEnabled' in p) undercoverEnabled = p.undercoverEnabled;
  if ('seerEnabled' in p) seerEnabled = p.seerEnabled;
  if ('names' in p) names = p.names;
  if ('starterIdx' in p) starterIdx = p.starterIdx;
  if ('roundNum' in p) roundNum = p.roundNum;
  if ('lastCat' in p) lastCat = p.lastCat;
};
__api.state = function(){ return { numPlayers, numImpostors, hintsEnabled, undercoverEnabled, seerEnabled, names: names.slice(), starterIdx, order: order.slice(), current, roundNum, lastCat }; };
__api.round = function(){ return round; };
__api.roleOf = roleOf;
__api.pickRound = pickRound;
__api.clampImpostors = clampImpostors;
__api.updateCounts = updateCounts;
__api.maxImpostorsEff = maxImpostorsEff;
__api.canAddUndercover = canAddUndercover;
__api.canAddSeer = canAddSeer;
__api.CONFIG = CONFIG;
__api.WORDS = WORDS;
__api.ROLE_META = ROLE_META;
__api.showReveal = showReveal;
__api.el = function(id){ return document.getElementById(id); };
__api.domText = function(){ return document.body.textContent; };
__api.fireCover = function(type, ev){ var c = document.getElementById('cover'); (c.listeners[type] || []).forEach(function(f){ f(ev || { preventDefault: function(){}, key: '', code: '' }); }); };
__api.hideNextClick = function(){ document.getElementById('hideNext').onclick(); };
__api.hintToggleClick = function(){ document.getElementById('hintToggle').onclick(); };
`;
const api = {};
try {
  new Function('document', 'window', '__api', src + tail)(DOC, { scrollTo() {} }, api);
  check('inline script evaluates against stub DOM without throwing', true);
} catch (e) {
  check('inline script evaluates against stub DOM without throwing', false, e.message);
  console.log('\nCannot continue without a working script evaluation.');
  process.exit(1);
}

/* ================= CHECK 1: bank shape ================= */
section('CHECK 1: WORD BANK SHAPE');
const W = api.WORDS, cats = Object.keys(W);
check('17 categories', cats.length === 17, 'got ' + cats.length + ': ' + cats.join(', '));
let total = 0, shapeOk = true, ucNeWord = true, ucSameCat = true;
const catSizes = {};
const allWords = new Set();
const hints = [];
for (const cat of cats) {
  const list = W[cat];
  catSizes[cat] = Array.isArray(list) ? list.length : -1;
  total += catSizes[cat] > 0 ? catSizes[cat] : 0;
  const catWords = new Set(Array.isArray(list) ? list.map(e => String(e[0]).toLowerCase()) : []);
  for (const e of (Array.isArray(list) ? list : [])) {
    if (!Array.isArray(e) || e.length !== 4 || e.some(x => typeof x !== 'string' || !x.trim())) { shapeOk = false; continue; }
    if (e[2].toLowerCase() === e[0].toLowerCase()) ucNeWord = false;
    if (!catWords.has(e[2].toLowerCase())) ucSameCat = false;
    allWords.add(e[0].toLowerCase()); allWords.add(e[2].toLowerCase());
    hints.push({ text: e[1], where: cat + ' / ' + e[0] + ' (vagueHint)' });
    hints.push({ text: e[3], where: cat + ' / uc:' + e[2] + ' (undercoverHint)' });
  }
}
check('every entry has 4 non-empty string fields', shapeOk);
check('136 entries total', total === 136, 'got ' + total);
check('8 entries in every category', Object.values(catSizes).every(n => n === 8), JSON.stringify(catSizes));
check('undercover word != civilian word (every entry)', ucNeWord);
check('undercover word belongs to the same category', ucSameCat);
const hc = new Map();
for (const h of hints) { const k = h.text.trim().toLowerCase(); hc.set(k, (hc.get(k) || 0) + 1); }
const dupes = Array.from(hc.entries()).filter(([, n]) => n > 1);
check('272 hints, all unique', hints.length === 272 && dupes.length === 0,
  'hints=' + hints.length + (dupes.length ? ' dupes=' + JSON.stringify(dupes) : ''));
function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
const wordList = Array.from(allWords);
const leaks = [];
for (const h of hints) for (const w of wordList) {
  const re = new RegExp('(?:^|[^A-Za-z0-9])' + escRe(w) + '(?:$|[^A-Za-z0-9])', 'i');
  if (re.test(h.text)) leaks.push(h.where + ' contains "' + w + '"');
}
check('no hint contains any bank word as a whole word (phrase level)', leaks.length === 0,
  leaks.length + ' leaks: ' + leaks.slice(0, 8).join(' | '));
// Hint vagueness guards (mechanical proxies for the house style): hints must
// stay short fragments, never descriptive sentences, and must not name the
// category they belong to. Vagueness itself is a writing rule, judged on review.
const hintLenBad = hints.filter(h => {
  const n = h.text.trim().split(/\s+/).length;
  return n < 4 || n > 13;
});
check('every hint is 4-13 words (short fragment, never a description)', hintLenBad.length === 0,
  hintLenBad.length + ' out of range: ' + hintLenBad.slice(0, 5).map(h => h.where + ' (' + h.text.trim().split(/\s+/).length + 'w)').join(' | '));
const catLeaks = [];
for (const h of hints) {
  const cat = h.where.split(' / ')[0];
  const re = new RegExp('(?:^|[^A-Za-z0-9])' + escRe(cat) + '(?:$|[^A-Za-z0-9])', 'i');
  if (re.test(h.text)) catLeaks.push(h.where + ' names its category "' + cat + '"');
}
check('no hint names its own category', catLeaks.length === 0, catLeaks.slice(0, 5).join(' | '));
// informational: token-level check (stricter; cross-category false positives possible)
const STOP = new Set(['on', 'the', 'and', 'of', 'a', 'an', 'in', 'at', 'to', 'for', 'with', 'or']);
const tokLeaks = [];
for (const bw of wordList) {
  for (const tok of bw.split(/\s+/)) {
    if (tok.length < 3 || STOP.has(tok.toLowerCase())) continue;
    const re = new RegExp('(?:^|[^A-Za-z0-9])' + escRe(tok) + '(?:$|[^A-Za-z0-9])', 'i');
    for (const h of hints) if (re.test(h.text)) tokLeaks.push('"' + tok + '" (from "' + bw + '") in ' + h.where);
  }
}
console.log('INFO  token-level bank-term occurrences in hints (stricter than required): ' +
  (tokLeaks.length ? tokLeaks.length + ' -> ' + tokLeaks.join(' | ') : 'none'));

/* ================= CHECK 2: distribution ================= */
async function distributionChecks() {
  section('CHECK 2: ROLE-ASSIGNMENT DISTRIBUTION (1000 rounds)');
  api.set({ names: ['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6'], numPlayers: 7, numImpostors: 1,
            undercoverEnabled: true, seerEnabled: true, starterIdx: null, roundNum: 0, lastCat: null });
  const N = 1000;
  const imp = new Array(7).fill(0), uc = new Array(7).fill(0), seer = new Array(7).fill(0), civ = new Array(7).fill(0);
  let structOk = true, disjointOk = true, civMinOk = true, roleOk = true;
  for (let r = 0; r < N; r++) {
    api.pickRound();
    const rd = api.round();
    if (rd.impostors.size !== 1 || rd.undercover.size !== 1 || rd.seerIdx === null) structOk = false;
    const all = Array.from(rd.impostors).concat(Array.from(rd.undercover), [rd.seerIdx]);
    if (new Set(all).size !== all.length) disjointOk = false;
    if (7 - all.length < 2) civMinOk = false;
    for (let p = 0; p < 7; p++) {
      const role = api.roleOf(p);
      const inImp = rd.impostors.has(p), inUc = rd.undercover.has(p), isSeer = rd.seerIdx === p;
      if ((role === 'impostor' && !inImp) || (role === 'undercover' && !inUc) || (role === 'seer' && !isSeer) ||
          (role === 'civilian' && (inImp || inUc || isSeer))) roleOk = false;
      if (role === 'impostor') imp[p]++; else if (role === 'undercover') uc[p]++;
      else if (role === 'seer') seer[p]++; else civ[p]++;
    }
  }
  check('structure every round: exactly 1 impostor + 1 undercover + 1 seer, disjoint, >=2 civilians',
    structOk && disjointOk && civMinOk && roleOk);
  const band = (a, lo, hi) => a.every(c => c >= lo && c <= hi);
  check('impostor spread uniform-ish across 7 players', band(imp, 95, 195), JSON.stringify(imp));
  check('undercover spread uniform-ish', band(uc, 95, 195), JSON.stringify(uc));
  check('seer spread uniform-ish', band(seer, 95, 195), JSON.stringify(seer));
  check('civilian counts = remainder (sum 4000)', civ.reduce((a, b) => a + b, 0) === 4000 && band(civ, 480, 660), JSON.stringify(civ));
  check('role totals exact (1000 each)',
    imp.reduce((a, b) => a + b, 0) === N && uc.reduce((a, b) => a + b, 0) === N && seer.reduce((a, b) => a + b, 0) === N);

  api.set({ numPlayers: 3, numImpostors: 1, undercoverEnabled: true, seerEnabled: true, names: ['A', 'B', 'C'] });
  let clampOk = true;
  for (let r = 0; r < 200; r++) {
    api.pickRound();
    const rd = api.round();
    if (rd.impostors.size !== 1 || rd.undercover.size !== 0 || rd.seerIdx !== null) clampOk = false;
  }
  check('3p with uc+seer FORCED on (UI-unreachable): clamps to 1 imp / 0 uc / 0 seer / 2 civ', clampOk);

  api.set({ numPlayers: 3, numImpostors: 3, undercoverEnabled: false, seerEnabled: false });
  const t0 = Date.now();
  api.pickRound();
  check('N1 clamp: numImpostors=3 at 3p -> 1 impostor, no infinite loop',
    api.round().impostors.size === 1 && Date.now() - t0 < 2000, 'imp=' + api.round().impostors.size);

  api.set({ numPlayers: 12, numImpostors: 3, undercoverEnabled: true, seerEnabled: true,
            names: Array.from({ length: 12 }, (_, i) => 'P' + i) });
  const imp12 = new Array(12).fill(0);
  let s12 = true;
  for (let r = 0; r < N; r++) {
    api.pickRound();
    const rd = api.round();
    if (rd.impostors.size !== 3 || rd.undercover.size !== 1 || rd.seerIdx === null) s12 = false;
    for (const p of rd.impostors) imp12[p]++;
  }
  check('12p / 3imp+uc+seer: structure holds 1000 rounds', s12);
  check('12p impostor spread uniform-ish', band(imp12, 190, 320), JSON.stringify(imp12));
}

/* ================= CHECK 3: invariants ================= */
function invariantChecks() {
  section('CHECK 3: MIN-CIVILIANS INVARIANT + UI GATING');
  const NAMES12 = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];
  api.set({ names: NAMES12 });
  let allOk = true; const detail = [];
  for (let n = 3; n <= 12; n++) {
    for (let imp = 1; imp <= 3; imp++) {
      for (let u = 0; u <= 1; u++) for (let s = 0; s <= 1; s++) {
        api.set({ numPlayers: n, numImpostors: imp, undercoverEnabled: !!u, seerEnabled: !!s, names: NAMES12.slice(0, n) });
        api.clampImpostors();
        api.pickRound();
        const rd = api.round();
        const special = rd.impostors.size + rd.undercover.size + (rd.seerIdx !== null ? 1 : 0);
        if (n - special < 2 || special > n - 2 || rd.impostors.size < 1) {
          allOk = false;
          if (detail.length < 6) detail.push('n=' + n + ' imp=' + imp + ' uc=' + u + ' seer=' + s + ' -> imp=' + rd.impostors.size + ' uc=' + rd.undercover.size + ' seer=' + (rd.seerIdx !== null) + ' civ=' + (n - special));
        }
      }
    }
  }
  check('civilians >= 2 AND >=1 impostor for every combo (n=3..12 x imp=1..3 x uc x seer, post-clamp)', allOk, detail.join('; '));

  api.set({ numPlayers: 3, numImpostors: 1, undercoverEnabled: false, seerEnabled: false, names: ['A', 'B', 'C'] });
  api.updateCounts();
  check('3p: undercover switch disabled when unaffordable', api.el('ucSwitch').disabled === true && api.canAddUndercover() === false);
  check('3p: seer switch disabled when unaffordable', api.el('seerSwitch').disabled === true && api.canAddSeer() === false);

  api.set({ numPlayers: 4, numImpostors: 1, undercoverEnabled: true, seerEnabled: false, names: ['A', 'B', 'C', 'D'] });
  api.updateCounts();
  check('4p+uc: plusI disabled at 1 impostor (would break min-civilians)', api.el('plusI').disabled === true);
  api.el('plusI').onclick();
  check('4p+uc: clicking plusI is a no-op', api.state().numImpostors === 1, 'got ' + api.state().numImpostors);
  check('4p+uc: seer switch disabled (1+1+1 > maxSpecial 2)', api.el('seerSwitch').disabled === true && api.canAddSeer() === false);

  api.set({ numPlayers: 7, numImpostors: 2, undercoverEnabled: true, seerEnabled: true, names: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] });
  api.updateCounts();
  for (let k = 0; k < 4; k++) api.el('minusP').onclick();
  // real UI flow: a round can only start via toStarter, which rebuilds names from the (now 3) inputs
  api.el('toStarter').onclick();
  api.set({ starterIdx: 0 });
  api.pickRound();
  const st = api.state(), rd = api.round();
  const special = rd.impostors.size + rd.undercover.size + (rd.seerIdx !== null ? 1 : 0);
  check('reduce 7p(2imp+uc+seer) to 3p via UI: clamped, 2 civilians kept',
    st.numPlayers === 3 && st.numImpostors <= 1 && 3 - special >= 2,
    'n=' + st.numPlayers + ' imp=' + st.numImpostors + ' special=' + special);

  // mid-setup rapid toggling must never corrupt state
  let toggleOk = true;
  api.set({ numPlayers: 7, numImpostors: 1, undercoverEnabled: false, seerEnabled: false });
  const seq = ['ucSwitch', 'seerSwitch', 'ucSwitch', 'hintSwitch', 'seerSwitch', 'ucSwitch', 'hintSwitch'];
  for (let round = 0; round < 20; round++) {
    for (const id of seq) {
      const el = api.el(id);
      if (!el.disabled) el.onclick();
      api.updateCounts();
      const s2 = api.state();
      if (s2.numImpostors < 1 || s2.numImpostors > 3) toggleOk = false;
    }
  }
  check('20 rounds of mid-setup role/hint toggling keeps state consistent', toggleOk);
}

/* ================= CHECK 4: starter rotation ================= */
function rotationChecks() {
  section('CHECK 4: STARTER ROTATION');
  api.set({ names: ['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6'], numPlayers: 7, numImpostors: 1,
            undercoverEnabled: false, seerEnabled: false, starterIdx: 3, roundNum: 0, lastCat: null });
  const starters = [];
  let orderOk = true;
  for (let r = 0; r < 10; r++) {
    api.pickRound();
    const st = api.state();
    starters.push(st.starterIdx);
    if (!(st.order.length === 7 && st.order.every((v, k) => v === (st.starterIdx + k) % 7) && st.current === 0 && st.roundNum === r + 1)) orderOk = false;
  }
  check('starter rotates +1 per round over 10 rounds (3,4,5,6,0,1,2,3,4,5)',
    JSON.stringify(starters) === JSON.stringify([3, 4, 5, 6, 0, 1, 2, 3, 4, 5]), JSON.stringify(starters));
  check('order[] is a full rotation from the starter; current=0; roundNum increments', orderOk);
  api.set({ starterIdx: null, roundNum: 0 });
  api.pickRound();
  check('N2 guard: null starterIdx falls back to 0', api.state().starterIdx === 0);
  api.set({ starterIdx: 5, roundNum: 0 });
  api.pickRound();
  const st1 = api.state();
  check('first round keeps the user-chosen starter (no premature rotation)', st1.starterIdx === 5 && st1.order[0] === 5);
}

/* ================= CHECK 5: hold gate + lazy DOM hygiene ================= */
async function domHygieneChecks() {
  section('CHECK 5: HOLD GATE + LAZY-DOM HYGIENE (headless)');
  api.CONFIG.holdRevealDelayMs = 30;
  api.set({ names: ['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6'], numPlayers: 7, numImpostors: 1,
            undercoverEnabled: false, seerEnabled: false, hintsEnabled: true, starterIdx: 0, roundNum: 0 });
  const wordText = api.el('wordText'), wordCard = api.el('wordCard');
  // showReveal always shows order[current] with current=0 after pickRound;
  // starterIdx rotates per pickRound, so predicate on the player actually shown: order[0]
  const shown = a => a.state().order[0];
  const roleOf0 = pred => { let g = 0; do { api.pickRound(); g++; } while (!pred(api) && g < 500); return g < 500; };

  // --- civilian flow ---
  check('reroll found a civilian round for the shown player', roleOf0(a => !a.round().impostors.has(shown(a))));
  const rd = api.round(), w = rd.word;
  api.showReveal();
  check('reveal opens with word NOT in DOM  [C1]', wordText.textContent === '' && !wordCard._classes.has('revealed'),
    'wordText="' + wordText.textContent + '"');
  check('srAnnounce announces role+category only  [C2]',
    api.el('srAnnounce').textContent === 'Your role: CIVILIAN. Category: ' + rd.cat + '.', api.el('srAnnounce').textContent);
  const dom0 = api.domText();
  check('pre-hold: word/ucWord/hints absent from ENTIRE DOM',
    !dom0.includes(w) && !dom0.includes(rd.undercoverWord) && !dom0.includes(rd.hint) && !dom0.includes(rd.undercoverHint),
    'leaked: ' + [w, rd.undercoverWord, rd.hint, rd.undercoverHint].filter(x => dom0.includes(x)).join(','));
  api.fireCover('pointerdown'); await sleep(10); api.fireCover('pointerup');
  check('quick tap (10ms) does not reveal', wordText.textContent === '' && !wordCard._classes.has('revealed'));
  api.fireCover('pointerdown'); await sleep(20); api.fireCover('pointerup');
  check('20ms tap (< 30ms gate) does not reveal', wordText.textContent === '' && !wordCard._classes.has('revealed'));
  api.fireCover('pointerdown'); await sleep(60);
  const held = wordText.textContent === w && wordCard._classes.has('revealed');
  api.fireCover('pointerup');
  check('completed hold inserts word (lazy insertion on hold only)  [C1]', held && wordText.textContent === w,
    'wordText="' + wordText.textContent + '"');
  check('post-hold: word now present in DOM', api.domText().includes(w));
  api.hideNextClick();
  check('hide & pass removes word from DOM  [C1 residue]',
    wordText.textContent === '' && !wordCard._classes.has('revealed') && !wordCard._classes.has('holding'),
    'wordText="' + wordText.textContent + '"');
  check('hide & pass also clears role-type residue (label/icon/note/srAnnounce/role-* classes)',
    api.el('roleLabel').textContent === '' && api.el('roleIcon').textContent === '' &&
    api.el('roleNote').textContent === '' && api.el('srAnnounce').textContent === '' &&
    api.el('roleBanner').className === 'role-banner' &&
    !['role-civilian', 'role-impostor', 'role-undercover', 'role-seer'].some(c => wordCard._classes.has(c)),
    'label="' + api.el('roleLabel').textContent + '" icon="' + api.el('roleIcon').textContent +
    '" note="' + api.el('roleNote').textContent + '" sr="' + api.el('srAnnounce').textContent + '"');

  // --- keyboard flow [H3] ---
  roleOf0(a => !a.round().impostors.has(shown(a)));
  const w2 = api.round().word;
  api.showReveal();
  api.fireCover('keydown', { key: ' ', code: 'Space', preventDefault() {} });
  await sleep(60);
  const kb = wordText.textContent === w2 && wordCard._classes.has('revealed');
  api.fireCover('keyup', { key: ' ' });
  check('keyboard Space hold reveals  [H3]', kb, 'wordText="' + wordText.textContent + '"');
  roleOf0(a => !a.round().impostors.has(shown(a)));
  api.showReveal();
  api.fireCover('keydown', { key: 'Enter', preventDefault() {} }); await sleep(10); api.fireCover('keyup', { key: 'Enter' });
  check('early keyup cancels the hold (no reveal)', wordText.textContent === '' && !wordCard._classes.has('revealed'));

  // --- M2: pending timer must not survive a screen change ---
  roleOf0(a => !a.round().impostors.has(shown(a)));
  api.showReveal();
  api.fireCover('pointerdown');            // arm the 30ms timer
  api.hideNextClick();                     // leave the reveal immediately
  await sleep(80);                         // let the (uncleared) timer window pass
  check('M2: pending hold timer cleared on hide (no late auto-reveal)',
    api.el('wordText').textContent === '' && !api.el('wordCard')._classes.has('revealed'));

  // --- impostor hint laziness [H1] ---
  roleOf0(a => a.round().impostors.has(shown(a)));
  const rdI = api.round();
  api.showReveal();
  check('impostor: hint NOT in DOM until Show  [H1]',
    api.el('hintText').textContent === '' && api.el('hintToggle').textContent === 'Show',
    'hintText="' + api.el('hintText').textContent + '"');
  check('impostor: hintBox visible when hints on', api.el('hintBox').style.display === 'flex');
  api.hintToggleClick();
  check('Show populates the hint', api.el('hintText').textContent === rdI.hint && api.el('hintToggle').textContent === 'Hide');
  api.hintToggleClick();
  check('Hide clears the hint again', api.el('hintText').textContent === '' && api.el('hintToggle').textContent === 'Show');
  api.hintToggleClick(); // Show again, then flip hints OFF -> stale-hint test
  api.set({ hintsEnabled: false });
  roleOf0(a => a.round().impostors.has(shown(a)));
  api.showReveal();
  check('hints OFF after a previous Show: no stale hint in DOM  [H1]',
    api.el('hintText').textContent === '' && api.el('hintBox').style.display === 'none',
    'hintText="' + api.el('hintText').textContent + '"');
  api.set({ hintsEnabled: true });

  // --- undercover + seer word selection ---
  api.set({ undercoverEnabled: true, seerEnabled: true });
  check('reroll found an undercover round for the shown player', roleOf0(a => a.round().undercover.has(shown(a))));
  api.showReveal();
  api.fireCover('pointerdown'); await sleep(60); api.fireCover('pointerup');
  const rdU = api.round();
  check('undercover sees the UNDERCOVER word, not the secret word',
    wordText.textContent === rdU.undercoverWord && wordText.textContent !== rdU.word,
    'wordText="' + wordText.textContent + '" want="' + rdU.undercoverWord + '"');
  check('undercover role note shown', api.el('roleNote').style.display === 'block' && /UNDERCOVER/.test(api.el('roleNote').textContent));
  api.hideNextClick();
  check('reroll found a seer round for the shown player', roleOf0(a => a.round().seerIdx === shown(a)));
  api.showReveal();
  api.fireCover('pointerdown'); await sleep(60); api.fireCover('pointerup');
  const rdS = api.round();
  check('seer sees the secret word', wordText.textContent === rdS.word, 'wordText="' + wordText.textContent + '"');
  check('seer role note shown', api.el('roleNote').style.display === 'block' && /SEER/.test(api.el('roleNote').textContent));
  api.hideNextClick();
  roleOf0(a => api.roleOf(shown(a)) === 'civilian');
  api.showReveal();
  check('civilian: no role note, cover visible', api.el('roleNote').style.display === 'none' && api.el('roleNote').textContent === ''
    && api.el('cover').style.display === 'flex' && api.el('impView').style.display === 'none');

  // --- done-screen pre-vote hygiene [M6] ---
  api.set({ undercoverEnabled: false, seerEnabled: false, numImpostors: 1 });
  roleOf0(() => true);
  const rdD = api.round();
  // walk all 7 players to the done screen without holding anything
  for (let k = 0; k < 7; k++) { api.showReveal(); api.hideNextClick(); }
  // emulate showDone via the done button flow: voteDone not pressed yet
  const doneWord = api.el('doneWord'), doneRoles = api.el('doneRoles');
  check('done screen pre-vote: no word, no roles in DOM  [M6]',
    doneWord.textContent === '' && doneRoles.textContent === '' &&
    !api.domText().includes(rdD.word) && !api.domText().includes(rdD.undercoverWord),
    'doneWord="' + doneWord.textContent + '"');
  api.el('voteDone').onclick();
  const impIdx = Array.from(rdD.impostors)[0];
  const impName = api.state().names[impIdx];
  check('post-vote: word + impostor name revealed on done screen',
    doneWord.textContent === rdD.word &&
    api.el('doneRoles').textContent.includes('Impostor:') &&
    api.el('doneRoles').textContent.includes(impName),
    'doneWord="' + doneWord.textContent + '" roles="' + api.el('doneRoles').textContent + '"');
  check('post-vote: history item appended with word',
    api.el('historyList').children.length === 1 && api.el('historyList').textContent.includes(rdD.word));
  api.el('voteDone').onclick(); // programmatic second press (UI hides the button; observation only)
  console.log('INFO  programmatic double vote-press appends history items: ' + api.el('historyList').children.length + ' (button is display:none in the real UI, so not reachable by clicking)');
}

/* ================= run ================= */
(async () => {
  await distributionChecks();
  invariantChecks();
  rotationChecks();
  await domHygieneChecks();
  section('SUMMARY');
  console.log(passes + ' passed, ' + failures + ' failed');
  if (failures) { console.log('failed checks: ' + failDetails.join('; ')); process.exit(1); }
  process.exit(0);
})().catch(e => { console.error('HARNESS ERROR: ' + (e && e.stack || e)); process.exit(2); });