// Simulation study. Run: node sim/study.mjs  -> results/study.json, results/study.md
// Every "student" here is simulated: a procedure from the library (or outside it) plus noise.
// These numbers measure the diagnoser against known ground truth; they are not classroom results.
import { writeFileSync } from 'node:fs';
import { BUGS, byId, solveAs, compose } from '../src/engine.js';
import { Diagnoser, makePool, rng, pairId } from '../src/diagnose.js';

const SEED = 20261221, R = 30, r = rng(SEED), pool = makePool();
const ids = BUGS.map((b) => b.id);
const perturb = (a) => { if (!a) return String(Math.floor(r() * 10)); const i = Math.floor(r() * a.length); let d; do d = String(Math.floor(r() * 10)); while (d === a[i]); return (a.slice(0, i) + d + a.slice(i + 1)).replace(/^0+(?=\d)/, ''); };
const student = (id, { slip = 0, apply = 1 } = {}) => (t, s) => { let a = id === 'random' ? String(Math.floor(r() * t)) : solveAs(r() < apply ? id : 'correct', t, s); if (r() < slip) a = perturb(a); return a; };

// A fixed worksheet designed to separate as many pairs of procedures as possible (greedy).
function staticSheet(n = 15) {
  const d = new Diagnoser({ pool }), H = d.ids.length, sep = new Uint8Array(H * H), sheet = [];
  for (let k = 0; k < n; k++) {
    let best = -1, bj = 0;
    for (let j = 0; j < pool.length; j++) { if (sheet.includes(j)) continue; let c = 0; for (let a = 0; a < H; a++) for (let b = a + 1; b < H; b++) if (!sep[a * H + b] && d.groups[a][j] !== d.groups[b][j]) c++; if (c > best) { best = c; bj = j; } }
    sheet.push(bj); for (let a = 0; a < H; a++) for (let b = a + 1; b < H; b++) if (d.groups[a][bj] !== d.groups[b][bj]) sep[a * H + b] = 1;
  }
  return sheet.map((j) => pool[j]);
}
const sheet = staticSheet();
const pct = (x, n) => +(100 * x / n).toFixed(1);

// A. which problems you ask matters: top-1 accuracy after k problems, same Bayesian reader, three ways of choosing problems
function curves(slip) {
  const N = 15, acc = { adaptive: Array(N).fill(0), designed: Array(N).fill(0), random: Array(N).fill(0) }; let n = 0;
  for (const id of ids) for (let k = 0; k < R; k++) {
    n++;
    for (const policy of Object.keys(acc)) {
      const d = new Diagnoser({ pool, conf: 2, compound: false, maxItems: N }), ans = student(id, { slip });
      for (let i = 0; i < N; i++) {
        const q = policy === 'adaptive' ? d.next() : policy === 'designed' ? sheet[i] : pool[Math.floor(r() * pool.length)];
        d.record(q[0], q[1], ans(q[0], q[1]));
        if (d.posterior()[0].id === id) acc[policy][i]++;
      }
    }
  }
  return Object.fromEntries(Object.entries(acc).map(([p, a]) => [p, a.map((x) => pct(x, n))]));
}

