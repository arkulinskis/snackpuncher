/* node tools/bench/models_test.js: bakes every model without a browser and looks for broken geometry (NaN), then moves every boss through every act. */
const fs = require('fs'), path = require('path'), A = path.join(__dirname, '..', '..', 'theme', 'assets') + '/';
global.window = global; global.self = global; global.performance = global.performance || { now: () => Date.now() };
const ctx = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : () => ({ addColorStop() {} }), set: () => true });
global.document = { createElement: () => ({ getContext: () => ctx, width: 0, height: 0 }), addEventListener() {}, querySelector: () => null, createElementNS: () => ({}) };
global.window.addEventListener = () => {}; global.UI = { esc: String, store: { get: (k, d) => d, set() {} } };
const m = { exports: {} }; new Function('module', 'exports', fs.readFileSync(A + 'three.min.js', 'utf8'))(m, m.exports);
const T = m.exports.Scene ? m.exports : global.THREE;
for (const f of ['sp.js', 'sp-models.js', 'sp-boss.js']) (0, eval)(fs.readFileSync(A + f, 'utf8'));
let bad = 0; const say = (ok, t) => { if (!ok) { bad++; console.log('BAD', t); } };
const sc = SP.Sculpt(T), pile0 = sc.pile; let parts = 0;
sc.pile = function () { const p = pile0(), add = p.add; p.add = function (geo, col, pos, r, s, o) { parts++; const a = geo.attributes.position.array; for (let i = 0; i < a.length; i++) if (a[i] !== a[i]) { say(false, 'NaN in shape of ' + sc.now + ' ' + String(col)); break; } for (const v of [pos, r, Array.isArray(s) ? s : null]) if (v && (v.length !== 3 || v.some((x) => typeof x !== 'number' || x !== x))) say(false, 'bad placing in ' + sc.now + ' ' + String(col) + ' ' + JSON.stringify(v)); return add(geo, col, pos, r, s, o); }; return p; };
const kit = SP.Kit(T), count = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return Math.round(n); };
for (const k of SP.FOODS) { sc.now = k; const g = kit.food(k); say(count(g) > 300, k + ' is nearly empty'); say((g.userData.pupils || []).length === 2, k + ' has no eyes'); }
for (const k of SP.BossRig.keys.concat('fries')) {
  sc.now = 'boss ' + k; const r = SP.BossRig(T, kit, k), n = count(r.group);
  for (const a of ['idle', 'guard', 'taunt', 'point', 'laugh', 'dizzy', 'plead', 'windup', 'slam']) { r.act(a, 0.4); for (let i = 0; i < 30; i++) r.update(0.05, i * 0.1); }
  r.attack('duck', 1, 0.3); r.hit(1, 1); r.crack(1); r.crack(2); for (const v of ['duck', 'lean', 'block']) say(count(r.ball(v)) > 100, k + ' ball ' + v);
  for (let i = 0; i < 20; i++) r.update(0.05, i); r.down(); for (let i = 0; i < 50; i++) r.update(0.05, i); say(r.gone(), k + ' never falls');
  r.group.updateMatrixWorld(true); r.group.traverse((o) => say(!o.matrixWorld.elements.some((x) => x !== x), k + ' moved to NaN'));
  console.log('boss', k.padEnd(8), n, 'triangles');
}
for (const p of ['meadow', 'storm', 'sugar', 'gloom', 'frost', 'ember']) { sc.now = 'scenery ' + p; const s = SP.Scenery(T, kit, { key: p, props: p }, 'high'); s.fill(1, true); s.splat(0, -2, '#ff0000'); s.confetti(0, 1, -2); for (let i = 0; i < 40; i++) s.update(0.05); s.xr(true); s.dispose(); }
sc.now = 'crew'; const cr = SP.CornerCrew(T, kit); cr.jump(); cr.talk('pickles', 1); for (let i = 0; i < 20; i++) cr.update(0.05, i);
sc.now = 'props'; const P = SP.softProps(T, { cloud: [[0]], pinkcloud: [[0]], stormcloud: [[0]] }); console.log(Object.keys(P || {}).join(' '));
console.log(bad ? bad + ' problems' : 'ALL OK', '(' + parts + ' parts)'); process.exit(bad ? 1 : 0);
