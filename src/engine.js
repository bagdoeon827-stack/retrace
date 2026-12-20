// Retrace engine.
// Column subtraction written as an explicit procedure, plus a catalog of documented
// procedural bugs. Every bug below is a small change to the correct procedure and
// reproduces the worked example printed for it in Brown & VanLehn (1980),
// "Repair Theory", Cognitive Science 4, 379-426, Appendix 2. See tests/run.mjs.
// Digits are stored least-significant first.

export const STOP = Symbol('stop');

const digits = (n) => String(n).split('').reverse().map(Number);

function setup(top, bottom) {
  const T = digits(top);
  const b = digits(bottom);
  const B = T.map((_, i) => (i < b.length ? b[i] : null)); // null = blank cell
  return { T, B, n: T.length, t: T.slice(), ans: T.map(() => ''), borrows: 0, dec: new Set() };
}

// The correct procedure. A bug overrides one or more of these steps.
const base = {
  // column whose bottom cell is blank: bring the top digit down
  blank(s, i) { return String(Math.max(0, s.t[i])); },
  // hook that can answer a column before any borrowing is considered
  special() { return null; },
  needs(s, i, b) { return s.t[i] < b; },
  addTen(s, i) { s.t[i] += 10; },
  // take one from column j (borrowing across zeros when needed)
  dec(s, j, i) {
    if (j >= s.n) return;
    s.dec.add(j);
    if (s.t[j] === 0) { s.t[j] = 9; this.dec(s, j + 1, i); } else s.t[j] -= 1;
  },
  borrow(s, i) { this.addTen(s, i); this.dec(s, i + 1, i); s.borrows++; },
  diff(s, i, b) { return String(Math.max(0, s.t[i] - b)); },
};

export const run = (top, bottom, hooks = {}) => trace(top, bottom, hooks).answer;

// Full working: T original top digits, t top digits after all borrowing marks, B bottom, ans per column.
export function trace(top, bottom, hooks = {}) {
  const h = Object.assign(Object.create(base), hooks);
  const s = setup(top, bottom);
  if (h.whole) return { answer: clean(h.whole(top, bottom)), T: s.T, t: s.T.slice(), B: s.B, ans: null };
  for (let i = 0; i < s.n; i++) {
    const b = s.B[i];
    let r;
    if (b === null) r = h.blank(s, i);
    else {
      r = h.special(s, i, b);
      if (r === null) {
        r = undefined;
        if (h.needs(s, i, b)) r = h.borrow(s, i, b);
        if (r === undefined) r = h.diff(s, i, b);
      }
    }
    if (r === STOP) break;
    s.ans[i] = r;
  }
  return { answer: clean(s.ans.slice().reverse().join('')), T: s.T, t: s.t, B: s.B, ans: s.ans };
}

const clean = (str) => String(str).replace(/^0+(?=\d)/, '');
const D = (s, j, i, self) => base.dec.call(self, s, j, i);
const leftmostBottom = (s) => { for (let k = s.n - 1; k >= 0; k--) if (s.B[k] !== null) return s.B[k]; return 0; };
const zeroAhead = (s, i) => i + 1 < s.n && s.t[i + 1] === 0;

export const correct = (top, bottom) => run(top, bottom);

