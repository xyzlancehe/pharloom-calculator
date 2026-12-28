/* test/map-find.test.js: the Map's search with a save (issue #355; design/03-redesign.md, step 6s):
   what's had, what the game took away and who's nowhere now are found too, each saying which, and
   never push out what's missing. The functions are cut from js/app-map.js and run on small lists. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

globalThis.SS = globalThis.SS || {};
const PE = require('../js/people.js');
const SP = require('../js/spots.js');
const F = require('../js/savefile.js');
const STR = require('../js/i18n.js').UI;
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const MAP = read('js/app-map.js');
const cut = (from, to) => { const i = MAP.indexOf(from), j = MAP.indexOf(to, i); assert.ok(i >= 0 && j > i, from); return MAP.slice(i, j); };

const lower = (s) => s.toLowerCase();
const closed = (m, g) => !!g && (m.got || !!m.lost);
const absentOf = new Function('PE', 'SP', 'lower', 'closed', 'fixed', 'personNow', 'vendorGone', 'personMark', 'vendorMark', 'traderMark',
  cut('function absentOf(', '\n  const absents =') + '; return absentOf;')(
  PE, SP, lower, closed, (l) => l,
  (x, own) => ({ gone: (x.gone || []).some((f) => own.peopleVars[f] === true) }), (own, v) => own.left.includes(v),
  (x, sp) => ({ key: 'npc:' + x.id + ':' + lower(sp[0]), layer: 'npc', scene: sp[0], person: x, name: x.name.en, got: false }),
  (v, scene, i) => ({ key: 'shop:' + v + ':' + i, layer: 'shop', scene, npc: v, name: v, got: false }),
  (x, sp, i) => ({ key: 'shop:' + x.id + ':' + i, layer: 'shop', scene: sp[0], name: x.name.en, got: false }));
const own = (pd) => F.gameOf(F.toSnapshot({ silk: 0, ...pd }));
const of = (id) => PE.PEOPLE.find((x) => x.id === id);
const absent = (id, pd, list = []) => absentOf({ list, g: {}, own: own(pd) }).filter((m) => m.person === of(id)).map((m) => m.absent + ' ' + lower(m.scene));

test('Seth beaten and not back is found «Not there yet», his places in order', () => {
  assert.deepEqual(absent('seth-npc', { blackThreadWorld: true, SethNpcLocation: 0 }),
    ['yet greymoor_02', 'yet shellwood_20', 'yet coral_10', 'yet aqueduct_05_festival', 'yet bay_01']);
  // On the Map already: no second row.
  const m = { key: 'npc:seth-npc:greymoor_02', layer: 'npc', person: of('seth-npc'), name: 'Seth', got: false };
  assert.deepEqual(absent('seth-npc', { blackThreadWorld: true, SethNpcLocation: 1 }, [m]), []);
});

test('Gilly between Acts is found; someone gone for good says so, in one place', () => {
  assert.deepEqual(absent('gilly', { gillyMet: true, visitedHuntersTrail: true, visitedCitadel: true, gillyLocation: 2 }), ['yet bone_east_18', 'yet bone_east_24', 'yet ant_queen']);
  assert.deepEqual(absent('little-pilgrim-n', { pilbyKilled: true }).map((s) => s.split(' ')[0]), ['gone']);
});

test('who this game can\'t have, Free mode and a slot that can\'t say: nobody', () => {
  for (const id of ['grubfarmer', 'grubfarmer-mimic']) assert.deepEqual(absent(id, {}), []);
  // The Solemn Pilgrim, with Pilby alive in Act 3 (js/people.js NEVER).
  assert.deepEqual(absent('bonetown-funeral-leader', { blackThreadWorld: true }), []);
  assert.deepEqual(absentOf({ list: [], g: {}, own: null }), []);
  assert.deepEqual(absentOf({ list: [], g: {}, own: { ...own({}), peopleRead: false, peopleVars: {}, left: [] } }), []);
});

test('who\'s on the Map under another mark isn\'t told apart from it', () => {
  const giver = { key: 'giver:x', layer: 'giver', name: of('seth-npc').name.en, got: false };
  assert.deepEqual(absent('seth-npc', { blackThreadWorld: true }, [giver]), []);
  assert.equal(absent('seth-npc', { blackThreadWorld: true }, [{ ...giver, got: true }]).length, 5);
});

// findables() on a list, as the search sorts and cuts it.
const find = (list, { g = {}, o = {}, away = [], mapHad = false } = {}) => {
  const findables = new Function('all', 'absents', 'AREA_NAMES', 'areaName', 't', 'badge', 'GLYPH', 'FINE', 'saveOnly', 'closed', 'prefs', 'R', 'LAYER', cut('const HAD_WORD', '// The tick and the cross of a mark') + '; return { findables, FIND_RANK };')(
    () => ({ list, g, own: o }), () => away, () => [], (a) => a || '', (k) => STR[k].en, () => '', {}, new Set(['cache']), () => false, closed, { mapHad }, { areaOf: (s) => s }, { get: (l) => ({ name: () => l }) });
  return findables.findables().sort((a, b) => findables.FIND_RANK[a.st] - findables.FIND_RANK[b.st]).slice(0, 10);
};
const mark = (n, more) => ({ key: 'k' + n, layer: 'piece', scene: 'area' + n, name: 'Memory Locket', got: false, draw: () => '', ...more });

test('what\'s missing goes first and is never pushed out by what\'s done', () => {
  // The done ones first on the Map's list: fourteen, then two missing, one gone and one to come.
  const list = [...Array(14)].map((_, i) => mark(i, { got: true })).concat(mark(20, { lost: { act3: true } }), mark(21), mark(22));
  const rows = find(list, { away: [mark(23, { absent: 'yet', nth: 0 }), mark(24, { absent: 'yet', nth: 1 })] });
  assert.deepEqual(rows.map((x) => x.st), ['', '', 'yet', ...Array(7).fill('had')]);
  assert.deepEqual(rows.slice(0, 4).map((x) => x.word), ['', '', 'Not there yet', 'Got']);
  // The input handler sorts and cuts so.
  assert.match(MAP, /findables\(\)\.filter\(\(x\) => fold\(x\.name\)\.includes\(q\)\)\.sort\(\(a, b\) => FIND_RANK\[a\.st\] - FIND_RANK\[b\.st\]\)\.slice\(0, 10\)/);
});

test('each row says its state in its card\'s word; what vanishes once had isn\'t found', () => {
  const rows = find([mark(1, { layer: 'boss', got: true }), mark(2, { lost: { act3: true } }), mark(3, { got: true, vanish: true })]);
  assert.deepEqual(rows.map((x) => [x.key, x.word]), [['k1', 'Defeated'], ['k2', 'No longer there']]);
});

test('Free mode is as it was: what\'s had only with «Show Completed», and no state', () => {
  const list = [mark(1, { got: true }), mark(2)];
  assert.deepEqual(find(list, { o: null }).map((x) => x.key), ['k2']);
  assert.deepEqual(find(list, { o: null, mapHad: true }).map((x) => [x.st, x.word]), [['', ''], ['', '']]);
});

test('who\'s nowhere now is on no layer, count or route: only the search\'s focus draws them', () => {
  assert.match(MAP, /const gone = focusSet \? absents\(\)\.filter\(\(m\) => focusSet\.keys\.includes\(m\.key\)\) : \[\];/);
  assert.match(MAP, /first = !lost && !m\.absent && !m\.uncounted/);
  assert.match(MAP, /if \(!m\.absent && canWay\(m\)/);
});
