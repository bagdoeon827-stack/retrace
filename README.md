# Retrace

**Find the rule behind the wrong answers.**

A child who writes `306 − 187 = 219` is not being careless. They are following a rule that is almost right: when they borrow from a zero they turn it into 9 and stop. They will write `103 − 45 = 158` for the same reason, tomorrow and next week, until someone sees the rule.

Retrace is a small web app for teachers. It asks a student a handful of subtraction problems, picks each one based on the last answer, and names the faulty procedure, or says plainly that it can't.

- Live demo: https://bagdoeon827-stack.github.io/retrace/
- Demo video (2.5 minutes): https://bagdoeon827-stack.github.io/retrace/demo.mp4
- No install, no account, no server. It runs in one browser tab and sends nothing anywhere.

![A diagnosis: the rule, the evidence, and the rule retraced on squared paper](docs/report.png)

## The problem

A score says how many answers were wrong. It doesn't say why, and "why" is what a teacher needs to re-teach.

Research from the late 1970s showed that many wrong answers in column subtraction are not random. Brown and Burton (1978) and Brown and VanLehn (1980) modelled them as *bugs*: small, precise changes to the correct procedure that reproduce a student's answers digit for digit. Their database held 89 such bugs for subtraction alone. That work mostly stayed in research labs.

It matters now. In the 2024 NAEP mathematics assessment, 24% of U.S. fourth-graders scored below the Basic level. Fluent multi-digit subtraction with the standard algorithm is a grade 4 expectation (Common Core 4.NBT.B.4), and everything after it is built on it.

A score cannot tell these students apart. On a 15-problem worksheet designed to separate bugs, the 43 bugs in Retrace produce only 11 different scores, and 16 different bugs share the most common one.

## What Retrace does

1. **Asks few problems, chosen well.** Before any answer, 44 procedures are possible: the correct one and 43 bugs. Retrace picks the problem whose answer will tell the remaining ones apart best (expected information gain), records what the student wrote, and repeats. Most sessions take 5 to 8 problems.
2. **Names the rule and shows its work.** The report gives the rule in plain words, the evidence table, and the rule retraced on squared paper next to the correct working, so the teacher sees exactly where the two part ways.
3. **Makes a prediction you can test.** "If this is right, the student will write 91 for 100 − 19." Give the student the problem. If the prediction fails, Retrace takes that into account.
4. **Tries to break its own diagnosis.** Before it accepts one bug it checks "this bug plus another" and asks at least one problem where the diagnosis commits to a specific wrong answer.
5. **Declines when it should.** If the best label leaves too many wrong answers unexplained, Retrace says so instead of naming it. It only says "no bug" after probing all 13 situations on its checklist (borrowing from zero, a blank under a leading 1, and so on).
6. **Turns the diagnosis into teaching.** Each bug has a short re-teaching note and practice problems that the bug gets wrong.

There is also a **worksheet mode** (type in answers you already have) and a **bug library** where you can enter any problem and see what all 43 bugs would answer.

## How it works

- `src/engine.js` writes column subtraction as an explicit procedure with named steps. Each of the 43 bugs overrides one or two steps. Every bug is checked against the worked example printed for it in Appendix 2 of Brown and VanLehn (1980).
- `src/diagnose.js` holds a probability for each procedure and updates it with Bayes' rule after every answer. The likelihood allows for slips (a wrong digit) and for bugs that are used inconsistently, which the research also describes. It adds two-bug hypotheses when no single bug fits.
- `src/app.js` is the interface. No framework, no build step, no network calls. Fonts are self-hosted.
- There is no language model in the loop. Every diagnosis is a runnable procedure, so it can be checked.

## Evidence

**All numbers below come from simulated students**: procedures run by code, with noise added. They test the method against known ground truth. They are not classroom results. No child has used Retrace yet.

Reproduce them with `npm run sim` (seed 20261221, about a minute).

### Which problems you ask matters more than how many

Same Bayesian reader, three ways of choosing problems, 1290 simulated students per row, 5% slips. The figure is how often the true bug is ranked first.

| Problems chosen by | after 3 | after 5 | after 15 |
|---|---|---|---|
| Retrace (adaptive) | 96.7% | 99.8% | 100% |
| A fixed worksheet built to separate bugs | 86.4% | 99.1% | 99.8% |
| Random draw from the problem bank | 47.4% | 60.1% | 82.7% |

### The whole system

Retrace chooses the problems, decides when to stop, and names a rule or declines.

