import { BUGS, byId, solveAs, traceAs } from './engine.js';
import { Diagnoser, makePool, practiceFor, label, norm, FEATURES } from './diagnose.js';
import study from '../results/study.js';

const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pc = (p) => (p > 0.995 ? 'over 99' : p < 0.005 ? 'under 1' : Math.round(p * 100)) + '%';
const pool = makePool(), practicePool = makePool(11, 400);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const still = !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// One subtraction set out in columns on squared paper. With `work` (a trace) the crossed-out digits and
// borrow marks are drawn; with `answer` only the written answer is shown.
function sum(top, bottom, { work, answer, hl } = {}) {
  const T = String(top).split(''), B = String(bottom).split(''), tr = work?.ans ? work : null;
  const lead = (x) => { let seen = false; return x.map((d, k) => (seen || d !== '0' || k === x.length - 1 ? ((seen = seen || d !== ''), d) : '')); }; // a child does not write leading zeros
  const a = tr ? lead(T.map((_, k) => tr.ans[T.length - 1 - k])) : answer != null || work ? String(answer ?? work.answer).split('') : null;
  const w = Math.max(T.length, a ? a.length : 0), pad = (x) => Array(w - x.length).fill('').concat(x), cell = (c, x) => `<span class="${c}">${x}</span>`;
  const rows = [];
  if (tr) rows.push(cell('', '') + pad(T.map((_, k) => { const i = T.length - 1 - k; return tr.t[i] !== tr.T[i] ? tr.t[i] : ''; })).map((x) => cell('mark', x)).join(''));
  rows.push(cell('', '') + pad(T.map((d, k) => [d, tr && tr.t[T.length - 1 - k] !== tr.T[T.length - 1 - k]])).map((x) => (x ? cell(x[1] ? 'struck' : '', x[0]) : cell('', ''))).join(''));
  rows.push(cell('', '−') + pad(B).map((x) => cell('', x)).join(''));
  rows.push(cell('line', '') + pad(a || []).map((x) => cell('line ans' + (hl ? ' hl' : ''), x)).join(''));
  const said = `${top} minus ${bottom}` + (a ? `, answer written ${a.join('') || 'nothing'}` : '');
  return `<span class="sum" role="img" aria-label="${said}" style="grid-template-columns:repeat(${w + 1},var(--sq))">${rows.join('')}</span>`;
}
const fig = (inner, caption) => `<figure>${inner}<figcaption>${caption}</figcaption></figure>`;

// ---------- a case: one student's answers and the diagnoser reading them ----------
let S = null, W = null, timer = null;
const simAnswer = (c, t, s) => {
  let a = solveAs(c.truth, t, s);
  if (Math.random() < c.slip && a) { const i = Math.floor(Math.random() * a.length); a = a.slice(0, i) + ((+a[i] + 1 + Math.floor(Math.random() * 8)) % 10) + a.slice(i + 1); }
  return a;
};
function start(mode, truth, slip = 0) { S = { d: new Diagnoser({ pool }), mode, truth, slip, checks: [] }; S.q = S.d.next(); }
function answer(c, value) { c.d.record(c.q[0], c.q[1], value); c.q = c.d.next(); }

function beliefs(d) {
  const post = d.posterior(), live = post.filter((x) => x.p > 0.01).length, n = d.evidence.length;
  const rows = post.slice(0, 5).filter((x) => x.p > 0.004 || n === 0).map((x) => `<li><span>${esc(label(x.id))}</span><span class="pc">${pc(x.p)}</span><span class="bar"><i style="width:${(100 * x.p).toFixed(1)}%"></i></span></li>`).join('');
  return `<p class="muted">${n === 0 ? `Before any answer, ${d.ids.length} procedures are possible: the correct one and ${d.ids.length - 1} documented bugs.` : `${plural(live, 'explanation')} still plausible after ${plural(n, 'answer')}.`}</p><ul class="beliefs" aria-live="polite">${rows}</ul>`;
}
const coverage = (mask) => `<ul class="chips" aria-label="Situations probed so far">${FEATURES.map((f, i) => `<li class="${mask & (1 << i) ? 'on' : ''}">${mask & (1 << i) ? '✓ ' : ''}${f}</li>`).join('')}</ul>`;

