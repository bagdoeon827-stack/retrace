// Run: node tests/run.mjs
import { BUGS, run, correct, solveAs, compose, byId } from '../src/engine.js';
import { Diagnoser, makePool, norm, rng, practiceFor, features, FEATURES } from '../src/diagnose.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const pool = makePool();

// 1. the correct procedure is arithmetic
for (let t = 1; t <= 9999; t++) for (let s = 0; s <= t; s += 1 + (t % 17)) if (correct(t, s) !== String(t - s)) { ok(false, `correct ${t}-${s}`); break; }
ok(true, 'correct procedure');

// 2. every bug reproduces its printed worked examples
for (const b of BUGS) for (const [t, s, a] of b.ex) ok(run(t, s, b.hooks) === a, `${b.id}: ${t}-${s} want ${a} got ${run(t, s, b.hooks)}`);

// 3. every bug is a perturbation: it agrees with the correct procedure somewhere and differs somewhere
for (const b of BUGS) {
  const wrong = pool.filter(([t, s]) => run(t, s, b.hooks) !== String(t - s)).length;
  ok(pool.every(([t, s]) => /^\d*$/.test(run(t, s, b.hooks))), `${b.id} produces a non-digit answer`);
  ok(wrong > 0, `${b.id} never visible in pool`);
  ok(wrong < pool.length || b.hooks.whole, `${b.id} wrong on every problem`);
}

// 4. the pool separates every pair of hypotheses
const d0 = new Diagnoser({ pool });
const sig = new Map();
for (const id of d0.ids) { const k = d0.signature(id); ok(!sig.has(k), `${id} indistinguishable from ${sig.get(k)}`); sig.set(k, id); }

// 5. noiseless students: each bug is identified, and identified as that bug
let items = 0;
for (const b of BUGS) {
  const d = new Diagnoser({ pool }); let q;
  while ((q = d.next())) d.record(q[0], q[1], run(q[0], q[1], b.hooks));
  const r = d.result(); items += r.items;
  ok(r.id === b.id && r.kind === 'bug', `noiseless ${b.id} -> ${r.id} (${r.kind}, p=${r.p.toFixed(2)}, n=${r.items})`);
}
console.log('mean items, noiseless single bug:', (items / BUGS.length).toFixed(2));

// 6. a correct student is called correct
{ const d = new Diagnoser({ pool }); let q; while ((q = d.next())) d.record(q[0], q[1], q[0] - q[1]); const r = d.result(); ok(r.kind === 'correct', `correct student -> ${r.id}`); }

// 7. a student answering at random is never given a confident bug label
{ const r = rng(3); let bad = 0;
  for (let k = 0; k < 50; k++) { const d = new Diagnoser({ pool }); let q; while ((q = d.next())) d.record(q[0], q[1], Math.floor(r() * q[0])); const x = d.result(); if (x.kind === 'bug' || x.kind === 'compound' || x.kind === 'correct') bad++; }
  ok(bad === 0, `random student given a confident label ${bad}/50`); }

// 8. deterministic item sequence
{ const seq = () => { const d = new Diagnoser({ pool: makePool() }); const out = []; let q; while ((q = d.next())) { out.push(q.join('-')); d.record(q[0], q[1], run(q[0], q[1], byId['borrow-from-zero'].hooks)); } return out.join(' '); };
  ok(seq() === seq(), 'deterministic'); }

// 9. input cleaning
ok(norm(' 0 57 ') === '57' && norm('2 2') === '22' && norm('') === '' && norm('000') === '0', 'norm');

// 10. a compound student is explained by the pair, not by a single bug
{ const id = 'smaller-from-larger+diff-n-0-0'; ok(!!compose(byId['smaller-from-larger'].hooks, byId['diff-n-0-0'].hooks), 'compose');
  const d = new Diagnoser({ pool }); let q; while ((q = d.next())) d.record(q[0], q[1], solveAs(id, q[0], q[1]));
  const r = d.result(); ok(r.id === id, `compound -> ${r.id} (${r.kind}, p=${r.p.toFixed(2)})`); }

// 11. targeted practice really targets the bug
for (const b of BUGS) { const p = practiceFor(b.id); ok(p.problems.length >= 3 && p.problems.every(([t, s, a]) => a !== String(t - s)), `practice ${b.id} (${p.problems.length})`); }

// 12. situation checklist: spot checks, and the bank contains every situation
{ const has = (t, s, name) => !!(features(t, s) & (1 << FEATURES.indexOf(name)));
  ok(has(62, 44, 'borrow') && !has(68, 44, 'borrow'), 'feature borrow');
  ok(has(306, 187, 'borrow from 0') && has(3006, 1807, 'borrow across two 0s') && !has(306, 187, 'borrow across two 0s'), 'feature borrow from 0');
  ok(has(414, 277, 'borrow from 1') && has(71, 38, 'borrow into 1') && has(40, 21, '0 on top') && has(57, 20, 'N − 0') && has(83, 13, 'N − N'), 'feature facts');
  ok(has(439, 4, 'blank below') && has(907, 5, '0 over blank') && has(143, 22, 'leading 1 over blank') && has(535, 278, 'two borrows') && has(732, 484, 'column lends and borrows'), 'feature blanks');
  let all = 0; for (const [t, s] of pool) all |= features(t, s); ok(all === (1 << FEATURES.length) - 1, 'bank covers every situation'); }

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
