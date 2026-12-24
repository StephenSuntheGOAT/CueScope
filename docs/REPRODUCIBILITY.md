# Reproducing the CueScope paper

The [paper](CueScope.pdf) describes a model for one frame of snooker. One row is one accepted stationary position. A position can be missing when a cut, occlusion or delayed score hides a stroke. The complete input for the numerical study is in [replay.js](../worker/replay.js). A [second file](../worker/audit.js) stores historical visual reviews. The live detector and simulator do not read the review results.

## Run the numerical study

Use Node.js 24 from the root of the repository. No package installation or API key is needed.

```sh
node scripts/reproduce.mjs --check
```

This reconstructs each position in order and compares every stored field in [positions.csv](positions.csv) and [positions.json](positions.json) with its recalculated value. The tolerance for non-integer floating point quantities is $10^{-9}$. Remove `--check` to regenerate both files in a working copy. The default run writes files, so keep a copy of the originals for comparisons.

The exporter attaches counters to a local copy of the forecast function, then runs the unmodified function separately. It asserts equality of the two results for each position. It also checks visit means, the tail probability at 20 points, the frame estimate, both shot-quality formulas and the safety factorisation. Changing the simulator source can require updating where those counters attach.

## Independent visit calculation

Run `node scripts/visit-check.mjs --check` after the first check. See [visit-check.csv](visit-check.csv) and [the independent calculation](../scripts/visit-check.mjs). This program uses the saved geometry summaries but neither calls the simulator nor draws random numbers. With a known starting phase, the red count and target after a fixed number of consecutive pots do not depend on which colours were selected.

Carry a vector of probability masses indexed by the running score. Each step deposits the probability of stopping at that score into a histogram. The remaining mass passes to the next vector, shifted by the points per possible pot and weighted by the conditional colour probabilities. On the final black, deposit both the success and failure masses directly in the final histogram. A lead already larger than the opponent's ceiling remains clear as the visit continues, so the last score of the visit suffices to count the clear event here.

| Position 11 | Finite sum | 5,000 paths |
| --- | ---: | ---: |
| Mean future points | 7.16723 | 7.15620 |
| At least 20 points | 13.125% | 13.200% |
| Go clear | 6.869% | 6.900% |

The finite sum is exact up to floating point error for the simplified first-visit model and the supplied states. It does not solve the frame recursively or test whether the underlying assumptions hold for new footage.

## Follow a single observation

Select position 11 in the desktop replay or read array element 10 of `positions.json`. The score is 34–0, with Trump to play a red. The score history implies 10 reds and the overhead map contains nine detected reds. The program never places a guessed ball on the cloth.

| Event or quantity | Value | Source |
| --- | ---: | --- |
| Choose an attack | 60.37% | Policy after score and missing-red corrections |
| Pot given an attack | 64.43% | Conditional on attempting the shot |
| Score on this stroke | 38.90% | Product of the first two unrounded values |
| Score again after a pot | 79.85% | Good and poor position mixture |
| Score on both upcoming strokes | 31.06% | Next score times conditional continuation |
| Previous blue, attack quality | 34.98 / 100 | Mean of the one-pot and two-pot probabilities |
| Best proposed safety succeeds | 91.90% | Legal execution and no scoring reply |
| Future points in this visit | 7.1562 | 35,781 points across 5,000 paths |
| Score at least 20 this visit | 13.20% | 660 paths |
| Go clear during this visit | 6.90% | 345 paths |
| Win the frame, Trump | 74.02% | $(3701+0.5)/(5000+1)$ |
| Win the frame, Wilson | 25.98% | Complement of the left player's probability |

The proposed safety at position 11 and the completed safety at position 12 answer different questions. A proposal allows for execution error before the stroke. After a scoreless handover, the quality rating uses the actual leave. At position 12 the model estimates that Wilson will score with probability 0.019434. The preceding safety is therefore rated 98.06%.

## Data dictionary

All probabilities in the machine-readable files are fractions. Coordinates in `pos` are millimetres. The origin is the far left corner of the cloth when viewed from the broadcast camera. The physical rectangle is 1,778 × 3,569 mm.

| CSV fields | Interpretation |
| --- | --- |
| `id`, `time_s` | One-based position number and video time in seconds |
| `left`, `right`, `turn`, `on` | Frame points, current side and legal target |
| `reds`, `seen_reds` | Inferred count and observed count |
| `previous`, `quality_0_1` | Outcome label and grade for the completed stroke |
| `congestion` | Initial crowding statistic |
| `attack`, `pot_if_attack` | Attempt probability and conditional conversion |
| `score`, `continue` | Unconditional next score and conditional second score |
| `expected_points`, `p20` | Expected additional visit points and probability of at least 20 |
| `go_clear` | Starting player's visit includes a clear lead or a winning final black |
| `p_left`, `p_right` | Smoothed frame win probabilities |
| `odds_left`, `odds_right` | Reciprocal probabilities without a bookmaker margin |
| `lo`, `hi` | Envelope of three runs from the left player's perspective |
| `safety_success`, `error`, `reply` | Proposed safety success, execution error and reply scoring given a legal leave |
| `force_attack`, `force_safety` | Frame win probability from the striker's perspective when forcing only the first action |
| `q10`, `q50`, `q90` | Empirical visit score quantiles using nearest ranks |

An empty field means the quantity is undefined or the corresponding comparison was unavailable. The JSON file adds the shot geometry, safety paths, colour weights, visit histograms, raw counts and scenario runs. The app's own CSV has a smaller set of fields. Its replay timestamps retain fractional seconds.

## Implementation map

| Part of the paper | Source |
| --- | --- |
| Table location and colour detection | [vision.js](../worker/vision.js), [broadcast.js](../worker/broadcast.js) |
| Shot boundaries and legal ball | [rally.js](../worker/rally.js), [live.js](../worker/live.js) |
| Pot routes and obstruction | [rally.js](../worker/rally.js), [forecast.js](../worker/forecast.js) |
| Safety trials, simulation, shot ratings | [forecast.js](../worker/forecast.js) |
| Replay navigation and export | [dashboard.js](../worker/dashboard.js), [review.js](../worker/review.js) |
| Calculation and consistency checks | [reproduce.mjs](../scripts/reproduce.mjs) |

## Scope of the evidence

The positions are consecutive observations from a development frame. Out of 30 observable transitions, 26 are scoring strokes and four are scoreless changes of turn. The last position has no recorded successor. The next-score Brier loss is 0.067433, compared with 0.115556 for a constant equal to the sample scoring rate. Both were computed on data used during development. There is only one underlying frame outcome, so these results cannot establish calibration of the frame win probability.

The original video and broadcast stills are excluded. This test begins with the saved observations. It does not re-run historical remote readings or establish end-to-end latency. To inspect the detector on a different source, import your own media and compare the detected table map with the source picture.