// Full system (stopping rule, second look, two-bug search) on one simulated student.
function session(truth, opts = {}, library = ids) {
  const d = new Diagnoser({ pool, library, tolerance: opts.tolerance ?? 0.34 }), ans = student(truth, opts); let q;
  while ((q = d.next())) d.record(q[0], q[1], ans(q[0], q[1]));
  return d.result();
}
// agreement of two procedures on the problems where either one errs
const dd = new Diagnoser({ pool });
function agree(a, b) { if (a === 'correct' || !a || a === 'unsystematic') return 0; let n = 0, k = 0; for (const [t, s] of pool) { const x = solveAs(a, t, s), y = solveAs(b, t, s), z = String(t - s); if (x !== z || y !== z) { n++; if (x === y) k++; } } return n ? k / n : 1; }
function tally(truths, opts, { library, match } = {}) {
  const t = { n: 0, right: 0, abstain: 0, wrong: 0, items: 0, partial: 0, plus: 0, calledCorrect: 0, near: 0 };
  for (const truth of truths) for (let k = 0; k < (opts.reps ?? R); k++) {
    const res = session(truth, opts, library ? library(truth) : ids); t.n++; t.items += res.items;
    const confident = res.kind === 'bug' || res.kind === 'compound' || res.kind === 'correct';
    if (!confident) t.abstain++;
    else if ((match ?? ((a, b) => a === b))(res.id, truth)) t.right++;
    else if (truth.includes('+') && truth.split('+').includes(res.id)) t.partial++;
    else if (res.id.includes('+') && res.id.split('+').includes(truth)) t.plus++;
    else if (res.id === 'correct') t.calledCorrect++;
    else { t.wrong++; if (byId[truth] || truth.includes('+')) { if (agree(res.id, truth) >= 0.8) t.near++; } }
  }
  return { students: t.n, correct_label: pct(t.right, t.n), one_of_two: pct(t.partial, t.n), right_bug_plus_extra: pct(t.plus, t.n), abstained: pct(t.abstain, t.n), called_correct: pct(t.calledCorrect, t.n), wrong_label: pct(t.wrong, t.n), wrong_but_near: pct(t.near, t.n), mean_problems: +(t.items / t.n).toFixed(2) };
}

const t0 = Date.now(), out = { seed: SEED, reps_per_bug: R, bugs: ids.length, pool: pool.length, note: 'All students are simulated. Not classroom data.' };
out.curves = { slip_5pct: curves(0.05) };
out.single_bug = Object.fromEntries([0, 0.05, 0.1, 0.2].map((s) => ['slip_' + s, tally(ids, { slip: s })]));
out.correct_student = Object.fromEntries([0, 0.05, 0.1, 0.2].map((s) => ['slip_' + s, tally(['correct'], { slip: s, reps: 300 })]));
out.inconsistent_bug = Object.fromEntries([0.8, 0.6].map((a) => ['applies_' + a, tally(ids, { slip: 0.05, apply: a })]));
out.unknown_bug = tally(ids, { slip: 0.05, reps: 10 }, { library: (truth) => ids.filter((x) => x !== truth), match: () => false });
// the coverage check trades two errors against each other: sweep its tolerance
out.tolerance_sweep = Object.fromEntries([0.2, 0.34, 0.5, 1].map((tol) => ['tolerance_' + tol, {
  known_bug_slip_0_1: tally(ids, { slip: 0.1, tolerance: tol, reps: 15 }), known_bug_slip_0_2: tally(ids, { slip: 0.2, tolerance: tol, reps: 15 }),
  unknown_bug: tally(ids, { slip: 0.05, reps: 8, tolerance: tol }, { library: (truth) => ids.filter((x) => x !== truth), match: () => false }) }]));
out.random_answers = tally(['random'], { reps: 300 }, { match: () => false });

// two-bug students: pairs that some problem can tell apart from each bug alone
{ const d = new Diagnoser({ pool }), pairs = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { if (!compose(byId[ids[i]].hooks, byId[ids[j]].hooks)) continue; const id = pairId(ids[i], ids[j]), s = d.signature(id); if (s !== d.signature(ids[i]) && s !== d.signature(ids[j])) pairs.push(id); }
  const pick = []; while (pick.length < 150) { const p = pairs[Math.floor(r() * pairs.length)]; if (!pick.includes(p)) pick.push(p); }
  const sig = (id) => d.signature(id);
  out.two_bugs = { composable_pairs: pairs.length, ...tally(pick, { slip: 0.05, reps: 2 }, { match: (a, b) => a === b || (a.includes('+') && sig(a) === sig(b)) }) }; }

// what a score alone tells you on the designed worksheet
{ const scores = ids.map((id) => sheet.filter(([t, s]) => solveAs(id, t, s) === String(t - s)).length), by = {};
  scores.forEach((s) => { by[s] = (by[s] || 0) + 1; });
  out.score_only = { worksheet_problems: sheet.length, procedures: ids.length, distinct_scores: Object.keys(by).length, largest_group_same_score: Math.max(...Object.values(by)), score_histogram: by }; }
