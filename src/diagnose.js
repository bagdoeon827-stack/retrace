// Retrace diagnoser: Bayesian identification of a student's subtraction procedure
// from answers alone, with adaptive choice of the next problem.
import { BUGS, byId, solveAs, compose } from './engine.js';

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Problem bank: 2-4 digit minuends, zeros and ones over-represented on top because
// most documented bugs only show themselves there.
export function makePool(seed = 7, size = 600) {
  const r = rng(seed), seen = new Set(), out = [];
  const shapes = [[2, 1], [2, 2], [2, 2], [3, 1], [3, 2], [3, 3], [3, 3], [3, 3], [4, 2], [4, 3], [4, 4]];
  const topDigit = (lead) => { const u = r(); if (!lead && u < 0.22) return 0; if (u < 0.38) return 1; return 2 + Math.floor(r() * 8); };
  while (out.length < size) {
    const [a, b] = shapes[Math.floor(r() * shapes.length)];
    let top = 0; for (let i = 0; i < a; i++) top = top * 10 + topDigit(i === 0);
    let bot = 0; for (let i = 0; i < b; i++) bot = bot * 10 + (i === 0 ? 1 + Math.floor(r() * 9) : Math.floor(r() * 10));
    if (bot >= top || seen.has(top + '-' + bot)) continue;
    seen.add(top + '-' + bot); out.push([top, bot]);
  }
  return out;
}

// Structural situations a subtraction problem can contain. Used as a coverage checklist so that a
// session probes every situation at least once, including ones no library bug is currently suspected of.
export const FEATURES = ['borrow', 'borrow from 0', 'borrow from 1', '0 on top', 'N − 0', 'N − N', 'blank below', 'two borrows', '0 over blank', 'leading 1 over blank', 'column lends and borrows', 'borrow across two 0s', 'borrow into 1'];
export function features(top, bottom) {
  const T = String(top).split('').reverse().map(Number), b = String(bottom).split('').reverse().map(Number), t = T.slice(); let m = 0, borrows = 0;
  const lent = new Set();
  for (let i = 0; i < T.length; i++) {
    const blank = i >= b.length, B = blank ? 0 : b[i];
    if (blank) { m |= 1 << 6; if (T[i] === 0) m |= 1 << 8; if (i === T.length - 1 && T[i] === 1) m |= 1 << 9; continue; }
    if (T[i] === 0 && B > 0) m |= 1 << 3;
    if (B === 0 && T[i] > 0) m |= 1 << 4;
    if (T[i] === B && B > 0 && !lent.has(i)) m |= 1 << 5;
    if (t[i] < B) {
      m |= 1; borrows++; if (T[i] === 1 && !lent.has(i)) m |= 1 << 12; if (lent.has(i)) m |= 1 << 10;
      let j = i + 1, zeros = 0; while (j < T.length && t[j] === 0) { t[j] = 9; lent.add(j); zeros++; j++; }
      if (zeros) m |= 1 << 1; if (zeros > 1) m |= 1 << 11;
      if (j < T.length) { if (t[j] === 1) m |= 1 << 2; t[j]--; lent.add(j); }
      t[i] += 10;
    }
  }
  if (borrows > 1) m |= 1 << 7;
  return m;
}
const ALL = (1 << FEATURES.length) - 1, bits = (x) => { let n = 0; while (x) { n += x & 1; x >>>= 1; } return n; };
export const norm = (a) => String(a ?? '').replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
const K = 40;                       // nominal spread of far-off wrong answers
const U_RIGHT = 0.35;               // unsystematic student: share of answers that are right
const LAPSE = 0.15;                 // a student with a bug still works some problems correctly (bugs are unstable: Brown & VanLehn 1980, sec. 3.7)
const oneOff = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d === 1; };
const slip = (pred, ans) => (oneOff(pred, ans) ? 0.6 / (9 * Math.max(1, pred.length)) : 0.4 / K);

