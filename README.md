<p align="center">
  <img src="worker/icon.svg" width="76" alt="CueScope">
</p>
<h1 align="center">CueScope</h1>
<p align="center"><strong>Snooker shot analysis and frame-win probabilities</strong><br>
From a live broadcast to a measured table, a choice of shots and a forecast for the frame.</p>
<p align="center">
  <a href="#download">Download</a> &nbsp;·&nbsp;
  <a href="#shot-analysis">Shot analysis</a> &nbsp;·&nbsp;
  <a href="#mathematical-model">Mathematical model</a> &nbsp;·&nbsp;
  <a href="docs/CueScope.pdf">Paper</a> &nbsp;·&nbsp;
  <a href="DESKTOP.md">User guide</a>
</p>

[![CueScope desktop showing Judd Trump 34–0 Kyren Wilson, a reconstructed table, a candidate pot and the visit forecast.](docs/dashboard.png)](docs/dashboard.png)

<p align="center"><sub>Shanghai Masters final · Judd Trump vs Kyren Wilson · Position 11 of 31 · Reconstructed from measured ball centres</sub></p>

## Download

**CueScope 1.0.0** runs locally. Each ZIP contains the application, desktop guide, English paper and third-party notices. The built-in replay and probability model work offline.

| Platform | Architecture | Package |
| :--- | :--- | :--- |
| **macOS 13+** | Apple silicon and Intel | [Download for Mac · 6.4 MiB](downloads/CueScope-Mac.zip?raw=true) |
| **Windows** | x64 | [Download for Windows · 3.4 MiB](downloads/CueScope-Windows.zip?raw=true) |
| **Linux** | x86-64 | [Download for Linux · 3.3 MiB](downloads/CueScope-Linux.zip?raw=true) |