out.designed_sheet = sheet.map(([t, s]) => `${t}-${s}`);
out.seconds = +((Date.now() - t0) / 1000).toFixed(1);
writeFileSync(new URL('../results/study.json', import.meta.url), JSON.stringify(out, null, 1));
writeFileSync(new URL('../results/study.js', import.meta.url), '// generated by sim/study.mjs\nexport default ' + JSON.stringify(out) + ';\n');

const row = (name, x) => `| ${name} | ${x.students} | ${x.correct_label}% | ${x.right_bug_plus_extra}% | ${x.abstained}% | ${x.called_correct}% | ${x.wrong_label}% (${x.wrong_but_near}%) | ${x.mean_problems} |`;
const md = [`# Simulation study (seed ${SEED})`, '', '> Every student below is simulated. These numbers test the diagnoser against known ground truth. They are not classroom results.', '',
  '## Full system', '', '| Simulated student | n | Correct label | Right bug + a spurious second | Abstained | Called "no bug" | Other label (of which near-equivalent) | Mean problems |', '|---|---|---|---|---|---|---|---|',
  ...Object.entries(out.single_bug).map(([k, x]) => row(`One bug, ${k.replace('slip_', 'slip rate ')}`, x)),
  ...Object.entries(out.correct_student).map(([k, x]) => row(`No bug, ${k.replace('slip_', 'slip rate ')}`, x)),
  ...Object.entries(out.inconsistent_bug).map(([k, x]) => row(`One bug used on ${100 * k.replace('applies_', '')}% of problems, slip 0.05`, x)),
  `| Two bugs at once, slip 0.05 | ${out.two_bugs.students} | ${out.two_bugs.correct_label}% (+${out.two_bugs.one_of_two}% one of the two) | n/a | ${out.two_bugs.abstained}% | ${out.two_bugs.called_correct}% | ${out.two_bugs.wrong_label}% (${out.two_bugs.wrong_but_near}%) | ${out.two_bugs.mean_problems} |`,
  row('Bug missing from the library, slip 0.05 (a correct label is impossible)', out.unknown_bug), row('Random answers (a correct label is impossible)', out.random_answers), '',
  '## The coverage check is a trade-off', '', 'Tolerance = largest share of wrong answers a label may leave unexplained before Retrace declines to name a bug (1 = check off).', '',
  '| Tolerance | Known bug, slip 0.1: correct label | Known bug, slip 0.2: correct label | Unknown bug: wrong label | Unknown bug: abstained | Unknown bug: called "no bug" |', '|---|---|---|---|---|---|',
  ...Object.entries(out.tolerance_sweep).map(([k, x]) => `| ${k.replace('tolerance_', '')} | ${x.known_bug_slip_0_1.correct_label}% | ${x.known_bug_slip_0_2.correct_label}% | ${x.unknown_bug.wrong_label}% | ${x.unknown_bug.abstained}% | ${x.unknown_bug.called_correct}% |`), '',
  '## Top-1 accuracy after k problems, slip rate 0.05, same Bayesian reader', '', '| k | ' + [1, 2, 3, 4, 5, 6, 8, 10, 12, 15].join(' | ') + ' |', '|---|' + '---|'.repeat(10),
  ...Object.entries(out.curves.slip_5pct).map(([p, a]) => `| ${p} | ` + [1, 2, 3, 4, 5, 6, 8, 10, 12, 15].map((k) => a[k - 1] + '%').join(' | ') + ' |'), '',
  '## What a score alone says', '', `On the ${sheet.length}-problem designed worksheet, the ${ids.length} bugs produce only ${out.score_only.distinct_scores} distinct scores; the most common score is shared by ${out.score_only.largest_group_same_score} different bugs.`, ''].join('\n');
writeFileSync(new URL('../results/study.md', import.meta.url), md);
console.log(md, '\n', out.seconds, 's');