function report(c) {
  const d = c.d, r = d.result(), bug = r.kind === 'bug' || r.kind === 'compound', parts = r.id.split('+').filter((x) => byId[x]);
  const name = esc(label(r.id)), unexplained = r.wrong - r.explained;
  const head = {
    bug: [`One consistent rule: ${name}`, `This student isn't guessing. The rule below reproduces ${r.explained} of their ${plural(r.wrong, 'wrong answer')}, digit for digit.`],
    compound: [`Two rules at once: ${name}`, `No single rule fits, but these two together reproduce ${r.explained} of the ${plural(r.wrong, 'wrong answer')}.`],
    correct: ['No bug found', `Correct on ${r.items - r.wrong} of ${r.items} problems${d.covered === (1 << FEATURES.length) - 1 ? `, across all ${FEATURES.length} situations on the checklist` : ''}.${r.wrong ? ` The ${plural(r.wrong, 'wrong answer')} did not follow any rule and ${r.wrong === 1 ? 'looks like a slip' : 'look like slips'}.` : ''}`],
    unsystematic: ['No known rule fits these answers', `${plural(r.wrong, 'answer')} of ${r.items} ${r.wrong === 1 ? 'is' : 'are'} wrong, and no procedure in the library reproduces them. They may be slips, guesses, or a rule Retrace doesn't know. Ask the student to talk through one problem aloud.`],
    partial: [`Closest known rule: ${name}, but it doesn't account for the errors`, `It reproduces only ${r.explained} of ${plural(r.wrong, 'wrong answer')}. Retrace won't name a rule it can't back up. The student may be using a procedure that isn't in the library.`],
    undetermined: ['Not enough evidence yet', `After ${plural(r.items, 'answer')} the leading explanation is ${name} at ${pc(r.p)}. More problems are needed before naming a rule.`],
  }[r.kind];
  const out = [`<div class="verdict ${bug ? 'bug' : r.kind === 'correct' ? 'fine' : ''} stack"><h2>${head[0]}</h2><p class="measure">${head[1]}</p>${bug ? parts.map((x) => `<p class="measure"><strong>${esc(byId[x].name)}.</strong> ${esc(byId[x].plain)}</p>`).join('') : ''}${bug ? `<p class="muted">Confidence ${pc(r.p)}, relative to the ${BUGS.length} bugs Retrace knows.</p>` : ''}</div>`];
  if (c.mode === 'sim') out.push(`<p class="note measure">The simulated student was using <strong>${esc(label(c.truth))}</strong>${c.slip ? `, with a slip on about ${Math.round(c.slip * 100)}% of answers` : ''}. ${r.id === c.truth ? 'Retrace named it.' : bug ? 'Retrace named a different rule.' : 'Retrace did not name a rule.'}</p>`);

  const shown = r.kind !== 'unsystematic' && r.kind !== 'correct';
  out.push(`<section class="stack"><h3>The evidence</h3><div class="scroll"><table><thead><tr><th>Problem</th><th>Student wrote</th><th>Correct</th>${shown ? '<th>The rule predicts</th><th></th>' : ''}</tr></thead><tbody>${r.rows.map((x) => `<tr><td class="hand">${x.top} − ${x.bottom}</td><td class="hand">${esc(x.answer || '(blank)')}</td><td class="hand">${x.truth}</td>${shown ? `<td class="hand">${esc(x.predicted || '(blank)')}</td><td>${x.predicted === x.answer ? '<span class="ok">✓ matches</span>' : x.right ? '<span class="muted">student was right here</span>' : '<span class="no">✗ different</span>'}</td>` : ''}</tr>`).join('')}</tbody></table></div>${shown && unexplained ? `<p class="muted">${plural(unexplained, 'wrong answer')} not reproduced by the rule.</p>` : ''}</section>`);

  const ex = r.rows.find((x) => !x.right && x.predicted === x.answer);
  if (shown && ex) out.push(`<section class="stack"><h3>Retracing ${ex.top} − ${ex.bottom}</h3><div class="paper sums">${fig(sum(ex.top, ex.bottom, { work: traceAs(r.id, ex.top, ex.bottom), hl: true }), `What the rule does. It ends at ${esc(ex.answer || 'a blank')}, exactly what the student wrote.`)}${fig(sum(ex.top, ex.bottom, { work: traceAs('correct', ex.top, ex.bottom) }), `The correct working ends at ${ex.truth}.`)}</div></section>`);

  if (bug) {
    const p = practiceFor(r.id, practicePool), next = p.problems.find(([t, s]) => !d.used.has(t + '-' + s));
    const done = c.checks.map((k) => `<li>${k.top} − ${k.bottom}: predicted <span class="hand">${esc(k.predicted)}</span>, student wrote <span class="hand">${esc(k.answer || '(blank)')}</span>. ${k.predicted === k.answer ? '<span class="ok">✓ prediction held</span>' : '<span class="no">✗ prediction failed</span>'}</li>`).join('');
    if (next) out.push(`<section class="stack"><h3>Test this reading yourself</h3><p class="measure">If Retrace is right, this student will write <span class="hand">${esc(next[2] || '(nothing)')}</span> for <span class="hand">${next[0]} − ${next[1]}</span>. The correct answer is ${next[0] - next[1]}. Give them the problem and see.</p>${done ? `<ul class="plain">${done}</ul>` : ''}<form class="row" data-form="check" data-top="${next[0]}" data-bottom="${next[1]}" data-pred="${esc(next[2])}">${c.mode === 'sim' ? `<button>Ask the simulated student</button>` : `<label for="chk">They wrote</label><input id="chk" class="answer" type="text" inputmode="numeric" autocomplete="off"><button>Check the prediction</button>`}</form></section>`);
    out.push(`<section class="stack"><h3>What to do next</h3>${parts.map((x) => `<p class="measure">${esc(byId[x].reteach)}</p>`).join('')}<p class="measure">Practice problems this rule gets wrong, so the student can't lean on it:</p><div class="paper sums sm">${p.problems.slice(0, 5).map(([t, s]) => sum(t, s)).join('')}</div>${p.contrast ? `<p class="muted measure">The rule happens to give the right answer on problems like ${p.contrast[0]} − ${p.contrast[1]}, which is why a mostly-correct worksheet can hide it.</p>` : ''}</section>`);
  }
  if (r.watch.length) out.push(`<section class="stack"><h3>Worth watching</h3><p class="measure">At least one wrong answer matched ${r.watch.length === 1 ? 'this rule' : 'these rules'} exactly, though not consistently: ${r.watch.map((x) => `<strong>${esc(byId[x].name)}</strong>`).join(', ')}.</p></section>`);
  out.push(`<section class="stack"><h3>Situations probed</h3>${coverage(d.covered)}</section>`);
  return out.join('');
}

