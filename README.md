# Dungeon Loot & Treasure Escape (`Dungeon Custom Player`)

[![Stack](https://img.shields.io/badge/Stack-HTML5%20%C2%B7%20CSS3%20%C2%B7%20Vanilla%20JS-d4a64a?style=flat-square)](https://github.com/ashmityadav102005-cpu/dungeon-loot-escape-new)
[![Dependencies](https://img.shields.io/badge/Dependencies-Zero%20Runtime-2ea06c?style=flat-square)](https://github.com/ashmityadav102005-cpu/dungeon-loot-escape-new)
[![Algorithms](https://img.shields.io/badge/Algorithms-Greedy%20%C2%B7%20Mixed%20DP%20%C2%B7%20BFS%20%C2%B7%20Held--Karp-4ca3b3?style=flat-square)](https://github.com/ashmityadav102005-cpu/dungeon-loot-escape-new)
[![Tests](https://img.shields.io/badge/Tests-19%20Passing%20(Node.js)-2ea06c?style=flat-square)](tests/run-tests.js)

An interactive **Fantasy RPG Dungeon Crawler** combined with a **Design & Analysis of Algorithms (DAA) Strategy Lab**. Navigate stone-masonry vaults, loot indivisible relics and divisible alchemical treasures under strict backpack weight and move-count limits, and inspect live **Greedy**, **Mixed 0/1 + Fractional Dynamic Programming**, **BFS Shortest-Path**, and **Held-Karp Bitmask TSP** solvers directly against your own gameplay.

**Repository:** [https://github.com/ashmityadav102005-cpu/dungeon-loot-escape-new](https://github.com/ashmityadav102005-cpu/dungeon-loot-escape-new)

---

## Table of Contents

- [Overview & Problem Statement](#overview--problem-statement)
- [Project Objectives](#project-objectives)
- [Key Features & Gameplay Mechanics](#key-features--gameplay-mechanics)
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
- [Author & Acknowledgements](#author--acknowledgements)

---

## Overview & Problem Statement

Classical Knapsack tutorials typically present **Fractional Knapsack** (solved optimally by Greedy) and **0/1 Knapsack** (solved optimally by Dynamic Programming) as isolated textbook exercises on flat arrays. In real spatial or resource-constrained decision systems, however, optimization problems often combine:

1. **Mixed item constraints**: Both indivisible (`WHOLE`, 0/1) artifacts and portionable (`DIVISIBLE`, fractional) resources exist in the same instance.
2. **Spatial routing constraints**: Items sit on a 2D grid with obstacles (walls), and collecting an item consumes movement budget along shortest paths from a starting tile to an exit tile.

If an agent simply applies Greedy value-to-weight sorting—or even unconstrained Dynamic Programming—without accounting for grid reachability and tour length within `maxMoves`, it either falls into **Greedy capacity traps** or picks **route-infeasible combinations** that leave the player stranded before reaching the exit.

**Dungeon Loot & Treasure Escape** turns this combined **Route-Constrained Mixed Knapsack Problem** into a playable RPG dungeon crawler paired with step-by-step algorithm visualizers and empirical runtime analytics.

---

## Project Objectives

- Build an engaging, zero-dependency, browser-based dungeon crawler with responsive controls and fantasy RPG presentation.
- Preserve strict separation between core game state ([`grid.js`](grid.js)), solver logic ([`greedy.js`](greedy.js), [`dp.js`](dp.js)), level schemas ([`levels.js`](levels.js)), and DOM presentation ([`ui.js`](ui.js), [`lab.js`](lab.js), [`analytics.js`](analytics.js)).
- Instrument the **actual solver implementations** (without hardcoded results or synthetic tables) to power interactive Greedy playback, 0/1 DP table exploration, fractional sweeps, and Greedy vs. DP comparisons.
- Enforce mathematical and algorithmic honesty:
  - Correctly handle floating-point capacities/weights and mixed `WHOLE` + `DIVISIBLE` items.
  - Eliminate silent bypassing of route feasibility on larger chest sets (`k > 14`), scaling exact Held-Karp bitmask DP up to `k <= 16` and using bounded Branch-and-Bound—or explicitly reporting `UNSUPPORTED_SCALE`—for larger constrained instances.
  - Distinguish formal asymptotic complexity from empirical batched `performance.now()` browser timings.

---

## Key Features & Gameplay Mechanics

### 1. Tactical Dungeon Crawler (`Dungeon` View)
- **Custom Adventurer Portrait & Fallback**: Renders `player.jpg` inside an ornate gold-rimmed token and HUD medallion, automatically falling back to an inline SVG explorer (`#i-player`) if the image fails to load.
- **Multi-Input Movement**: Navigate using **Arrow Keys**, **WASD**, **adjacent floor/chest tile clicks**, or a responsive **Touch Directional Pad** (auto-shown on mobile or toggled permanently in Settings).
- **Wall & Boundary Collision**: Stepping into stone masonry walls triggers a shake animation, collision toast, and audio feedback without consuming moves.
- **Treasure Types & Discovery Dialog**:
  - **Whole Relics (`WHOLE` / `0/1`)**: Must be taken in full (`Take Full`) or skipped (`Skip Chest`). The dialog computes fit status and remaining satchel capacity beforehand.
  - **Divisible Treasures (`DIVISIBLE` / `%`)**: Include synchronized **Percentage Slider**, **Weight (`kg`) numeric input**, and quick presets (**`25%`**, **`50%`**, **`Max Fit`**) with live weight, score gain, and remaining satchel previews. Partially scooped chests remain on the grid with updated remaining weight and value.
- **Win / Lose Conditions**:
  - **Victory (`WON`)**: Reach the Emerald Exit Portal (`9`) with `>= 0` moves remaining to bank your collected score and trigger a post-run comparison against Greedy and Route-Aware DP.
  - **Defeat (`LOST`)**: Exhausting `maxMoves` before stepping on the exit seals all loot in the vault (`0` banked escape score).

### 2. Adventure Map (`Adventure Map` View)
- Card-based realm selector displaying each level's realm subtitle, difficulty tier, description, chest count, satchel capacity, move limit, DP optimal target, personal best score, and completion badge (`Optimal Cleared`, `Cleared`, or `Unexplored`).

### 3. Interactive Algorithm Lab (`Algorithm Lab` View)
- Runs directly on any canonical level or user-defined **Custom Sandbox** items & capacity, with a toggle between **Route-Constrained (BFS + Held-Karp Moves)** and **Classic Knapsack (Capacity Only)**:
  - **A. Greedy Visualizer**: Sorted `value/weight` table, `Prev / Play / Pause / Next / Reset` step controls, active item highlighting, remaining capacity gauge, and plain-language rationale per decision.
  - **B. Dynamic Programming Table**: Interactive `(n+1) x (W+1)` 0/1 matrix with clickable cells, active cell and dependency highlighting (`dp[i-1][w]` vs `val[i] + dp[i-1][w - wt[i]]`), backtracking path visualization, Mixed Knapsack fractional sweep table (`x = 0..W`), and Held-Karp feasible subset table.
  - **C. Greedy vs DP Comparison**: Side-by-side cards, identical-input evaluation, custom SVG bar comparison chart, complexity readout, and dynamic algorithmic explanation of ties or score gaps.

### 4. Performance Analytics & Achievements (`Analytics` & `Achievements` Views)
- **Empirical Micro-Benchmarks**: Performs `5` JIT warm-up runs followed by batched `performance.now()` measurements (`25` samples) to compute median and min–max execution times for Greedy, BFS + Held-Karp Route Planning, and Mixed DP.
- **SVG Visual Charts**: Score & Capacity Comparison chart and Cross-Realm Score Profile chart.
- **8 Unlockable Achievements**: Persisted locally via `localStorage` (`dungeon_loot_rpg_v2`) with an in-memory fallback (`First Escape`, `Optimal Collector`, `Perfect Escape`, `Greedy Challenger`, `Efficient Explorer`, `Treasure Hunter`, `Master Strategist`, `Algorithm Scholar`).

### 5. Settings, Audio & Accessibility
- **Web Audio Synthesizer (`sfx.js`)**: Procedural sound effects for footsteps, wall bumps, chest openings, full takes, scoops, victory fanfare, defeat chord, and achievement unlocks (with mute toggle).
- **Accessibility & Preferences**: Keyboard navigation, `Escape` modal dismissal, ARIA roles/labels (`grid`, `dialog`, `progressbar`, `tablist`), `prefers-reduced-motion` support plus manual motion override, torchlight toggle, optional Route Oracle move-distance hints, and two-step progress reset.

---

## Levels Overview

| Level | Realm Name | Difficulty | Grid | Capacity | Move Limit | Greedy Score | DP Optimal | DAA Lesson Demonstrated |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **1** | **Fractional Dungeon** (`Sunless Vestibule`) | Apprentice | `10x10` | `10 kg` | `40` | `44` | `44` | Greedy choice matches DP when leftover capacity is filled by divisible items. |
| **2** | **Greedy Trap Vault** (`Vault of False Ratios`) | Tactician | `10x10` | `10 kg` | `40` | `30` | `48` | Classic 0/1 trap: Dragon Treasure (`6 kg, 30 pts`, ratio `5.0`) blocks Silver + Gold Chests (`5+5 kg, 48 pts`). |
| **3** | **Alchemist's Citadel** (`Mixed-Knapsack Sanctum`) | Archmage | `10x10` | `14 kg` | `38` | `57.5` | `63` | Mixed-knapsack trap: Greedy locks `9 kg` into Runed Monolith + `5 kg` powder (`57.5`), while DP pairs twin `6 kg` whole relics + `2 kg` powder (`63`). |
| **4** | **Gauntlet of Time** (`Route-Constrained Catacombs`) | Grandmaster | `11x11` | `12 kg` | `18` | `42` | `61` | Spatial route constraint: Unconstrained DP scores `73` pts but exceeds `18` moves; Greedy grabs the northern Archon Relic (`42`), while Held-Karp + DP finds the `12`-move southern corridor (`61`). |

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
5. Records full step-by-step trace data in `steps[]` for the Algorithm Lab.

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
     Using `choice[i][w]` eliminates floating-point comparison issues during backtracking.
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
   - `exactTspBnB` checks whether all `k` chests (or any candidate subset `> 16`) fit within `maxMoves` using nearest-neighbor upper bounds and outgoing-edge lower bounds.
   - If the route constraint binds on `k > 16`, `solveLargeRouteKnapsack` runs Branch-and-Bound with fractional-knapsack upper-bound pruning within a budget of `250,000` states / `300 ms`.
   - If the budget is exceeded—or if a custom `opts.isFeasible` callback without a `routePlan` has `> 14` items—`solveDP` returns `status: "UNSUPPORTED_SCALE"`, `exact: false`, `maxScore: null` rather than returning an unconstrained knapsack solution as route-feasible.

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

- **Markup & Layout**: HTML5 (`index.html`), semantic ARIA landmarks (`tablist`, `grid`, `dialog`, `progressbar`)
- **Styling & Theme**: Vanilla CSS3 (`style.css`) with CSS Custom Properties, CSS Grid/Flexbox, responsive media queries, and `prefers-reduced-motion` support
- **Vector Artwork & Data Visualization**: Inline SVG symbols and programmatically generated SVG charts (`analytics.js`)
- **Application & Algorithm Logic**: Modular Vanilla JavaScript (`levels.js`, `greedy.js`, `dp.js`, `grid.js`, `storage.js`, `sfx.js`, `analytics.js`, `lab.js`, `ui.js`) using UMD-style `(root)` IIFE modules compatible with both browser globals and Node.js `require()`
- **Browser APIs**: Web Audio API (`sfx.js`), `localStorage` (`storage.js`), `performance.now()` (`analytics.js`)
- **Typography**: Google Fonts (`Cinzel`, `Plus Jakarta Sans`, `JetBrains Mono`) with local serif/sans/monospace fallbacks
- **Testing**: Node.js built-in `assert` & `path` (`tests/run-tests.js`)

---

## Screenshots

> **Note:** No static screenshot image files are currently committed in this repository. Add captures under a `docs/screenshots/` directory (or update the paths below) before committing screenshots to GitHub.

| Screen / Feature | Placeholder Path | Recommended Capture Focus |
| :--- | :--- | :--- |
| **Main Dungeon & HUD** | `docs/screenshots/dungeon-gameplay.png` | Stone masonry grid, wall torches, chests, exit portal, `player.jpg` avatar, objectives, and satchel inventory |
| **Treasure Discovery Modal** | `docs/screenshots/treasure-modal.png` | `DIVISIBLE` scoop slider/weight sync or `WHOLE` 0/1 capacity preview |
| **Adventure Map** | `docs/screenshots/adventure-map.png` | 4 realm cards showing difficulty tiers, capacities, move limits, and completion badges |
| **Algorithm Lab (DP & Greedy)** | `docs/screenshots/algorithm-lab.png` | Interactive DP matrix with active/dependency/backtrack highlights and fractional sweep table |
| **Performance Analytics** | `docs/screenshots/analytics-dashboard.png` | KPI cards, SVG comparison charts, and Complexity vs. Median Runtime table |

---

## Project Structure

```text
Dungeon-custom-player/
├── index.html          # Multi-view SPA markup, SVG symbol library, and modal dialogs
├── style.css           # Fantasy RPG dark-stone/gold theme, grid tiles, and responsive rules
├── player.jpg          # Custom adventurer portrait (with SVG explorer fallback)
├── levels.js           # Canonical level schemas (Levels 1–4) and chest metadata
├── greedy.js           # Greedy ratio solver + step-by-step trace instrumentation
├── dp.js               # Mixed 0/1 + fractional DP solver, BFS distances, Held-Karp & TSP B&B
├── grid.js             # DungeonEngine core state machine, validation, movement, and win/loss rules
├── storage.js          # localStorage persistence for settings, level records, and achievements
├── sfx.js              # Web Audio API procedural sound effects synthesizer
├── analytics.js        # Achievement rules, batched median micro-benchmarks, and SVG chart builders
├── lab.js              # Interactive Algorithm Lab controller (Greedy, DP, Comparison, Sandbox)
├── ui.js               # Main UI controller, board renderer, chest/end/settings modals, and input handling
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
Serving via a lightweight local HTTP server is recommended so `player.jpg`, fonts, and `localStorage` behave consistently across browsers.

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

- **Algorithmic Trade-offs**: Concrete understanding of why Greedy ratio selection excels on fractional inputs yet fails on `0/1` and mixed knapsack traps.
- **State-Space Modeling**: Formulating mixed discrete/continuous problems (`0/1` DP table + fractional remainder sweep) and spatial routing constraints (`BFS` + `Held-Karp` bitmask DP + `Branch-and-Bound` pruning).
- **Numerical & Engineering Rigor**: Avoiding floating-point drift during DP backtracking (`Uint8Array` choice table), integer weight scaling (`MAX_CELLS`), and refusing to disguise intractable instances as exact solutions.
- **Empirical Complexity Analysis**: Measuring batched median runtimes alongside theoretical Big-O time/space bounds while respecting browser timer resolution limits.

---

## Future Improvements

- **Visual Optimal Tour Overlay**: Animate the Held-Karp shortest chest-visiting path directly onto the dungeon grid as a post-run or Route Oracle overlay.
- **Custom Map & Level Editor**: Allow users to paint walls, place chests, set capacities/move budgets, and export/import custom level JSON schemas.
- **Web Worker Solver Offloading**: Move large `k > 16` Branch-and-Bound computations into a background Web Worker so heavier graphs never block UI rendering.
- **Procedural Dungeon Generator**: Generate solvable random mazes with verified greedy-trap or route-constrained chest placements.

---

## Author & Acknowledgements

- **Author:** Ashmit Yadav ([ashmityadav102005-cpu](https://github.com/ashmityadav102005-cpu) · `ashmityadav102005@gmail.com`)
- **Acknowledgements:** Built as an academic Design & Analysis of Algorithms (DAA) and interactive web engineering project using standard browser Web APIs (`Web Audio API`, `localStorage`, `Performance API`), inline SVG graphics, and [Google Fonts](https://fonts.google.com/) (`Cinzel`, `Plus Jakarta Sans`, `JetBrains Mono`).