export const PRIOR = { correct: 0.3, unsystematic: 0.1, pair: 0.08, second: 0.4 };
const order = Object.fromEntries(BUGS.map((b, i) => [b.id, i]));
export const pairId = (a, b) => (order[a] < order[b] ? a + '+' + b : b + '+' + a);
const cache = new WeakMap();        // per pool: answer lists and each hypothesis's outcome column

export class Diagnoser {
  constructor({ eps = 0.1, pool = makePool(), maxItems = 15, minItems = 4, conf = 0.95, tolerance = 0.34, library = BUGS.map((b) => b.id), compound = true } = {}) {
    // tolerance: largest share of a student's wrong answers that a label may leave unexplained
    Object.assign(this, { eps, pool, maxItems, minItems, conf, tolerance, compound });
    this.ids = ['correct', ...library];
    this.logp = this.ids.map((id) => Math.log(id === 'correct' ? PRIOR.correct : (1 - PRIOR.correct - PRIOR.unsystematic) / library.length));
    this.logU = Math.log(PRIOR.unsystematic);
    this.evidence = []; this.used = new Set(); this.expanded = false;
    if (!cache.has(pool)) cache.set(pool, { answers: pool.map(([t, s]) => [String(t - s)]), cols: new Map(), sigs: new Map(), feats: Int32Array.from(pool, ([t, s]) => features(t, s)) });
    this.answers = cache.get(pool).answers; this.feats = cache.get(pool).feats; this.covered = 0; this.buf = new Float64Array(256);
    this.groups = this.ids.map((id) => this.#column(id));
    this.seen = new Set(this.ids.map((id) => this.signature(id)));
  }
  // outcome index of hypothesis `id` on every pool item (index into a per-item answer list)
  #column(id) {
    const { cols } = cache.get(this.pool);
    if (!cols.has(id)) cols.set(id, Int16Array.from(this.pool, ([t, s], j) => { const a = solveAs(id, t, s), L = this.answers[j]; let k = L.indexOf(a); if (k < 0) { k = L.length; L.push(a); } return k; }));
    return cols.get(id);
  }
  signature(id) { const { sigs } = cache.get(this.pool); if (!sigs.has(id)) sigs.set(id, this.#column(id).join(',')); return sigs.get(id); }
  // a new hypothesis is only worth adding if some problem in the bank can tell it from the ones we have
  #novel(id) { if (this.ids.includes(id)) return false; const k = this.signature(id); if (this.seen.has(k)) return false; this.seen.add(k); return true; }
  #add(id, logPrior) { this.ids.push(id); this.groups.push(this.#column(id)); let lp = logPrior; for (const e of this.evidence) lp += Math.log(this.#like(solveAs(id, e.top, e.bottom), e.answer, e.truth)); this.logp.push(lp); }
  #like(pred, ans, truth) { if (ans === pred) return pred === truth ? 1 - this.eps : 1 - this.eps - LAPSE; return ans === truth ? LAPSE : this.eps * slip(pred, ans); }

  record(top, bottom, answer) {
    const ans = norm(answer), truth = String(top - bottom);
    this.ids.forEach((id, h) => { this.logp[h] += Math.log(this.#like(solveAs(id, top, bottom), ans, truth)); });
    this.logU += Math.log(ans === truth ? U_RIGHT : (1 - U_RIGHT) * slip(truth, ans));
    this.evidence.push({ top, bottom, answer: ans, truth, right: ans === truth });
    this.used.add(top + '-' + bottom); this.covered |= features(top, bottom);
    if (!this.compound) return;
    if (!this.expanded && this.#stuck()) this.#expand();
    const lead = this.posterior()[0];
    if (lead.id !== 'correct' && lead.id !== 'unsystematic' && this.#gaps(lead.id).flag) {
      // The leading label leaves errors unexplained. Re-open the question: give "no known procedure" 30% so the
      // next problems are ones where the label commits to a specific wrong answer and can be caught out.
      this.#doubt();
    } else if (!this.verified && byId[lead.id] && lead.p >= this.conf && this.evidence.length >= this.minItems) this.#verify(lead.id);
  }
  #doubt() { const m = Math.max(...this.logp), z = m + Math.log(this.logp.reduce((a, l) => a + Math.exp(l - m), 0)); this.logU = Math.max(this.logU, z + Math.log(0.3 / 0.7)); }
  // Second look: before accepting one bug, give "this bug plus another one" a real chance
  // (PRIOR.second of the leader's mass) so the next problems try to break the diagnosis.
  #verify(x) {
    this.verified = true; this.#doubt();
    const lpX = this.logp[this.ids.indexOf(x)], ys = BUGS.filter((b) => b.id !== x && this.ids.includes(b.id) && compose(byId[x].hooks, b.hooks) && this.#novel(pairId(x, b.id)));
    for (const y of ys) { const id = pairId(x, y.id); this.ids.push(id); this.groups.push(this.#column(id)); this.logp.push(lpX + Math.log(PRIOR.second / ys.length) + this.evidence.reduce((a, e) => a + Math.log(this.#like(solveAs(id, e.top, e.bottom), e.answer, e.truth)) - Math.log(this.#like(solveAs(x, e.top, e.bottom), e.answer, e.truth)), 0)); }
  }
  probs() { const m = Math.max(this.logU, ...this.logp); const w = this.logp.map((l) => Math.exp(l - m)), u = Math.exp(this.logU - m); const z = u + w.reduce((a, b) => a + b, 0); return { w: w.map((x) => x / z), u: u / z }; }
  posterior() { const { w, u } = this.probs(); return [...this.ids.map((id, h) => ({ id, p: w[h] })), { id: 'unsystematic', p: u }].sort((a, b) => b.p - a.p); }

  // No single procedure explains the wrong answers: try pairs of bugs, as DEBUGGY did.
  #stuck() { const wrong = this.evidence.filter((e) => !e.right).length; if (this.evidence.length < 5 || wrong < 3) return false; const top = this.posterior()[0]; return top.id === 'unsystematic' || (top.id !== 'correct' && top.p < 0.5 && this.evidence.length >= 8); }
  #expand() {
    this.expanded = true;
    const singles = this.ids.filter((id) => byId[id]), wrong = this.evidence.filter((e) => !e.right), cands = [];
    const hits = (id) => wrong.reduce((n, e) => n + (solveAs(id, e.top, e.bottom) === e.answer), 0);
    const best = Math.max(0, ...singles.map(hits));
    for (let i = 0; i < singles.length; i++) for (let j = i + 1; j < singles.length; j++) {
      if (!compose(byId[singles[i]].hooks, byId[singles[j]].hooks)) continue;
      const id = pairId(singles[i], singles[j]), n = hits(id);
      if (n > best) cands.push([id, n]);
    }
    cands.sort((a, b) => b[1] - a[1]);
    const fresh = cands.filter(([id]) => this.#novel(id)).slice(0, 40);
    for (const [id] of fresh) this.#add(id, Math.log(PRIOR.pair / fresh.length));
  }

  // Expected information gain (mutual information between the answer and the hypothesis).
  gain(j, w, u) {
    const g = this.groups, n = this.answers[j].length, m = this.buf, e = this.eps, M = 1 - u;
    m.fill(0, 0, n);
    for (let h = 0; h < w.length; h++) m[g[h][j]] += w[h];
    // outcome 0 is the right answer: predicted by some hypotheses, reached by lapse from the others
    const p0 = (1 - e) * m[0] + LAPSE * (M - m[0]) + U_RIGHT * u, pOther = e * M + (1 - U_RIGHT) * u; let mi = 0;
    if (m[0]) mi += (1 - e) * m[0] * Math.log((1 - e) / p0);
    if (M - m[0] > 1e-12) mi += LAPSE * (M - m[0]) * Math.log(LAPSE / p0);
    if (u) mi += U_RIGHT * u * Math.log(U_RIGHT / p0) + (1 - U_RIGHT) * u * Math.log((1 - U_RIGHT) / pOther);
    for (let o = 1; o < n; o++) if (m[o]) mi += (1 - e - LAPSE) * m[o] * Math.log(1 / m[o]);
    if (M > 0) mi += e * M * Math.log(e / pOther);
    return mi;
  }
  next(force = false) {
    if (!force && this.done()) return null;
    const { w, u } = this.probs(); let best = -1, bj = -1;
    for (let j = 0; j < this.pool.length; j++) {
      const [t, s] = this.pool[j]; if (this.used.has(t + '-' + s)) continue;
      // information gain, a small preference for shorter problems, and a bonus for situations not probed yet
      const v = this.gain(j, w, u) - 0.004 * (String(t).length - 2) + 0.05 * bits(this.feats[j] & ~this.covered);
      if (v > best) { best = v; bj = j; }
    }
    return bj < 0 ? null : this.pool[bj];
  }
  done() {
    const n = this.evidence.length; if (n >= this.maxItems) return true;
    const top = this.posterior()[0]; if (n < this.minItems || top.p < this.conf) return false;
    if (top.id === 'correct') return this.covered === ALL || n >= 10;   // "no bug" only after every situation was probed
    if (top.id !== 'unsystematic' && this.#gaps(top.id).flag) return false; // leading label leaves errors unexplained: keep probing
    return true;
  }
  // wrong answers the label does not reproduce; "far" ones are not one-digit slips of its prediction
  #gaps(id) {
    let wrong = 0, hit = 0, far = 0;
    for (const e of this.evidence) { if (e.right) continue; wrong++; const p = solveAs(id, e.top, e.bottom); if (p === e.answer) hit++; else if (!oneOff(p, e.answer)) far++; }
    const miss = wrong - hit;
    return { wrong, hit, miss, far, flag: miss > Math.max(1, this.tolerance * wrong) || (hit < 2 && miss > 0) };
  }

  result() {
    const post = this.posterior(), top = post[0], n = this.evidence.length;
    let kind = top.id === 'correct' ? 'correct' : top.id === 'unsystematic' ? 'unsystematic' : top.id.includes('+') ? 'compound' : 'bug';
    if (top.p < 0.8) kind = 'undetermined';
    const g = kind === 'bug' || kind === 'compound' ? this.#gaps(top.id) : null;
    if (g?.flag) kind = 'partial'; // closest known pattern, but it does not account for the errors: say so
    const rows = this.evidence.map((e) => ({ ...e, predicted: top.id === 'unsystematic' ? null : solveAs(top.id, e.top, e.bottom) }));
    const wrong = rows.filter((r) => !r.right), explained = wrong.filter((r) => r.predicted === r.answer).length;
    // bugs that reproduced at least one wrong answer exactly but are not the label: worth a second look
    const watch = top.id === 'unsystematic' || kind === 'correct' || kind === 'partial' || kind === 'undetermined'
      ? BUGS.filter((b) => !top.id.split('+').includes(b.id) && wrong.some((r) => solveAs(b.id, r.top, r.bottom) === r.answer)).map((b) => b.id).slice(0, 4) : [];
    return { kind, id: top.id, p: top.p, items: n, wrong: wrong.length, explained, rows, watch, covered: this.covered, posterior: post.slice(0, 6) };
  }
}

// Problems the diagnosed procedure gets wrong (for targeted practice) and one it gets right (to show contrast).
export function practiceFor(id, pool = makePool(11, 400), count = 5) {
  const out = []; let contrast = null;
  for (const [t, s] of pool) {
    const a = solveAs(id, t, s), ok = a === String(t - s);
    if (ok && !contrast && t > 20) contrast = [t, s];
    if (!ok && out.length < count && String(t).length <= 3) out.push([t, s, a]);
    if (out.length >= count && contrast) break;
  }
  return { problems: out, contrast };
}
export const label = (id) => (id === 'correct' ? 'Correct procedure' : id === 'unsystematic' ? 'No consistent procedure found' : id.split('+').map((x) => byId[x].name).join(' + '));
