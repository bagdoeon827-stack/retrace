# Simulation study (seed 20261221)

> Every student below is simulated. These numbers test the diagnoser against known ground truth. They are not classroom results.

## Full system

| Simulated student | n | Correct label | Right bug + a spurious second | Abstained | Called "no bug" | Other label (of which near-equivalent) | Mean problems |
|---|---|---|---|---|---|---|---|
| One bug, slip rate 0 | 1290 | 100% | 0% | 0% | 0% | 0% (0%) | 5.28 |
| One bug, slip rate 0.05 | 1290 | 99.8% | 0.1% | 0.1% | 0% | 0% (0%) | 5.43 |
| One bug, slip rate 0.1 | 1290 | 99.5% | 0% | 0.4% | 0% | 0.1% (0%) | 5.74 |
| One bug, slip rate 0.2 | 1290 | 94% | 0.1% | 5.8% | 0% | 0.1% (0%) | 6.71 |
| No bug, slip rate 0 | 300 | 100% | 0% | 0% | 0% | 0% (0%) | 7 |
| No bug, slip rate 0.05 | 300 | 100% | 0% | 0% | 0% | 0% (0%) | 7.4 |
| No bug, slip rate 0.1 | 300 | 98.7% | 0% | 1.3% | 0% | 0% (0%) | 7.83 |
| No bug, slip rate 0.2 | 300 | 91.7% | 0% | 8.3% | 0% | 0% (0%) | 8.87 |
| One bug used on 80% of problems, slip 0.05 | 1290 | 98.1% | 0.1% | 0.7% | 1% | 0.1% (0%) | 6.08 |
| One bug used on 60% of problems, slip 0.05 | 1290 | 89.8% | 0.1% | 3.5% | 6.6% | 0.1% (0%) | 7.26 |
| Two bugs at once, slip 0.05 | 300 | 88% (+5% one of the two) | n/a | 5.3% | 0% | 1.7% (0%) | 5.96 |
| Bug missing from the library, slip 0.05 (a correct label is impossible) | 430 | 0% | 0% | 57.9% | 9.3% | 32.8% (9.3%) | 8.89 |
| Random answers (a correct label is impossible) | 300 | 0% | 0% | 100% | 0% | 0% (0%) | 4.09 |

## The coverage check is a trade-off

Tolerance = largest share of wrong answers a label may leave unexplained before Retrace declines to name a bug (1 = check off).

| Tolerance | Known bug, slip 0.1: correct label | Known bug, slip 0.2: correct label | Unknown bug: wrong label | Unknown bug: abstained | Unknown bug: called "no bug" |
|---|---|---|---|---|---|
| 0.2 | 94.1% | 78.1% | 27% | 64% | 9% |
| 0.34 | 99.8% | 91.9% | 34.9% | 56.1% | 9% |
| 0.5 | 99.7% | 97.7% | 41% | 49.7% | 9.3% |
| 1 | 99.8% | 98% | 44.8% | 45.9% | 9.3% |

## Top-1 accuracy after k problems, slip rate 0.05, same Bayesian reader

| k | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12 | 15 |
|---|---|---|---|---|---|---|---|---|---|---|
| adaptive | 55% | 86.9% | 96.7% | 97.6% | 99.8% | 100% | 100% | 100% | 100% | 100% |
| designed | 55.6% | 74.5% | 86.4% | 94.3% | 99.1% | 99.1% | 99.3% | 99.6% | 99.6% | 99.8% |
| random | 25.8% | 38.6% | 47.4% | 54.2% | 60.1% | 63.2% | 70.6% | 75.5% | 78.4% | 82.7% |

## What a score alone says

On the 15-problem designed worksheet, the 43 bugs produce only 11 distinct scores; the most common score is shared by 16 different bugs.