// ---------- views ----------
const views = {
  diagnose() {
    if (!S) {
      const demo = [[306, 187], [103, 45], [68, 44]].map(([t, s]) => sum(t, s, { work: traceAs('borrow-from-zero', t, s) })).join('');
      return `<div class="split hero"><div class="stack"><h1>Find the rule behind the wrong answers.</h1>
        <p class="lede">A child who writes 306 − 187 = 219 is not being careless. They are following a rule that is almost right, and they will follow it again tomorrow. Retrace asks a few subtraction problems, choosing each one from the last answer, and names the rule.</p>
        <div class="row"><button data-act="manual">Start with a student</button></div>
        <form class="row" data-form="sim"><label for="who">Or watch it read a simulated student using</label><select id="who" name="who"><option value="">a bug picked at random</option>${BUGS.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}<option value="correct">no bug at all</option></select><label><input type="checkbox" name="slip"> who also slips now and then</label><button class="quiet">Watch</button></form></div>
        ${fig(`<div class="paper sums">${demo}</div>`, 'Three answers from one student. The first two are wrong in the same way: borrowing from a zero, they turn it into 9 and stop.')}</div>`;
    }
    if (!S.q) return `<div class="gap">${report(S)}<div class="row"><button data-act="reset">Start again</button></div></div>`;
    const n = S.d.evidence.length + 1, sim = S.mode === 'sim', pre = sim ? simAnswer(S, S.q[0], S.q[1]) : '';
    return `<div class="split"><section class="stack"><h2>Problem ${n}</h2><p class="muted">${sim ? 'The simulated student has written an answer. Record it to see what Retrace asks next.' : 'Give the student this problem, then type exactly what they wrote, mistakes included.'}</p>
      <div class="paper">${sum(S.q[0], S.q[1])}</div>
      <form class="row" data-form="answer"><label for="ans">${sim ? 'The student wrote' : 'What did the student write?'}</label><input id="ans" class="answer" type="text" inputmode="numeric" autocomplete="off" value="${esc(pre)}"><button>Record answer</button>${sim ? '<button type="button" class="quiet" data-act="play">Play to the end</button>' : '<button type="button" class="quiet" data-act="blank">They left it blank</button>'}</form>
      <p class="muted">Most students need 5 to 8 problems. Retrace stops as soon as it is sure, or says so if it can't be.</p><div class="row"><button class="quiet" data-act="reset">Cancel</button></div></section>
      <section class="panel stack"><h3>What Retrace thinks so far</h3>${beliefs(S.d)}${S.d.evidence.length ? `<table><thead><tr><th>Problem</th><th>Wrote</th><th>Correct</th></tr></thead><tbody>${S.d.evidence.map((e) => `<tr><td class="hand">${e.top} − ${e.bottom}</td><td class="hand">${esc(e.answer || '(blank)')}</td><td class="hand">${e.truth}</td></tr>`).join('')}</tbody></table>` : ''}</section></div>`;
  },

  worksheet() {
    const sample = [[81, 38], [62, 44], [75, 23], [503, 267], [940, 126], [318, 9]].map(([t, s]) => `${t} - ${s} = ${solveAs('smaller-from-larger', t, s)}`).join('\n');
    return `<div class="gap"><div class="stack"><h1>Check a worksheet you already have.</h1><p class="lede">Type the problems and what the student wrote, one per line. Retrace reads all of them at once and tells you which problem to ask next.</p></div>
      <form class="stack measure" data-form="sheet"><div class="field"><label for="sheet">Problems and answers</label><textarea id="sheet" spellcheck="false" placeholder="306 - 187 = 219">${esc(W?.text ?? '')}</textarea></div><div class="row"><button>Read this worksheet</button><button type="button" class="quiet" data-act="sample" data-sample="${esc(sample)}">Fill in an example</button></div></form>
      ${W?.bad?.length ? `<p class="no">Couldn't read ${plural(W.bad.length, 'line')}: ${W.bad.map(esc).join('; ')}. Write each as 306 - 187 = 219, with the larger number first.</p>` : ''}
      ${W?.d ? report(W) + (W.q ? `<section class="stack"><h3>Most useful next problem</h3><div class="paper sm">${sum(W.q[0], W.q[1])}</div><p class="muted measure">Of the ${pool.length} problems in the bank, this one would tell the remaining explanations apart best. Add the student's answer above and read the worksheet again.</p></section>` : '') : ''}</div>`;
  },

  library() {
    const [t, s] = views.tryIt ?? [503, 267], groups = new Map();
    for (const b of BUGS) { const a = solveAs(b.id, t, s); groups.set(a, [...(groups.get(a) ?? []), b.name]); }
    const rows = [...groups].sort((a, b) => b[1].length - a[1].length).map(([a, names]) => `<tr><td class="hand">${esc(a || '(blank)')}${a === String(t - s) ? ' <span class="ok">correct</span>' : ''}</td><td class="n">${names.length}</td><td>${names.map(esc).join(', ')}</td></tr>`).join('');
    const fam = [...new Set(BUGS.map((b) => b.group))];
    return `<div class="gap"><div class="stack"><h1>${BUGS.length} ways subtraction goes wrong.</h1><p class="lede">Each bug is a small change to the correct procedure, written as running code. Every one reproduces the worked example printed for it in the research catalogue, and a test checks that on every build.</p></div>
      <section class="stack"><h2>Try any problem</h2><form class="row" data-form="try"><label for="t1">Problem</label><input id="t1" class="answer" name="top" type="text" inputmode="numeric" value="${t}"><span class="hand" aria-hidden="true">−</span><input class="answer" name="bottom" type="text" inputmode="numeric" aria-label="Number to subtract" value="${s}"><button>Show every answer</button></form>
      <p class="measure">The ${BUGS.length} bugs give ${groups.size} different answers to ${t} − ${s}. ${groups.size > 12 ? 'A problem like this separates many of them at once.' : 'This problem tells few of them apart.'}</p><div class="scroll"><table><thead><tr><th>Answer</th><th class="n">Bugs</th><th>Which</th></tr></thead><tbody>${rows}</tbody></table></div></section>
      ${fam.map((g) => `<section class="stack"><h2>${esc(g)}</h2><div class="bugs">${BUGS.filter((b) => b.group === g).map((b) => `<article class="bug"><h3>${esc(b.name)}</h3><p>${esc(b.plain)}</p><div class="sm">${sum(b.ex[0][0], b.ex[0][1], { work: traceAs(b.id, b.ex[0][0], b.ex[0][1]) })}</div></article>`).join('')}</div></section>`).join('')}</div>`;
  },

  evidence() {
    const c = study.curves.slip_5pct, sb = study.single_bug, cs = study.correct_student, ib = study.inconsistent_bug, ub = study.unknown_bug, tb = study.two_bugs, so = study.score_only;
    const X = (k) => 48 + (k - 1) * (440 / 14), Y = (v) => 16 + (100 - v) * 2.6, /* plot area 48..488 x 16..276 */ line = (a) => a.map((v, i) => `${i ? 'L' : 'M'}${X(i + 1).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');
    const series = [['adaptive', 'Retrace chooses each problem', '#17233f', '3', ''], ['designed', 'One fixed worksheet built to separate bugs', '#0b6e69', '2', ''], ['random', 'Problems drawn at random', '#566070', '2', '5 4']];
    const chart = ` <svg viewBox="0 0 860 330" role="img" aria-label="Line chart: share of simulated students whose bug is ranked first after each problem, for three ways of choosing problems"><g font-size="13">${[0, 25, 50, 75, 100].map((v) => `<line x1="48" x2="488" y1="${Y(v)}" y2="${Y(v)}" stroke="#d3e0ee"/><text x="40" y="${Y(v) + 4}" text-anchor="end">${v}%</text>`).join('')}${[1, 3, 5, 10, 15].map((k) => `<text x="${X(k)}" y="298" text-anchor="middle">${k}</text>`).join('')}<text x="268" y="322" text-anchor="middle">Problems answered</text>${series.map(([k, name, col, wd, dash]) => `<path d="${line(c[k])}" fill="none" stroke="${col}" stroke-width="${wd}" stroke-dasharray="${dash}" stroke-linejoin="round"/><circle cx="${X(15)}" cy="${Y(c[k][14])}" r="4" fill="${col}"/>`).join('')}${series.map(([k, name, col, wd, dash], i) => `<line x1="508" x2="536" y1="${34 + i * 58}" y2="${34 + i * 58}" stroke="${col}" stroke-width="${wd}" stroke-dasharray="${dash}"/><text x="546" y="${39 + i * 58}" font-weight="${i ? 400 : 700}">${name}</text><text x="546" y="${57 + i * 58}">${c[k][2]}% after 3 problems, ${c[k][14]}% after 15</text>`).join('')}</g></svg>`;
    const row = (name, x, extra = '') => `<tr><td>${name}</td><td class="n">${x.students}</td><td class="n">${x.correct_label}%${extra}</td><td class="n">${x.abstained}%</td><td class="n">${x.called_correct}%</td><td class="n">${+(x.wrong_label + (x.right_bug_plus_extra || 0)).toFixed(1)}%</td><td class="n">${x.mean_problems}</td></tr>`;
    return `<div class="gap"><div class="stack"><h1>What Retrace gets right, and where it fails.</h1><p class="lede">Every number on this page comes from simulated students: procedures run by code, with noise added. They show whether the method works when the truth is known. They are not classroom results, and no child has used Retrace yet.</p></div>
      <section class="stack"><h2>Which problems you ask matters more than how many</h2><p class="measure">The same reader was given three kinds of problem sets. Each simulated student used one of the ${study.bugs} bugs and slipped on 5% of answers. The chart shows how often the true bug was ranked first.</p><figure>${chart}<figcaption>${study.bugs * study.reps_per_bug} simulated students per line.</figcaption></figure>
      <p class="measure">A score hides almost all of this. On the ${so.worksheet_problems}-problem fixed worksheet, the ${so.procedures} bugs produce only ${so.distinct_scores} different scores, and ${so.largest_group_same_score} different bugs share the most common one.</p></section>
      <section class="stack"><h2>The whole system, start to finish</h2><p class="measure">Here Retrace chooses the problems, decides when to stop, and either names a rule or declines to.</p><div class="scroll"><table><thead><tr><th>Simulated student</th><th class="n">Students</th><th class="n">Named correctly</th><th class="n">Declined to name</th><th class="n">Said "no bug"</th><th class="n">Named wrongly</th><th class="n">Problems asked</th></tr></thead><tbody>
        ${row('One bug, never slips', sb.slip_0)}${row('One bug, slips on 5% of answers', sb['slip_0.05'])}${row('One bug, slips on 10%', sb['slip_0.1'])}${row('One bug, slips on 20%', sb['slip_0.2'])}
        ${row('No bug, slips on 5%', cs['slip_0.05'])}${row('No bug, slips on 20%', cs['slip_0.2'])}
        ${row('One bug, used on only 80% of problems', ib['applies_0.8'])}${row('One bug, used on only 60% of problems', ib['applies_0.6'])}
        ${row('Two bugs at once', tb, ` (+${tb.one_of_two}% one of the two)`)}${row('A bug that is not in the library', ub)}${row('Random answers', study.random_answers)}</tbody></table></div>
        <p class="muted measure">For a student with no bug, "named correctly" means Retrace said no bug. For the last two rows no correct name exists, so declining is the right outcome.</p></section>
      <section class="stack"><h2>Where it fails</h2><ul class="plain measure">
        <li><strong>A bug outside the library.</strong> Retrace knows ${study.bugs} of the 89 subtraction bugs in the 1980 research database. When a simulated student used a bug it didn't know, it declined ${ub.abstained}% of the time, but gave a wrong name ${ub.wrong_label}% of the time and said "no bug" ${ub.called_correct}% of the time. This is the main weakness, and the reason every diagnosis comes with a prediction you can test.</li>
        <li><strong>Bugs that come and go.</strong> Research describes students switching between related bugs within days. A student who used their bug on only 60% of problems was told "no bug" ${ib['applies_0.6'].called_correct}% of the time. A diagnosis is a snapshot.</li>
        <li><strong>The slip model is simple.</strong> Simulated slips change one digit. Real slips may not.</li>
        <li><strong>Answers only.</strong> Retrace sees the final answer, not the crossings-out. The working it draws is what the rule would write, which may differ from the student's page.</li>
        <li><strong>One algorithm.</strong> Only the borrowing (decomposition) method is modelled.</li></ul></section>
      <section class="stack"><h2>Strictness is a choice</h2><p class="measure">Retrace declines to name a rule that leaves too many wrong answers unexplained. Tightening that check catches more unknown bugs and gives up on more noisy students.</p><div class="scroll"><table><thead><tr><th>Unexplained errors allowed</th><th class="n">Known bug, 10% slips: named</th><th class="n">Known bug, 20% slips: named</th><th class="n">Unknown bug: named wrongly</th></tr></thead><tbody>${Object.entries(study.tolerance_sweep).map(([k, x]) => `<tr><td>${k === 'tolerance_1' ? 'Any number (check off)' : k === 'tolerance_0.34' ? 'One third (Retrace\'s setting)' : Math.round(100 * k.replace('tolerance_', '')) + '%'}</td><td class="n">${x.known_bug_slip_0_1.correct_label}%</td><td class="n">${x.known_bug_slip_0_2.correct_label}%</td><td class="n">${x.unknown_bug.wrong_label}%</td></tr>`).join('')}</tbody></table></div></section>
      <section class="stack"><h2>Sources</h2><ul class="plain measure">
        <li>Brown, J. S., &amp; VanLehn, K. (1980). Repair theory: A generative theory of bugs in procedural skills. <i>Cognitive Science, 4</i>(4), 379–426. <a href="https://doi.org/10.1207/s15516709cog0404_3">doi.org/10.1207/s15516709cog0404_3</a>. The bug names, descriptions and worked examples come from its Appendix 2.</li>
        <li>Brown, J. S., &amp; Burton, R. R. (1978). Diagnostic models for procedural bugs in basic mathematical skills. <i>Cognitive Science, 2</i>(2), 155–192. <a href="https://doi.org/10.1207/s15516709cog0202_4">doi.org/10.1207/s15516709cog0202_4</a>.</li>
        <li>National Center for Education Statistics (2025). <a href="https://www.nationsreportcard.gov/reports/mathematics/2024/g4_8/">NAEP 2024 mathematics results, grades 4 and 8</a>.</li></ul>
        <p class="muted measure">Simulation seed ${study.seed}. Reproduce every number with <code>npm run sim</code>.</p></section></div>`;
  },
};

// ---------- wiring ----------
function render(focus) {
  const name = location.hash.slice(1) in views && location.hash.slice(1) !== 'tryIt' ? location.hash.slice(1) : 'diagnose';
  app.innerHTML = views[name]();
  document.querySelectorAll('.top nav a').forEach((a) => (a.getAttribute('href') === '#' + name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const el = focus && app.querySelector(focus); if (el) { el.focus(); el.select?.(); }
}
const stop = () => { clearInterval(timer); timer = null; };
const numeric = (v) => /^[\d\s]*$/.test(v);

app.addEventListener('submit', (e) => {
  e.preventDefault(); const f = e.target, kind = f.dataset.form;
  if (kind === 'sim') { const who = f.who.value || BUGS[Math.floor(Math.random() * BUGS.length)].id; start('sim', who, f.slip.checked ? 0.1 : 0); render('#ans'); }
  if (kind === 'answer') { const v = f.querySelector('#ans').value; if (!numeric(v) || !norm(v)) { f.querySelector('#ans').focus(); return; } answer(S, v); render(S.q ? '#ans' : null); if (!S.q) app.focus(); }
  if (kind === 'check') { const c = location.hash === '#worksheet' ? W : S, t = +f.dataset.top, s = +f.dataset.bottom, v = c.mode === 'sim' ? simAnswer(c, t, s) : f.querySelector('#chk').value; if (!numeric(v)) return; c.checks.push({ top: t, bottom: s, predicted: f.dataset.pred, answer: norm(v) }); c.d.record(t, s, v); render(); }
  if (kind === 'sheet') {
    const text = f.querySelector('#sheet').value, d = new Diagnoser({ pool }), bad = [];
    for (const raw of text.split('\n')) { const ln = raw.trim(); if (!ln) continue; const m = ln.match(/^(\d+)\s*[-−–]\s*(\d+)\s*(?:=\s*([\d ]*))?$/); if (!m || +m[2] > +m[1]) { bad.push(ln); continue; } d.record(+m[1], +m[2], m[3] ?? ''); }
    W = { text, bad, d: d.evidence.length ? d : null, mode: 'sheet', checks: [], q: d.evidence.length ? d.next(true) : null }; render();
  }
  if (kind === 'try') { const t = +norm(f.top.value), s = +norm(f.bottom.value); if (t > 0 && s >= 0 && s <= t && t < 100000) views.tryIt = [t, s]; render('#t1'); }
});
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act;
  if (act === 'manual') { start('manual'); render('#ans'); }
  if (act === 'reset') { stop(); S = null; render(); }
  if (act === 'blank') { answer(S, ''); render(S.q ? '#ans' : null); }
  if (act === 'sample') { W = { text: b.dataset.sample }; render('#sheet'); }
  if (act === 'play') {
    const step = () => { if (!S?.q) return stop(); answer(S, app.querySelector('#ans')?.value ?? simAnswer(S, S.q[0], S.q[1])); render(); if (!S.q) stop(); };
    if (still) { while (S.q) answer(S, simAnswer(S, S.q[0], S.q[1])); render(); } else { step(); timer = setInterval(step, 1100); }
  }
});
window.addEventListener('hashchange', () => { stop(); render(); window.scrollTo(0, 0); });
render();