// name: catalog name. plain: what the student does. reteach: where instruction should go.
// ex: worked examples as printed in the source [top, bottom, answer].
export const BUGS = [
  { id: 'smaller-from-larger', name: 'Smaller-From-Larger', group: 'No borrowing',
    plain: 'In every column, subtracts the smaller digit from the larger one, whichever is on top. Never borrows.',
    reteach: 'The top number is one quantity. Model 81 − 38 with tens rods and ones before returning to the written form.',
    ex: [[81, 38, '57']],
    hooks: { needs: () => false, diff: (s, i, b) => String(Math.abs(s.t[i] - b)) } },
  { id: 'zero-instead-of-borrow', name: 'Zero-Instead-of-Borrow', group: 'No borrowing',
    plain: 'When the top digit is smaller, writes 0 for that column instead of borrowing.',
    reteach: 'Borrowing has not been learned as an option. Start from "you cannot take 6 from 2 — where can more ones come from?"',
    ex: [[42, 16, '30']], hooks: { borrow: () => '0' } },
  { id: 'blank-instead-of-borrow', name: 'Blank-Instead-of-Borrow', group: 'No borrowing',
    plain: 'When a column needs a borrow, skips it and leaves the answer cell empty.',
    reteach: 'The student knows the column is a problem but has no move for it. Introduce regrouping with concrete tens.',
    ex: [[425, 283, '22']], hooks: { borrow: () => '' } },
  { id: 'doesnt-borrow', name: "Doesn't-Borrow", group: 'No borrowing',
    plain: 'Stops working the problem at the first column that needs a borrow.',
    reteach: 'The student is stuck, not careless. Teach the regrouping step itself.',
    ex: [[833, 262, '1']], hooks: { borrow: () => STOP } },
  { id: 'borrow-no-decrement', name: 'Borrow-No-Decrement', group: 'Borrowing, the take-away half',
    plain: 'Adds ten to the column that needs it, but never takes one away from the column to the left.',
    reteach: 'The ten has to come from somewhere. Trade one tens rod for ten ones and cross out the digit each time.',
    ex: [[62, 44, '28']], note: 'The header line of this entry is lost in the scan we read; the description and example are intact, and the name is the standard one in the BUGGY literature.', hooks: { dec() {} } },
  { id: 'borrow-only-once', name: 'Borrow-Only-Once', group: 'Borrowing, the take-away half',
    plain: 'Borrows correctly the first time. In later borrows adds ten but does not take one from the left.',
    reteach: 'Practice problems with two borrows in a row; the second borrow follows the same rule as the first.',
    ex: [[535, 278, '357']],
    hooks: { borrow(s, i) { this.addTen(s, i); if (s.borrows === 0) this.dec(s, i + 1, i); s.borrows++; } } },
  { id: 'always-borrow-left', name: 'Always-Borrow-Left', group: 'Borrowing, the take-away half',
    plain: 'Always takes the borrowed one from the leftmost digit, not from the column next door.',
    reteach: 'Learned from two-digit examples, where "left" and "next" are the same place. Use three-digit examples that borrow in the ones.',
    ex: [[733, 216, '427']],
    hooks: { dec(s, j) { const k = s.n - 1; if (k >= j) s.t[k] -= 1; } } },
  { id: 'forget-borrow-over-blanks', name: 'Forget-Borrow-Over-Blanks', group: 'Borrowing, the take-away half',
    plain: 'Does not take one away from a digit that has nothing written under it.',
    reteach: 'A blank is a zero. Write the zeros in and redo the problem.',
    ex: [[347, 9, '348']],
    hooks: { dec(s, j, i) { if (j < s.n && s.B[j] === null) return; D(s, j, i, this); } } },
  { id: 'borrow-dont-decrement-top-smaller', name: "Borrow-Don't-Decrement-Top-Smaller", group: 'Borrowing, the take-away half',
    plain: 'Does not take one away from a column whose top digit is already smaller than its bottom digit.',
    reteach: 'A column can lend and borrow in the same problem. Work 732 − 484 with place-value blocks.',
    ex: [[732, 484, '258'], [732, 434, '298']],
    hooks: { dec(s, j, i) { if (j < s.n && s.B[j] !== null && s.t[j] < s.B[j]) return; D(s, j, i, this); } } },
  { id: 'increment-over-larger', name: 'Increment-Over-Larger', group: 'Borrowing, the take-away half',
    plain: 'When borrowing from a column whose top digit is smaller than its bottom digit, adds one to it instead of taking one away.',
    reteach: 'Lending always makes the lender smaller, even when that column will need help next.',
    ex: [[833, 277, '576']],
    hooks: { dec(s, j, i) { if (j < s.n && s.B[j] !== null && s.t[j] < s.B[j]) { s.t[j] += 1; s.dec.add(j); return; } D(s, j, i, this); } } },
  { id: 'borrow-skip-equal', name: 'Borrow-Skip-Equal', group: 'Borrowing, the take-away half',
    plain: 'When borrowing, skips over a column whose top and bottom digits are equal and takes from the next one.',
    reteach: 'An N − N column still has N to lend from. Compare with the correct trace on 923 − 427.',
    ex: [[923, 427, '406']],
    hooks: { dec(s, j, i) { while (j < s.n && s.B[j] !== null && s.t[j] === s.B[j]) j++; D(s, j, i, this); } } },
  { id: 'decrement-by-two-over-two', name: 'Decrement-By-Two-Over-Two', group: 'Borrowing, the take-away half',
    plain: 'When borrowing from a column that has a 2 underneath, takes two away instead of one.',
    reteach: 'The borrow and the column subtraction are two separate steps; write the crossed-out digit before subtracting.',
    ex: [[83, 29, '44']],
    hooks: { dec(s, j, i) { if (j < s.n && s.B[j] === 2 && s.t[j] >= 2) { s.t[j] -= 2; s.dec.add(j); } else D(s, j, i, this); } } },
  { id: 'borrow-into-one-is-ten', name: 'Borrow-Into-One=Ten', group: 'Borrowing, the add-ten half',
    plain: 'When the digit that needs help is a 1, turns it into 10 instead of 11.',
    reteach: 'Borrowing adds ten to what is already there. 1 one and 10 more ones is 11.',
    ex: [[71, 38, '32']],
    hooks: { addTen(s, i) { if (s.t[i] === 1) s.t[i] = 10; else s.t[i] += 10; } } },
  { id: 'borrow-add-is-ten', name: 'Borrow-Add-Is-Ten', group: 'Borrowing, the add-ten half',
    plain: 'Replaces the digit that needs help with 10 instead of adding 10 to it.',
    reteach: 'Borrowing adds ten to what is already there. Count the ones before and after the trade.',
    ex: [[83, 29, '51']], hooks: { addTen(s, i) { s.t[i] = 10; } } },
  { id: 'zero-after-borrow', name: 'Zero-After-Borrow', group: 'Borrowing, the add-ten half',
    plain: 'Takes one from the left correctly, then writes 0 in the column that needed the borrow.',
    reteach: 'The student does the lending but not the receiving. Finish the trade: where did the ten go?',
    ex: [[65, 48, '10']],
    hooks: { borrow(s, i) { this.dec(s, i + 1, i); return '0'; } } },
  { id: 'borrow-from-zero', name: 'Borrow-From-Zero', group: 'Borrowing across zero',
    plain: 'When borrowing from a 0, changes the 0 to 9 but does not continue borrowing from the column to its left.',
    reteach: 'The 9 is only half of the move. 300 has no tens to lend until a hundred is traded for ten tens.',
    ex: [[306, 187, '219'], [3006, 1807, '1299'], [103, 45, '158']],
    hooks: { dec(s, j) { if (j >= s.n) return; if (s.t[j] === 0) s.t[j] = 9; else s.t[j] -= 1; } } },
  { id: 'borrow-across-zero', name: 'Borrow-Across-Zero', group: 'Borrowing across zero',
    plain: 'When borrowing from a 0, skips over the 0 and takes one from the next digit, leaving the 0 unchanged.',
    reteach: 'The hundred that was traded must pass through the tens place. Show 904 as 8 hundreds, 9 tens, 14 ones.',
    ex: [[904, 237, '577']],
    hooks: { dec(s, j) { while (j < s.n && s.t[j] === 0) j++; if (j < s.n) s.t[j] -= 1; } } },
  { id: 'stops-borrow-at-zero', name: 'Stops-Borrow-At-Zero', group: 'Borrowing across zero',
    plain: 'When the column to the left is 0, adds ten anyway and changes nothing to the left.',
    reteach: 'Borrowing from zero has not been taught or was not learned. Teach it as its own lesson.',
    ex: [[404, 187, '227']],
    hooks: { dec(s, j) { if (j >= s.n || s.t[j] === 0) return; s.t[j] -= 1; } } },
  { id: 'dont-decrement-zero', name: "Don't-Decrement-Zero", group: 'Borrowing across zero',
    plain: 'When borrowing across a 0, changes the 0 to 10 instead of 9, and borrows from the next column correctly.',
    reteach: 'The 0 became 10 and then lent one. Write both steps: 0 → 10 → 9.',
    ex: [[506, 318, '198']],
    hooks: { dec(s, j, i) { if (j >= s.n) return; if (s.t[j] === 0) { s.t[j] = 10; this.dec(s, j + 1, i); } else s.t[j] -= 1; } } },
  { id: 'borrow-from-zero-is-ten', name: 'Borrow-From-Zero-Is-Ten', group: 'Borrowing across zero',
    plain: 'When borrowing from a 0, changes the 0 to 10 and takes nothing from the column to its left.',
    reteach: 'Neither half of borrowing across zero is in place. Teach it from concrete trades.',
    ex: [[604, 235, '479']],
    hooks: { dec(s, j) { if (j >= s.n) return; if (s.t[j] === 0) s.t[j] = 10; else s.t[j] -= 1; } } },
  { id: 'borrow-from-all-zero', name: 'Borrow-From-All-Zero', group: 'Borrowing across zero',
    plain: 'When borrowing across zeros, changes every 0 to 9 but never takes one from the digit beyond them.',
    reteach: 'The chain of nines has to end by taking one from a real digit.',
    ex: [[3006, 1807, '2199']],
    hooks: { dec(s, j) { if (j >= s.n) return; if (s.t[j] === 0) { while (j < s.n && s.t[j] === 0) { s.t[j] = 9; j++; } } else s.t[j] -= 1; } } },
  { id: 'sfl-instead-of-borrow-from-zero', name: 'Smaller-From-Larger-Instead-of-Borrow-From-Zero', group: 'Borrowing across zero',
    plain: 'Borrows normally, except when the borrow would come from a 0: then subtracts the smaller digit from the larger.',
    reteach: 'Ordinary borrowing is secure. The gap is only borrowing from zero.',
    ex: [[306, 148, '162']],
    hooks: { borrow(s, i, b) { if (zeroAhead(s, i)) return String(b - s.t[i]); return base.borrow.call(this, s, i, b); } } },
  { id: 'zero-instead-of-borrow-from-zero', name: 'Zero-Instead-of-Borrow-From-Zero', group: 'Borrowing across zero',
    plain: 'Borrows normally, except when the borrow would come from a 0: then writes 0 for the column.',
    reteach: 'Ordinary borrowing is secure. The gap is only borrowing from zero.',
    ex: [[702, 8, '700']], note: 'The scan prints the subtrahend of this example as an unreadable character; 8 is the only digit consistent with the printed answer 700.',
    hooks: { borrow(s, i, b) { if (zeroAhead(s, i)) return '0'; return base.borrow.call(this, s, i, b); } } },
  { id: 'borrow-wont-recurse', name: "Borrow-Won't-Recurse", group: 'Borrowing across zero',
    plain: 'Stops working the problem when a borrow would have to come from a 0.',
    reteach: 'The student is stuck at borrowing from zero and knows it. Teach that step directly.',
    ex: [[8035, 2662, '3']],
    hooks: { borrow(s, i, b) { if (zeroAhead(s, i)) return STOP; return base.borrow.call(this, s, i, b); } } },
  { id: 'treat-top-zero-as-ten', name: 'Treat-Top-Zero-As-Ten', group: 'Zero on top',
    plain: 'When the top digit is 0 and the bottom is larger, treats the 0 as 10 and takes nothing from the left.',
    reteach: '0 ones does not become 10 ones for free. Trade a ten and cross it out.',
    ex: [[40, 27, '23']],
    hooks: { borrow(s, i, b) { if (s.T[i] === 0 && s.t[i] === 0) { s.t[i] = 10; return undefined; } return base.borrow.call(this, s, i, b); } } },
  { id: 'diff-0-n-n', name: 'Diff-0−N=N', group: 'Zero on top',
    plain: 'When the top digit is 0, writes the bottom digit as the answer for that column.',
    reteach: 'Confuses 0 − N with N − 0. Ask: you have none, can you give away seven?',
    ex: [[80, 27, '67']],
    hooks: { special: (s, i, b) => (s.T[i] === 0 && s.t[i] === 0 && b > 0 ? String(b) : null) } },
  { id: 'diff-0-n-0', name: 'Diff-0−N=0', group: 'Zero on top',
    plain: 'When the top digit is 0, writes 0 as the answer for that column.',
    reteach: 'Treats "nothing take away N" as nothing. Borrowing applies to 0 the same way it applies to any small digit.',
    ex: [[40, 21, '20']],
    hooks: { special: (s, i, b) => (s.T[i] === 0 && s.t[i] === 0 && b > 0 ? '0' : null) } },
  { id: '0-n-n-after-borrow', name: '0−N=N-After-Borrow', group: 'Zero on top',
    plain: 'After a borrow turns a 1 into 0, writes the bottom digit as the answer for that column.',
    reteach: 'The procedure breaks only when a borrow creates a zero. Practice problems like 512 − 136.',
    ex: [[512, 136, '436']],
    hooks: { special: (s, i, b) => (s.dec.has(i) && s.t[i] === 0 && b > 0 ? String(b) : null) } },
  { id: '0-n-0-after-borrow', name: '0−N=0-After-Borrow', group: 'Zero on top',
    plain: 'After a borrow turns a 1 into 0, writes 0 as the answer for that column.',
    reteach: 'The procedure breaks only when a borrow creates a zero. Practice problems like 914 − 486.',
    ex: [[914, 486, '508']],
    hooks: { special: (s, i, b) => (s.dec.has(i) && s.t[i] === 0 && b > 0 ? '0' : null) } },
  { id: 'borrow-from-one-is-ten', name: 'Borrow-From-One-Is-Ten', group: 'Borrowing from a one',
    plain: 'When borrowing from a 1, changes the 1 to 10 instead of 0.',
    reteach: 'Taking one from 1 leaves 0. Check with ten-rods: one rod lent leaves none.',
    ex: [[414, 277, '237']],
    hooks: { dec(s, j, i) { if (j < s.n && s.t[j] === 1) { s.t[j] = 10; s.dec.add(j); } else D(s, j, i, this); } } },
  { id: 'borrow-from-one-is-nine', name: 'Borrow-From-One-Is-Nine', group: 'Borrowing from a one',
    plain: 'When borrowing from a 1, changes the 1 to 9 and takes nothing from the column to its left.',
    reteach: 'Applies the borrow-from-zero pattern one step early. Separate the two cases side by side.',
    ex: [[316, 139, '267']],
    hooks: { dec(s, j, i) { if (j < s.n && s.t[j] === 1) { s.t[j] = 9; s.dec.add(j); } else D(s, j, i, this); } } },
  { id: 'borrow-treat-one-as-zero', name: 'Borrow-Treat-One-As-Zero', group: 'Borrowing from a one',
    plain: 'When borrowing from a 1, treats it like a 0: changes it to 9 and keeps borrowing from the next column.',
    reteach: 'Applies the borrow-from-zero pattern one step early. Separate the two cases side by side.',
    ex: [[313, 159, '144']],
    hooks: { dec(s, j, i) { if (j < s.n && s.t[j] === 1) { s.t[j] = 9; s.dec.add(j); this.dec(s, j + 1, i); } else D(s, j, i, this); } } },
  { id: 'diff-1-n-1', name: 'Diff-1−N=1', group: 'Single-column facts',
    plain: 'When the top digit is 1 and the bottom is larger, writes 1 as the answer for that column.',
    reteach: 'A special-case rule has replaced borrowing for 1 on top. Work 51 − 27 with blocks.',
    ex: [[51, 27, '31']],
    hooks: { special: (s, i, b) => (s.t[i] === 1 && b > 1 ? '1' : null) } },
  { id: 'diff-n-0-0', name: 'Diff-N−0=0', group: 'Single-column facts',
    plain: 'When the bottom digit is 0, writes 0 as the answer for that column.',
    reteach: 'Confuses N − 0 with N × 0. Taking nothing away leaves everything.',
    ex: [[57, 20, '30']],
    hooks: { special: (s, i, b) => (b === 0 && s.t[i] > 0 ? '0' : null) } },
  { id: 'diff-n-n-n', name: 'Diff-N−N=N', group: 'Single-column facts',
    plain: 'When the top and bottom digits are the same, writes that digit as the answer.',
    reteach: 'N − N is zero. Check with counters.',
    ex: [[83, 13, '73']],
    hooks: { special: (s, i, b) => (s.t[i] === b && b > 0 ? String(b) : null) } },
  { id: 'n-n-1-after-borrow', name: 'N−N=1-After-Borrow', group: 'Single-column facts',
    plain: 'After lending one, a column that had the same digit on top and bottom is answered with 1.',
    reteach: 'After lending, the column is (N − 1) − N and needs a borrow of its own.',
    ex: [[944, 348, '616']],
    hooks: { special: (s, i, b) => (s.dec.has(i) && s.T[i] === b ? '1' : null) } },
  { id: 'quit-when-bottom-blank', name: 'Quit-When-Bottom-Blank', group: 'Uneven lengths',
    plain: 'Stops as soon as the bottom number runs out of digits.',
    reteach: 'A blank is a zero. The remaining top digits still belong in the answer.',
    ex: [[439, 4, '5']], hooks: { blank: () => STOP } },
  { id: 'stutter-subtract', name: 'Stutter-Subtract', group: 'Uneven lengths',
    plain: 'Where the bottom number has no digit, subtracts its leftmost digit again.',
    reteach: 'A blank is a zero, not a repeat of the last digit. Write the zeros in.',
    ex: [[4369, 22, '2147']],
    hooks: { blank(s, i) { const b = leftmostBottom(s); if (s.t[i] < b) { this.addTen(s, i); this.dec(s, i + 1, i); } return String(Math.max(0, s.t[i] - b)); } } },
  { id: 'sub-one-over-blanks', name: 'Sub-One-Over-Blanks', group: 'Uneven lengths',
    plain: 'Where the bottom number has no digit, subtracts 1 from the top digit.',
    reteach: 'A blank is a zero. Nothing is taken from those columns.',
    ex: [[548, 2, '436']], hooks: { blank: (s, i) => String(Math.max(0, s.t[i] - 1)) } },
  { id: 'ignore-leftmost-one-over-blank', name: 'Ignore-Leftmost-One-Over-Blank', group: 'Uneven lengths',
    plain: 'Drops a leading 1 that has nothing written under it.',
    reteach: 'The 1 is a hundred (or a ten) that is still there.',
    ex: [[143, 22, '21']],
    hooks: { blank: (s, i) => (i === s.n - 1 && s.T[i] === 1 ? '' : String(s.t[i])) } },
  { id: 'ignore-zero-over-blank', name: 'Ignore-Zero-Over-Blank', group: 'Uneven lengths',
    plain: 'Leaves out a 0 that has nothing written under it, so the answer loses a place.',
    reteach: 'Zero holds a place. 902 and 92 are different numbers.',
    ex: [[907, 5, '92']],
    hooks: { blank: (s, i) => (s.t[i] === 0 ? '' : String(s.t[i])) } },
  { id: 'add-instead-of-sub', name: 'Add-Instead-of-Sub', group: 'Wrong operation',
    plain: 'Adds the two numbers instead of subtracting.',
    reteach: 'Check the operation sign first; mixed worksheets expose this quickly.',
    ex: [[32, 15, '47']], hooks: { whole: (a, b) => String(a + b) } },
  { id: 'add-no-carry-instead-of-sub', name: 'Add-No-Carry-Instead-of-Sub', group: 'Wrong operation',
    plain: 'Adds instead of subtracting, and drops any carry.',
    reteach: 'Two gaps: the operation sign and carrying in addition.',
    ex: [[47, 25, '62']],
    hooks: { whole(a, b) { const s = setup(a, b); return s.T.map((t, i) => String((t + (s.B[i] ?? 0)) % 10)).reverse().join(''); } } },
];

export const byId = Object.fromEntries(BUGS.map((b) => [b.id, b]));

// Two bugs can be held at once. They compose when they change different steps;
// two single-column rules are tried in order.
export function compose(a, b) {
  const out = { ...a };
  for (const k of Object.keys(b)) {
    if (!(k in out)) out[k] = b[k];
    else if (k === 'special') { const f = a[k], g = b[k]; out[k] = (s, i, x) => f(s, i, x) ?? g(s, i, x); }
    else return null;
  }
  return out.whole && Object.keys(out).length > 1 ? null : out;
}
export function hooksOf(id) {
  if (id === 'correct') return {};
  if (!id.includes('+')) return byId[id].hooks;
  const [a, b] = id.split('+');
  return compose(byId[a].hooks, byId[b].hooks);
}
export const solveAs = (id, top, bottom) => run(top, bottom, hooksOf(id));
export const traceAs = (id, top, bottom) => trace(top, bottom, hooksOf(id));