[SHA-256 checksums](downloads/SHA256SUMS) · [Installation and permissions](DESKTOP.md#start-the-app) · [Build from source](DESKTOP.md#build-from-source)

Extract the ZIP and open CueScope. The native launcher uses an installed Chrome, Edge, Brave or Chromium browser for its app window. Other default browsers may open a tab. The Linux build was tested end to end. The macOS and Windows builds were cross-compiled and checked structurally. They have no verified publisher signature, and the macOS app has no Apple notarization.

## Shot analysis

**What changed if the score stayed 34–0?** Open the replay at position 11, select **Simulate**, then choose **Safety** on the map. Advance one position and select **Last shot**. Trump has handed the table to Wilson, with the cue ball tight to the baulk cushion.

<table>
<tr>
<th width="50%">Before the stroke · 04:04</th>
<th width="50%">After the handover · 04:35</th>
</tr>
<tr>
<td><img src="docs/safety-route.png" alt="Candidate safety showing predicted cue-ball and red-ball paths"></td>
<td><img src="docs/safety-leave.png" alt="Observed leave with the white on the baulk cushion"></td>
</tr>
<tr>
<td><img src="docs/safety-before.png" alt="Safety preview. 91.9 percent success across the selected route's perturbations"></td>
<td><img src="docs/safety-after.png" alt="Safety quality. 98.1 percent chance of no scoring reply"></td>
</tr>
<tr>
<td valign="top"><strong>91.9% proposed safety success.</strong> The model allows for aiming error, pace variation and a possible scoring reply.</td>
<td valign="top"><strong>98.1% observed leave quality.</strong> The nearest target is now 2.82 m away. Wilson's estimated chance of scoring immediately is 1.9%.</td>
</tr>
</table>

The simulated route is one possible choice. The second map records where the balls actually stopped. A pot is graded as an attack. A scoreless change of player is graded as a safety, including a missed pot. This convention describes the result of the stroke. The upcoming shot has its own decision model.

### Follow a match

1. **Choose an input.** Share a match window or import a local video or image. Keep the full table and scoreboard visible.
2. **Check the reconstruction.** The detector maps the four cushions to a 1,778 × 3,569 mm plane. It compares ball layouts across frames so a camera cut or small shake alone does not create a new shot.
3. **Inspect the forecast.** Compare the pot and safety paths, edit uncertain scores or targets, and export the ball coordinates, table image or replay predictions.

Local scoreboard recognition is tuned to the development broadcast. Use **Edit data** for an unfamiliar layout. Optional DeepSeek review is off by default. Enabling it can send cropped table, ball and scoreboard images to the provider. The desktop service holds the key in memory for the session. [Input and privacy controls](DESKTOP.md#optional-image-review)

## Mathematical model

At 34–0, Trump can have a modest chance of scoring immediately and still be favoured to win. A safety may preserve his lead and give him another visit later.

| Horizon | Event for Trump at position 11 | Estimate |
| :--- | :--- | ---: |
| Next stroke | Score on the upcoming shot | **38.90%** |
| Current visit | Lead by more than the opponent can score from the balls left | **6.90%** |
| Entire frame | Win after all subsequent visits and penalties | **74.02%** |

For a settled state $S$, let $a$ be the probability of attempting a pot and $p$ the conditional probability of making it. The three branches partition the next stroke. Each branch value measures the same player's eventual chance of winning.

$$
V(S) = ap\,V_{\mathrm{pot}} + a(1-p)\,V_{\mathrm{miss}} + (1-a)\,V_{\mathrm{safety}}.
$$

- **Pot geometry.** A ghost-ball construction determines the required contact point. Cue travel, object-ball distance, cut angle, cushion clearance and intervening balls affect the conditional pot estimate.
- **Safety search.** The model samples 31 contact directions per legal target. It considers one-cushion escapes when direct contact is blocked, then tests shortlisted shots at five aim offsets and three pace settings.
- **Frame simulation.** Each path updates the score, legal target, striker and visit state. The opening stroke uses measured geometry. Later opportunities use a stochastic transition model. For $w$ left-side wins across $N=5{,}000$ paths, the displayed estimate is $(w+0.5)/(N+1)$. Fair decimal odds are the reciprocal of that estimate.

The last-shot grade is computed from the resulting table and displayed separately. Feeding that grade back into the forecast would count the same opportunity twice.

## Paper

<table>
<tr>
<td width="24%"><a href="docs/CueScope.pdf"><img src="docs/paper-cover.png" alt="Cover of the CueScope mathematical paper"></a></td>
<td valign="top">

**[From Broadcast Images to Frame-Win Probabilities in Snooker](docs/CueScope.pdf)**  
Shaogeng Sun · December 2026 · 23 pages

The paper derives the projection, collision model, conditional scoring probabilities, visit-score distribution and frame-value recursion. It follows one position from measured coordinates to a numerical forecast, then reports the full 31-position sequence.

[Read PDF](docs/CueScope.pdf) · [Download PDF](docs/CueScope.pdf?raw=true) · [LaTeX source](docs/latex/CueScope.tex) · [Citation](CITATION.cff)

</td>
</tr>
</table>

## Reproduce the results

At position 11, a separate finite sum gives **7.167 expected points** for the remaining visit. The 5,000-path simulation gives **7.156**. They differ by about 0.011 points under the same assumptions.

| Position 11 | Finite sum | Monte Carlo |
| :--- | ---: | ---: |
| Mean future points | 7.167 | 7.156 |
| Score at least 20 | 13.125% | 13.200% |
| Go clear this visit | 6.869% | 6.900% |

[Shot ledger](docs/positions.csv) · [Full simulation records](docs/positions.json) · [Exact visit check](docs/visit-check.csv) · [Data dictionary](docs/REPRODUCIBILITY.md)

> **Evidence and limits**  
> The 31 positions come from one development frame. The coefficients are provisional. The checks establish numerical agreement on saved observations. Independent matches are still needed to assess calibration. The displayed odds come from the model alone.

<details>
<summary><strong>Run the application, tests and numerical checks</strong></summary>

Use Go 1.23 or later to launch the desktop application from the repository root.

```sh
go run .
```

The numerical tests use Node.js 24. They need no service credentials.

```sh
go test ./...
npm test
node scripts/reproduce.mjs --check
node scripts/visit-check.mjs --check
```

The standalone LaTeX source embeds all tables and diagrams. Compile it twice with XeLaTeX for internal links.

```sh
cd docs/latex
xelatex -halt-on-error CueScope.tex
xelatex -halt-on-error CueScope.tex
```

</details>

<p align="center"><sub>Developed by Shaogeng Sun · <a href="DESKTOP.md">Desktop guide</a> · <a href="docs/REPRODUCIBILITY.md">Research notes</a> · <a href="worker/fonts">Font licenses</a></sub></p>
