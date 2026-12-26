# Dungeon Loot & Treasure Escape (`Dungeon Custom Player`)

[![Stack](https://img.shields.io/badge/Stack-HTML5%20%C2%B7%20CSS3%20%C2%B7%20Vanilla%20JS-d4a64a?style=flat-square)](https://github.com/ashmityadav102005-cpu/dungeon-loot-escape-new)
[![Dependencies](https://img.shields.io/badge/Dependencies-Zero%20Runtime-2ea06c?style=flat-square)](https://github.com/ashmityadav102005-cpu/dungeon-loot-escape-new)
[![Algorithms](https://img.shields.io/badge/Algorithms-Greedy%20%C2%B7%20Mixed%20DP%20%C2%B7%20BFS%20%C2%B7%20Held--Karp-4ca3b3?style=flat-square)](https://github.com/ashmityadav102005-cpu/dungeon-loot-escape-new)
[![Tests](https://img.shields.io/badge/Tests-19%20Passing%20(Node.js)-2ea06c?style=flat-square)](tests/run-tests.js)

An interactive, player-friendly **Fantasy RPG Dungeon Crawler** powered underneath by a **Design & Analysis of Algorithms (DAA)** optimization engine. Explore dark stone vaults, pack whole relics or 25%/50%/75% scoops of rare treasures within strict backpack capacity and move budgets, groove to a custom-mastered looping boom-bap soundtrack, and inspect the underlying **Greedy**, **Mixed 0/1 + Fractional Dynamic Programming**, **BFS Shortest-Path**, and **Held-Karp Bitmask TSP** solvers in an optional **Behind the Game** academic lab.

**Repository:** [https://github.com/ashmityadav102005-cpu/dungeon-loot-escape-new](https://github.com/ashmityadav102005-cpu/dungeon-loot-escape-new)

---

## Table of Contents

- [Overview & Problem Statement](#overview--problem-statement)
- [Project Objectives](#project-objectives)
- [Key Features & Gameplay Mechanics](#key-features--gameplay-mechanics)
- [Soundtrack & Audio Architecture](#soundtrack--audio-architecture)
- [Levels Overview](#levels-overview)
- [Algorithms Implemented](#algorithms-implemented)
  - [1. Greedy Strategy (`greedy.js`)](#1-greedy-strategy-greedyjs)
  - [2. Mixed 0/1 & Fractional Dynamic Programming (`dp.js`)](#2-mixed-01--fractional-dynamic-programming-dpjs)
  - [3. Grid Navigation, BFS & Held-Karp Route Planning (`dp.js` & `grid.js`)](#3-grid-navigation-bfs--held-karp-route-planning-dpjs--gridjs)
  - [4. Complexity Summary](#4-complexity-summary)
- [Technology Stack](#technology-stack)
- [Screenshots](#screenshots)
- [Project Structure](#project-structure)
- [Installation & Local Execution](#installation--local-execution)
- [Running Automated Tests](#running-automated-tests)
- [Learning Outcomes](#learning-outcomes)
- [Future Improvements](#future-improvements)
- [Team & Acknowledgements](#team--acknowledgements)

---

## Overview & Problem Statement

Classical Knapsack tutorials typically present **Fractional Knapsack** (solved optimally by Greedy) and **0/1 Knapsack** (solved optimally by Dynamic Programming) as isolated textbook exercises on flat arrays. In real spatial or resource-constrained decision systems, however, optimization problems often combine:

1. **Mixed item constraints**: Both indivisible (`WHOLE`, 0/1) relics and portionable (`DIVISIBLE`, fractional) treasures exist in the same vault.
2. **Spatial routing constraints**: Chests sit on a 2D walled grid where reaching each chest and escaping to the exit portal consumes moves from a finite budget (`maxMoves`).

If a solver relies solely on value-to-weight density—or even unconstrained Dynamic Programming—without checking grid reachability and shortest-tour feasibility, it either falls into **Greedy capacity traps** or picks **route-infeasible combinations** that leave the explorer stranded before reaching the exit.

**Dungeon Loot & Treasure Escape** solves this **Route-Constrained Mixed Knapsack Problem** silently behind an accessible, zero-jargon dungeon adventure (`Home`, `Play`, `Levels`, `Rewards`), while exposing the exact solver internals inside an optional **Behind the Game** academic section.

---

## Project Objectives

- Deliver an intuitive, beginner-friendly treasure-hunting game playable immediately with zero prior knowledge of algorithms.
- Keep technical DAA explanations cleanly separated inside the optional **Behind the Game** view (`lab.js`, `analytics.js`), while running the real Greedy, Mixed DP, BFS, and Held-Karp solvers silently on every level.
- Maintain strict modular separation between game state ([`grid.js`](grid.js)), solvers ([`greedy.js`](greedy.js), [`dp.js`](dp.js)), level schemas ([`levels.js`](levels.js)), audio ([`music.js`](music.js), [`sfx.js`](sfx.js)), persistence ([`storage.js`](storage.js)), and UI controllers ([`ui.js`](ui.js), [`lab.js`](lab.js), [`analytics.js`](analytics.js)).
- Enforce mathematical and algorithmic rigor:
  - Handle floating-point weights/capacities and mixed `WHOLE` + `DIVISIBLE` items accurately without backtracking drift.
  - Prevent silent bypassing of route feasibility on larger chest sets (`k > 14`), scaling exact Held-Karp bitmask DP up to `k <= 16` and using bounded Branch-and-Bound—or explicitly reporting `UNSUPPORTED_SCALE`—on larger constrained instances.
  - Distinguish theoretical asymptotic complexity from empirical batched `performance.now()` browser timings.

---

## Key Features & Gameplay Mechanics

### 1. Player-First Home Screen & Onboarding (`Home` View)
- **Adventure Entry Hub**: Clear **Play Game**, **How to Play**, **Choose Level**, and **Rewards** actions paired with level completion progress (`0 / 4 Completed`), a 4-step visual adventure guide, and an optional link to **Behind the Game**.
- **Interactive Beginner Tutorial (`#tutorialOverlay`)**: A skippable 4-step visual walkthrough (*Explore the Dungeon*, *Two Types of Treasure*, *Check Your Bag & Moves*, *Escape Through the Portal*) shown automatically on a player's first run and reopened anytime via **Help** or **How to Play**.

### 2. Dungeon Gameplay & Satchel HUD (`Play` View)
- **Custom Adventurer Portrait & Fallback**: Displays `player.jpg` inside an ornate gold-rimmed token and HUD medallion, gracefully falling back to an inline SVG explorer (`#i-player`) if unavailable.
- **Multi-Input Movement**: Explore using **Arrow Keys**, **WASD**, **adjacent tile clicks**, or the responsive **Touch Directional Pad** (auto-displayed on small screens or forced on desktop in Settings).
- **Safe Confirmation & Collision Feedback**: Bumping stone walls triggers shake feedback and audio without wasting moves; clicking **Restart** when progress would be lost prompts `#confirmRestartOverlay` first.
- **Simple Treasure Discovery & 3-Option Scoop Cards (`#chestOverlay`)**:
  - **Whole Relics (`WHOLE`)**: Indivisible treasures taken completely (`Take Full`) or left behind (`Skip Chest`), showing fit status and remaining bag space beforehand.
  - **Scoopable Loot (`DIVISIBLE`)**: Presents **three clean choice cards only — `25% Scoop`, `50% Scoop`, and `75% Scoop`** (no manual sliders or custom percent inputs inside chests), each previewing exact bag weight added, score earned, and remaining backpack room. Leftover chest fractions remain on the map for follow-up pickups.
- **Win / Lose Conditions**:
  - **Victory (`WON`)**: Reach the glowing green Exit Portal (`9`) with `>= 0` moves left to bank your score, unlock badges, and see a quick comparison against **Quick Treasure Hunt** (Greedy) and **Smart Treasure Hunt** (DP).
  - **Defeat (`LOST`)**: Running out of moves before reaching the exit seals the loot in the vault (`0` banked escape score).

### 3. Level Selection (`Levels` View)
- **"Choose Your Dungeon" Vault Map**: Displays each level's realm subtitle, player difficulty (`Easy`, `Medium`, `Challenging`, `Expert`), description, treasure count, bag limit, move budget, personal best vs. top score, and status badge (`Top Haul!`, `Completed`, or `New`).

### 4. Adventurer Rewards (`Rewards` View)
- **8 Unlockable Badges**: Evaluated from real gameplay milestones and persisted locally via `localStorage` (`dungeon_loot_rpg_v2`, with in-memory fallback): `First Escape`, `Master Loot Collector`, `Perfect Escape`, `Smart Strategist`, `Swift Explorer`, `Treasure Hunter`, `Grand Vault Champion`, and `Curious Explorer`.

### 5. Optional DAA Explorer (`Behind the Game` View)
- Separates formal CS tooling into four inspectable sub-tabs runnable across any vault or user-built **Custom Sandbox** (toggling **Find Your Route + Bag Limit** vs. **Bag Limit Only**):
  - **Quick vs Smart Comparison**: Side-by-side results comparing Greedy and DP on identical inputs with custom SVG bar comparison charts and natural-language explanations.
  - **Quick Hunt (Greedy) Steps**: Value-to-weight sorted table with `Prev / Play / Pause / Next / Reset` step playback and per-item decision reasoning.
  - **Smart Hunt (DP Table)**: Clickable `(n+1) x (W+1)` DP matrix highlighting the active cell, inclusion/exclusion dependencies, backtracking selections, fractional sweeps (`x = 0..W`), and Held-Karp feasible tours.
  - **Speed & Benchmarks**: Executes `5` JIT warm-up runs followed by `25` batched `performance.now()` samples to report median and min–max timing across Greedy, BFS + Held-Karp Route Planning, and Mixed DP alongside SVG comparison charts.

---

## Soundtrack & Audio Architecture

Dungeon Loot & Treasure Escape pairs a moody background loop with distinct procedural gameplay sound effects:

- **Boom-Bap Background Soundtrack (`music.js` + `music/`)**:
  - Uses `music/dungeon-theme.ogg` (`~178 kbps` Vorbis, primary for gapless `<audio loop>` playback) and `music/dungeon-theme.mp3` (`~192 kbps` MP3 fallback), mastered at `132.09s` (`~2m 12s`) from CC0-1.0 public-domain instrumental source `last-call-in-c-minor` ([`btahir/open-lofi`](https://github.com/btahir/open-lofi)).
  - **Zero Vocals & Seamless Looping**: Circularly crossfaded across beat/bar boundaries and leveled (`-14.9 LUFS`, `1.7 LU` range) to eliminate abrupt spikes or gaps, with warm low-end presence (`+3.5 dB` shelf around `95 Hz`) and subtle vintage roll-off + mid pocket (`-2.2 dB @ 1.6 kHz`) so drums and bass keep their punch at low volume while SFX remain clear.
  - **Low-Volume Default & Mixing**: Starts automatically on the user's first interaction at **`18%` (`0.18`)** with a gentle `450ms` fade-in.
- **Procedural Sound Effects (`sfx.js`)**:
  - Synthesizes crisp Web Audio chimes for footsteps, wall bumps, chest openings, full takes, scoops, victory fanfares, defeats, and achievement unlocks, and gently ducks background music (`DungeonMusic.duck`) during celebratory/defeat stingers.
- **Synchronized Controls (`index.html`, `ui.js`, `storage.js`)**:
  - Top-bar `.music-control` pill (`Music` / `Muted` button + live volume range slider + `%` badge) alongside an independent `SFX On` / `SFX Off` toggle, synced bidirectionally with the **Game Settings** modal (`Background Music`, `Music Volume`, `Sound Effects`, visual animations, reduced motion, torchlight, touch arrows, path helper, and two-step progress reset).

---

## Levels Overview

| Level | Player Title (Internal Name) | Difficulty | Grid | Capacity | Move Limit | Greedy Score | DP Optimal | DAA Lesson Demonstrated |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **1** | **The Sunless Vestibule** (`Fractional Dungeon`) | Easy | `10x10` | `10 kg` | `40` | `44` | `44` | Greedy choice matches DP when leftover capacity is filled by scoopable items. |
| **2** | **The Twin-Chest Vault** (`Greedy Trap Vault`) | Medium | `10x10` | `10 kg` | `40` | `30` | `48` | Classic `0/1` trap: Dragon Treasure (`6 kg, 30 pts`, ratio `5.0`) blocks Silver + Gold Chests (`5+5 kg, 48 pts`). |
| **3** | **The Alchemist's Citadel** (`Alchemist's Citadel`) | Challenging | `10x10` | `14 kg` | `38` | `57.5` | `63` | Mixed-knapsack trap: Greedy locks `9 kg` into Runed Monolith + `5 kg` powder (`57.5`), while DP pairs twin `6 kg` whole relics + `2 kg` powder (`63`). |
| **4** | **The Race Against Time** (`Gauntlet of Time`) | Expert | `11x11` | `12 kg` | `18` | `42` | `61` | Spatial route constraint: Unconstrained DP scores `73` pts but exceeds `18` moves; Greedy grabs the northern Archon Relic (`42`), while Held-Karp + DP finds the `12`-move southern corridor (`61`). |

---

## Algorithms Implemented

### 1. Greedy Strategy (`greedy.js`)
Implemented in `window.solveGreedy(items, maxCapacity, opts)`:
1. Normalizes and validates items (`WHOLE` or `DIVISIBLE`, finite non-negative `weight` and `value`).
2. Computes value-to-weight density (`value / weight`; zero-weight positive-value items receive `Infinity`, while zero-weight zero-value items receive `0` so worthless items never hijack priority).
3. Sorts candidates in descending ratio order using deterministic original-index tie-breaking.
4. Iterates through the sorted queue:
   - Skips `0`-value items (`SKIP_ZERO_VALUE`).
   - Takes `WHOLE` items only if `weight <= remaining + EPS` (`TAKE_FULL` vs `SKIP_OVERWEIGHT`).
   - Takes `fraction = Math.min(1, remaining / weight)` for `DIVISIBLE` items (`TAKE_FULL` or `TAKE_FRACTION`).
   - If `opts.isFeasible` is provided, tests `opts.isFeasible(picked.concat(item))` before committing (`SKIP_ROUTE` if infeasible).
5. Records step-by-step trace data in `steps[]` for the **Behind the Game** visualizer.

### 2. Mixed 0/1 & Fractional Dynamic Programming (`dp.js`)
Implemented in `window.solveDP(items, maxCapacity, opts)` and `knapsack(items, capacity, opts)`:
1. Partitions valid items into `free` (`weight === 0, value > 0`), `whole` (`WHOLE`), and `divisible` (`DIVISIBLE`, sorted once by descending `value / weight`).
2. **Divisible-Only Fast Path**: When there are no `WHOLE` items (`n === 0`), skips table allocation and runs `fractionalFillSorted` directly in `O(m log m)`.
3. **0/1 DP Table for `WHOLE` Items**:
   - Converts weights and capacity to integer units via decimal scaling (`scale = 10^places`), coarsening safely (rounding capacity down and weights up) if `(n + 1) * (W + 1)` exceeds `MAX_CELLS = 4,000,000`.
   - Fills `dp[i][w]` and an explicit `Uint8Array` decision matrix `choice[i][w]` using:
     ```text
     dp[i][w] = max(dp[i - 1][w], value[i - 1] + dp[i - 1][w - weight[i - 1]])
     ```
     Using `choice[i][w]` prevents floating-point comparison errors during backtracking.
4. **Mixed Knapsack Sweep**:
   - Evaluates Pareto weight thresholds `x` (`0 <= x <= W`) where `dp[n][x]` captures the best `WHOLE`-item packing within `x / scale` kg, and `fractionalFillSorted` fills the leftover room `(W - x) / scale` (or `capacity - actualWholeWeight` under coarse scaling) greedily using `DIVISIBLE` items.
   - Reconstructs optimal `WHOLE` items from `choice`, appends chosen `DIVISIBLE` fractions and `free` items, and captures cell transitions, sweeps, and backtracking steps when `opts.trace` is enabled.

### 3. Grid Navigation, BFS & Held-Karp Route Planning (`dp.js` & `grid.js`)
Implemented in `window.buildRoutePlan(level)` and integrated with `solveDP`:
1. **Grid State Machine (`grid.js`)**: `DungeonEngine` maintains an immutable level snapshot (`pristineLevel`), enforces boundary/wall collisions, handles pending chest prompts (`TAKE_FULL`, `SCOOP`, `SKIP`), validates level schemas via `validateLevel`, and notifies UI listeners via `onStateChange`.
2. **BFS Distance Matrix (`buildRoutePlan`)**:
   - Runs Breadth-First Search from `start` and each chest `i` to compute shortest grid move distances `startToExit`, `startToChest[i]`, `chestToExit[i]`, and pairwise chest distances `pairDist[a][b]`.
   - Stops BFS expansion upon reaching `exit` (except when starting at `from`), matching the game rule that stepping onto `EXIT` ends the run immediately.
   - Filters chests down to the `k` individually reachable & escapable chests (`startToChest[i] + chestToExit[i] <= maxMoves`).
   - If `startToExit > maxMoves`, immediately marks `escapable = false` (`status: "UNESCAPABLE"`).
3. **Exact Held-Karp Bitmask DP (`k <= 16`)**:
   - Uses `Int32Array` bitmask DP (`cost[mask * k + last]`) to precompute `minTotal[mask]`—the exact minimum moves for `start -> {chests in mask} -> exit`—for all `2^k` subsets.
   - **Fast Path**: If `minTotal[(1 << k) - 1] <= maxMoves`, all reachable chests can be visited in one tour, so a single `knapsack` pass on all `k` items is exact.
   - **Route-Constrained Path**: Otherwise, `solveDP` finds all **inclusion-maximal feasible subsets** (`minTotal[mask] <= maxMoves` with no feasible superset), evaluates `knapsack` on each maximal subset, and picks the highest score (breaking ties by fewer tour moves).
4. **Scalable Exact Branch-and-Bound (`k > 16`)**:
   - `exactTspBnB` checks whether all `k` chests fit within `maxMoves` using nearest-neighbor upper bounds and outgoing-edge lower bounds.
   - If the route constraint binds on `k > 16`, `solveLargeRouteKnapsack` runs Branch-and-Bound with fractional-knapsack upper-bound pruning within a budget of `250,000` states / `300 ms`.
   - If the budget is exceeded—or if a custom `opts.isFeasible` callback without a `routePlan` has `> 14` items—`solveDP` returns `status: "UNSUPPORTED_SCALE"`, `exact: false`, `maxScore: null` instead of returning an unconstrained knapsack solution as route-feasible.

### 4. Complexity Summary

| Solver / Stage | Time Complexity | Space Complexity | Notes |
| :--- | :--- | :--- | :--- |
| **Greedy (Capacity Only)** | `O(n log n)` | `O(n)` | Ratio sort + single linear pass over normalized items. |
| **Greedy (Route-Constrained)** | `O(n log n + n * R)` | `O(n)` | Includes route-feasibility check cost `R` per accepted candidate. |
| **Mixed DP (Divisible Only)** | `O(m log m)` | `O(m)` | Fast path when `WHOLE` item count `n_w = 0`. |
| **Mixed DP (Capacity Only)** | `O(n_w * W + m log m + W)` | `O(n_w * W)` | `0/1` DP over `n_w` whole items + ratio-sorted fractional sweep. |
| **BFS + Held-Karp (`k <= 16`)** | `O(k * R * C + k^2 * 2^k)` | `O(R * C + k * 2^k)` | `R x C` grid BFS + bitmask TSP over `k` reachable chests. |
| **Route-Constrained DP (`k <= 16`)** | `O(k * R * C + k^2 * 2^k + M * n_w * W)` | `O(k * 2^k + n_w * W)` | `M` = number of inclusion-maximal feasible subsets (single pass when all `k` fit). |

---

## Technology Stack

- **Markup & Layout**: HTML5 (`index.html`), semantic ARIA landmarks (`tablist`, `grid`, `dialog`, `radiogroup`, `progressbar`)
- **Styling & Theme**: Vanilla CSS3 (`style.css`) with CSS Custom Properties, CSS Grid/Flexbox, responsive media queries, and `prefers-reduced-motion` support
- **Vector Artwork & Charts**: Inline SVG symbols and programmatically generated SVG comparison charts (`analytics.js`)
- **Application & Algorithm Logic**: Modular Vanilla JavaScript (`levels.js`, `greedy.js`, `dp.js`, `grid.js`, `storage.js`, `sfx.js`, `music.js`, `analytics.js`, `lab.js`, `ui.js`) using UMD-style `(root)` IIFE modules compatible with both browsers and Node.js `require()`
- **Browser APIs**: HTML5 `<audio>` (`music.js`), Web Audio API (`sfx.js`), `localStorage` (`storage.js`), `performance.now()` (`analytics.js`)
- **Audio Assets**: CC0-1.0 boom-bap instrumental loop mastered to `.ogg` (Vorbis) + `.mp3` (`music/dungeon-theme.*`)
- **Typography**: Google Fonts (`Cinzel`, `Plus Jakarta Sans`, `JetBrains Mono`) with local serif/sans/monospace fallbacks
- **Testing**: Node.js built-in `assert` & `path` (`tests/run-tests.js`)

---

## Screenshots

> **Note:** No static screenshot image files are currently committed in this repository. Add captures under a `docs/screenshots/` directory (or update the paths below) before committing screenshots to GitHub.

| Screen / Feature | Placeholder Path | Recommended Capture Focus |
| :--- | :--- | :--- |
| **Home Screen & Guide** | `docs/screenshots/home-screen.png` | Player-first welcome hero, Play Game CTA, 4-step guide cards, and top-bar audio controls |
| **Main Dungeon & HUD** | `docs/screenshots/dungeon-gameplay.png` | Stone masonry grid, wall torches, chests, exit portal, `player.jpg` avatar, goals, and satchel |
| **Treasure Discovery Modal** | `docs/screenshots/treasure-modal.png` | 3-option `25%` / `50%` / `75%` scoop cards or `WHOLE` 0/1 relic capacity preview |
| **Vault Map & Rewards** | `docs/screenshots/levels-and-rewards.png` | Dungeon difficulty cards and unlockable adventurer reward badges |
| **Behind the Game (DAA & Benchmarks)** | `docs/screenshots/behind-the-game.png` | Quick vs Smart comparison, interactive DP table, and 25x median benchmark charts |

---

## Project Structure

```text
Dungeon-custom-player/
├── index.html          # Multi-view SPA markup, SVG symbol library, tutorial & modal dialogs
├── style.css           # Fantasy RPG dark-stone/gold theme, scoop cards, audio controls, responsive rules
├── player.jpg          # Custom adventurer portrait (with SVG explorer fallback)
├── levels.js           # Canonical level schemas (Levels 1–4), player-facing labels, and chest metadata
├── greedy.js           # Greedy ratio solver + step-by-step trace instrumentation
├── dp.js               # Mixed 0/1 + fractional DP solver, BFS distances, Held-Karp & TSP B&B
├── grid.js             # DungeonEngine core state machine, validation, movement, and win/loss rules
├── storage.js          # localStorage persistence for audio/visual settings, tutorial state, records, rewards
├── sfx.js              # Web Audio API procedural sound effects synthesizer + fanfare music ducking
├── music.js            # Seamless looping background soundtrack controller (18% default, fade-in, mute/volume)
├── analytics.js        # Reward achievement rules, batched median micro-benchmarks, SVG chart builders
├── lab.js              # Behind the Game interactive visualizer controller (Compare, Greedy, DP, Analytics, Sandbox)
├── ui.js               # Main UI controller, Home/Tutorial/Board/Scoop/Restart/End/Settings interactions
├── music/
│   ├── dungeon-theme.ogg   # Mastered boom-bap instrumental loop (Vorbis, gapless primary source)
│   └── dungeon-theme.mp3   # Mastered boom-bap instrumental loop (MP3 fallback source)
├── tests/
│   └── run-tests.js    # Automated Node.js test suite for levels, solvers, route planner, and engine
└── README.md           # Project documentation
```

---

## Installation & Local Execution

No build tools, bundlers, or `npm install` steps are required.

### 1. Clone the Repository
```bash
git clone https://github.com/ashmityadav102005-cpu/dungeon-loot-escape-new.git
cd dungeon-loot-escape-new
```

### 2. Serve Locally over HTTP
Serving via a lightweight local HTTP server is recommended so audio playback, `player.jpg`, fonts, and `localStorage` behave consistently across browsers.

**Using Python 3:**
```bash
python -m http.server 4173 --bind 127.0.0.1
```
Then open **[http://127.0.0.1:4173](http://127.0.0.1:4173)** in your browser.

*(Alternatively, serve the directory using `npx serve .` or any IDE static server extension such as VS Code Live Server.)*

---

## Running Automated Tests

The test suite uses Node.js's built-in `assert` module and requires no external test runner.

```bash
node tests/run-tests.js
```

### Test Coverage (`19` assertions across `4` suites)
1. **Level Validation & Canonical Levels**: Verifies `DungeonEngine.validateLevel` across all 4 levels, confirms Levels 1 & 2 preserve their canonical schemas and expected scores (`44 == 44` on Level 1; `48` vs `30` on Level 2), and validates Level 3 (`63` vs `57.5`) and Level 4 (`61` vs `42` within `18` moves vs unconstrained `73`).
2. **Algorithm Correctness, Edge Cases & Complexity**: Tests `0`-weight/`0`-value items, invalid item filtering, floating-point `0.1 + 0.2` DP backtracking, divisible-only fast path, and authentic DP trace records.
3. **Scalable `> 14` Chest Route Feasibility & Honest Unsupported Reporting**: Verifies `16`-chest Held-Karp route-constrained DP, `18`-chest TSP all-fit exactness, `18`-chest opposite-corner trap rejection, `17`-chest tight-budget Route+Knapsack Branch-and-Bound, `> 14` custom callback `UNSUPPORTED_SCALE` reporting, and `UNESCAPABLE` walled exits.
4. **DungeonEngine State Machine**: Tests wall collisions, pending chest movement locks, `TAKE_FULL`, partial & completing `SCOOP`, `SKIP`, out-of-moves loss, and malformed level rejection.

---

## Learning Outcomes

- **Player-Centered Game Architecture**: Separating beginner-friendly gameplay flows (`Home`, visual tutorial, 3-card scoop UX, synced audio) cleanly from formal academic instrumentation (`Behind the Game`).
- **Algorithmic Trade-offs**: Concrete understanding of why Greedy ratio selection excels on fractional inputs yet fails on `0/1` and mixed knapsack traps.
- **State-Space Modeling**: Formulating mixed discrete/continuous problems (`0/1` DP table + fractional remainder sweep) and spatial routing constraints (`BFS` + `Held-Karp` bitmask DP + `Branch-and-Bound` pruning).
- **Numerical & Engineering Rigor**: Avoiding floating-point drift during DP backtracking (`Uint8Array` choice table), integer weight scaling (`MAX_CELLS`), and refusing to disguise intractable instances as exact solutions.
- **Empirical Complexity Analysis**: Measuring batched median runtimes alongside theoretical Big-O time/space bounds while respecting browser timer resolution limits.

---

## Future Improvements

- **Visual Optimal Tour Overlay**: Animate the Held-Karp shortest chest-visiting path directly onto the dungeon grid as an optional post-run overlay.
- **Custom Map & Level Editor**: Allow users to paint walls, place chests, set capacities/move budgets, and export/import custom level JSON schemas.
- **Web Worker Solver Offloading**: Move large `k > 16` Branch-and-Bound computations into a background Web Worker so heavier graphs never block UI rendering.
- **Procedural Dungeon Generator**: Generate solvable random mazes with verified greedy-trap or route-constrained chest placements.

---

## Team & Acknowledgements

### Team Members
- **Ashmit Yadav** ([ashmityadav102005-cpu](https://github.com/ashmityadav102005-cpu) · `ashmityadav102005@gmail.com`)
- **Lakshya Bhatodra**
- **Abhijeet Singh**
- **Amay Namdev**
### Acknowledgements
Built as a Design & Analysis of Algorithms (DAA) and interactive web engineering project using standard browser APIs (`HTML5 Audio`, `Web Audio API`, `localStorage`, `Performance API`), inline SVG artwork, [Google Fonts](https://fonts.google.com/) (`Cinzel`, `Plus Jakarta Sans`, `JetBrains Mono`), and CC0-1.0 public-domain instrumental audio (`last-call-in-c-minor` via [`btahir/open-lofi`](https://github.com/btahir/open-lofi)) mastered for seamless looping.