| Simulated student | Students | Named correctly | Declined to name | Said "no bug" | Named wrongly | Problems asked |
|---|---|---|---|---|---|---|
| One bug, never slips | 1290 | 100% | 0% | 0% | 0% | 5.28 |
| One bug, slips on 5% of answers | 1290 | 99.8% | 0.1% | 0% | 0.1% | 5.43 |
| One bug, slips on 10% | 1290 | 99.5% | 0.4% | 0% | 0.1% | 5.74 |
| One bug, slips on 20% | 1290 | 94% | 5.8% | 0% | 0.2% | 6.71 |
| No bug, slips on 5% | 300 | 100% | 0% | 0% | 0% | 7.4 |
| No bug, slips on 20% | 300 | 91.7% | 8.3% | 0% | 0% | 8.87 |
| One bug, used on only 80% of problems | 1290 | 98.1% | 0.7% | 1% | 0.2% | 6.08 |
| One bug, used on only 60% of problems | 1290 | 89.8% | 3.5% | 6.6% | 0.2% | 7.26 |
| Two bugs at once | 300 | 88% (+5% one of the two) | 5.3% | 0% | 1.7% | 5.96 |
| A bug that is not in the library | 430 | 0% | 57.9% | 9.3% | 32.8% | 8.89 |
| Random answers | 300 | 0% | 100% | 0% | 0% | 4.09 |

For a student with no bug, "named correctly" means Retrace said no bug. For the last two rows no correct name exists, so declining is the right outcome.

### Where it fails

- **A bug outside the library.** Retrace implements 43 of the 89 bugs in the 1980 database. When the simulated student's bug was removed from the library, Retrace declined 57.9% of the time, named a wrong rule 32.8% of the time, and said "no bug" 9.3% of the time. This is the main weakness. It is why every diagnosis ships with a testable prediction, and why growing the library is the first item on the roadmap.
- **Bugs that come and go.** Brown and VanLehn describe students switching between related bugs within days. A simulated student who used their bug on only 60% of problems was told "no bug" 6.6% of the time. A diagnosis is a snapshot.
- **The slip model is simple.** Simulated slips change one digit. Real slips may not.
- **Answers only.** Retrace sees the final answer, not the crossings-out.
- **One algorithm.** Only the borrowing (decomposition) method is modelled.

### Strictness is a choice

Retrace declines to name a rule that leaves too many wrong answers unexplained. Tightening the check catches more unknown bugs and gives up on more noisy students.

| Unexplained errors allowed | Known bug, 10% slips: named | Known bug, 20% slips: named | Unknown bug: named wrongly |
|---|---|---|---|
| 20% | 94.1% | 78.1% | 27% |
| one third (default) | 99.8% | 91.9% | 34.9% |
| 50% | 99.7% | 97.7% | 41% |
| any number (check off) | 99.8% | 98% | 44.8% |

## Roadmap

1. **Classroom pilot.** Two or three grade 3 to 4 classes. Each student does a Retrace session; a teacher who has not seen the result interviews the student on three problems and writes down the procedure they see. Measures: agreement between Retrace and the teacher, how often the prediction check holds on new problems, minutes per student, and how often Retrace declines.
2. **Finish the library.** Implement the remaining catalogued subtraction bugs, then re-run the unknown-bug test.
3. **Does it help?** Compare re-teaching guided by a Retrace report with re-teaching guided by a score, on a delayed post-test.
4. **More procedures.** The same engine fits any written algorithm with documented bugs: multi-digit addition, multiplication, fraction arithmetic.
5. **Paper in, not typing.** Read a photographed worksheet on the device.

## Run it

```
git clone https://github.com/bagdoeon827-stack/retrace && cd retrace
npm test          # 317 checks, no dependencies
npm run sim       # regenerates results/
python3 -m http.server 8000   # then open http://localhost:8000
```

Node 20 or later. There is nothing to install.

## Tests

`npm test` checks, among other things, that the correct procedure equals arithmetic for every problem up to 9,999; that each bug reproduces its published example; that every pair of procedures can be told apart by some problem in the bank; that each bug is identified from a noiseless student; and that a student answering at random is never given a confident label.

Two notes on the source scan: the header line of the Borrow-No-Decrement entry is lost to OCR (its description and example are intact), and the subtrahend of the Zero-Instead-of-Borrow-From-Zero example is unreadable (8 is the only digit consistent with the printed answer). Both are flagged in `src/engine.js`.

## Sources

- Brown, J. S., & VanLehn, K. (1980). Repair theory: A generative theory of bugs in procedural skills. *Cognitive Science, 4*(4), 379–426. https://doi.org/10.1207/s15516709cog0404_3
- Brown, J. S., & Burton, R. R. (1978). Diagnostic models for procedural bugs in basic mathematical skills. *Cognitive Science, 2*(2), 155–192. https://doi.org/10.1207/s15516709cog0202_4
- National Center for Education Statistics (2025). NAEP 2024 Mathematics, grades 4 and 8. https://www.nationsreportcard.gov/reports/mathematics/2024/g4_8/
- Common Core State Standards for Mathematics, 4.NBT.B.4. https://www.thecorestandards.org/Math/Content/4/NBT/

## How it was built

Retrace was built with an AI coding agent. The bug definitions were checked against the source paper, and the test suite and simulation in this repository are how the behaviour was verified.

## License

Code: MIT. Fonts: Atkinson Hyperlegible and Patrick Hand, SIL Open Font License 1.1 (see `assets/fonts/`).
