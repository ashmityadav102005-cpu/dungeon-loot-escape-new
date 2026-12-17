/*
 * dp.js - Dynamic Programming solver + scalable exact route planner.
 *
 * window.solveDP(items, maxCapacity, opts?)
 *   -> { maxScore, totalValue, totalWeight, selectedItems, dpTable, dpMeta,
 *        timeComplexity, spaceComplexity, exact, status, routeConstrained, ... }
 *
 *   WHOLE items go through the classic 0/1 knapsack table. DIVISIBLE items fill whatever
 *   capacity the whole items leave over, best ratio first. Combining every whole-item
 *   weight state with optimal fractional fill gives the exact optimum for a mixed set.
 *
 *   Route Feasibility:
 *   - opts.routePlan or opts.isFeasible._routePlan or opts.level enables route-aware exact solving.
 *   - When reachable chests k <= 16: Held-Karp bitmask DP precomputes exact shortest tour for every
 *     subset; if all k fit in maxMoves, 1 knapsack pass suffices; otherwise inclusion-maximal feasible
 *     subsets are solved exactly.
 *   - When k > 16: Exact TSP Branch-and-Bound tests if all k fit; if tight move limits restrict
 *     subsets, Route+Knapsack Branch-and-Bound runs within an explicit search budget. If the budget
 *     is exceeded, status="UNSUPPORTED_SCALE" is explicitly returned (never silently faking unconstrained results!).
 *
 * window.buildRoutePlan(level)
 *   -> { valid, escapable, exact, method, k, n, maxMoves, startToExit,
 *        isFeasible(items), checkFeasibility(items), minMovesForItems(items),
 *        allReachableFeasible, reachableChestIds, unreachableChestIds }
 */
(function (root) {
  "use strict";

  var EPS = 1e-9;
  var MAX_CELLS = 4e6;
  var EXACT_MASK_LIMIT = 16;
  var BNB_NODE_LIMIT = 250000;
  var BNB_TIME_LIMIT_MS = 300;
  var INF = 1e9;

  function round6(n) {
    return Math.round(n * 1e6) / 1e6;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function decimals(v) {
    var t = Number(v).toFixed(6).replace(/0+$/, "");
    var p = t.indexOf(".");
    return p < 0 ? 0 : t.length - p - 1;
  }

  function cmpRatioDesc(a, b) {
    var ra = a.weight === 0 ? (a.value > 0 ? Infinity : 0) : a.value / a.weight;
    var rb = b.weight === 0 ? (b.value > 0 ? Infinity : 0) : b.value / b.weight;
    if (rb !== ra) return rb > ra ? 1 : -1;
    return (a._idx || 0) - (b._idx || 0);
  }

  function fractionalFillSorted(sortedDivisible, room) {
    var picked = [];
    var total = 0;
    var rem = room;
    for (var i = 0; i < sortedDivisible.length && rem > EPS; i++) {
      var it = sortedDivisible[i];
      if (it.value <= EPS) continue;
      var f = Math.min(1, rem / it.weight);
      if (f <= EPS) continue;
      var w = f >= 1 - EPS ? it.weight : it.weight * f;
      var trueF = f >= 1 - EPS ? 1 : w / it.weight;
      picked.push({ item: it, fraction: trueF });
      total += it.value * trueF;
      rem = Math.max(0, rem - w);
    }
    return { value: total, picked: picked };
  }

  function packItem(it, fraction) {
    var w = it.weight === 0 ? 0 : (fraction >= 1 - EPS ? it.weight : it.weight * fraction);
    var v = fraction >= 1 - EPS ? it.value : it.value * fraction;
    return {
      id: it.id,
      name: it.name,
      weight: it.weight,
      value: it.value,
      type: it.type,
      fraction: Number(fraction.toFixed(4)),
      takenWeight: Number(w.toFixed(4)),
      takenValue: Number(v.toFixed(4))
    };
  }

  function validItem(it) {
    if (!it || (it.type !== "WHOLE" && it.type !== "DIVISIBLE")) return false;
    var w = Number(it.weight);
    var v = Number(it.value);
    return Number.isFinite(w) && w >= 0 && Number.isFinite(v) && v >= 0;
  }

  /* ------------------------------------------------------------------ */
  /* Core Mixed Knapsack Solver (0/1 DP for WHOLE + Fractional DIVISIBLE) */
  /* ------------------------------------------------------------------ */

  function knapsack(items, capacity, opts) {
    opts = opts || {};
    var wantTrace = !!opts.trace;

    var free = [];
    var whole = [];
    var divisible = [];
    for (var idx = 0; idx < items.length; idx++) {
      var it = items[idx];
      var copy = { id: it.id, name: it.name, type: it.type, weight: it.weight, value: it.value, _idx: idx };
      if (copy.weight === 0) {
        if (copy.value > 0) free.push(copy);
      } else if (copy.type === "WHOLE") {
        whole.push(copy);
      } else {
        divisible.push(copy);
      }
    }

    var sortedDivisible = divisible.slice().sort(cmpRatioDesc);
    var n = whole.length;
    var m = sortedDivisible.length;

    // Fast path: no WHOLE items -> no 0/1 DP table expansion needed.
    if (n === 0) {
      var divOnlyFill = fractionalFillSorted(sortedDivisible, capacity);
      var divChosen = divOnlyFill.picked.slice();
      free.forEach(function (fItem) { divChosen.push({ item: fItem, fraction: 1 }); });

      var dVal = 0, dWt = 0;
      divChosen.forEach(function (p) {
        dVal += p.item.value * p.fraction;
        dWt += p.item.weight * p.fraction;
      });

      var dTrace = wantTrace ? {
        wholeItems: [],
        divisibleItems: sortedDivisible,
        freeItems: free,
        scale: 1,
        W: 0,
        coarse: false,
        cellSteps: [],
        fractionalSweeps: [{
          x: 0,
          wholeWeight: 0,
          wholeValue: 0,
          leftoverRoom: round6(capacity),
          divisibleValue: round6(divOnlyFill.value),
          combinedValue: round6(divOnlyFill.value),
          picked: divOnlyFill.picked.map(function (p) { return packItem(p.item, p.fraction); })
        }],
        backtrackSteps: [],
        bestW: 0
      } : null;

      return {
        maxScore: round2(dVal),
        totalValue: round2(dVal),
        totalWeight: Number(Math.min(dWt, capacity).toFixed(4)),
        remainingCapacity: Number(Math.max(0, capacity - dWt).toFixed(4)),
        selectedItems: divChosen.map(function (p) { return packItem(p.item, p.fraction); }),
        dpTable: [[0]],
        dpMeta: { wholeCount: 0, divisibleCount: m, freeCount: free.length, scale: 1, W: 0, coarse: false },
        trace: dTrace,
        timeComplexity: m > 0 ? "O(m log m)" : "O(1)",
        spaceComplexity: "O(m)"
      };
    }

    // Integer scaling for 0/1 table; coarsen if table cells would exceed MAX_CELLS.
    var maxDec = decimals(capacity);
    for (var wi = 0; wi < n; wi++) {
      var dDec = decimals(whole[wi].weight);
      if (dDec > maxDec) maxDec = dDec;
    }
    var places = Math.min(6, maxDec);
    var coarse = false;
    while (places > 0 && (n + 1) * (Math.round(capacity * Math.pow(10, places)) + 1) > MAX_CELLS) {
      places--;
      coarse = true;
    }

    var scale = Math.pow(10, places);
    var W = coarse ? Math.floor(capacity * scale + 1e-9) : Math.round(capacity * scale);
    var wts = whole.map(function (it) {
      return coarse ? Math.ceil(it.weight * scale - 1e-9) : Math.round(it.weight * scale);
    });

    var dp = new Array(n + 1);
    var choice = new Array(n + 1);
    var i, w;
    for (i = 0; i <= n; i++) {
      dp[i] = new Array(W + 1).fill(0);
      choice[i] = new Uint8Array(W + 1);
    }

    var cellSteps = wantTrace && (n * (W + 1) <= 2500) ? [] : null;

    for (i = 1; i <= n; i++) {
      var itemWt = wts[i - 1];
      var itemVal = whole[i - 1].value;
      for (w = 0; w <= W; w++) {
        var excludeVal = dp[i - 1][w];
        var canFit = itemWt <= w;
        var includeVal = canFit ? itemVal + dp[i - 1][w - itemWt] : null;
        var take = canFit && includeVal > excludeVal + 1e-12;
        dp[i][w] = take ? includeVal : excludeVal;
        choice[i][w] = take ? 1 : 0;

        if (cellSteps) {
          cellSteps.push({
            i: i,
            w: w,
            capUnits: round6(w / scale),
            item: whole[i - 1],
            itemUnits: itemWt,
            excludeVal: round6(excludeVal),
            includeVal: includeVal == null ? null : round6(includeVal),
            canFit: canFit,
            decision: take ? "INCLUDE" : (canFit ? "EXCLUDE_BETTER" : "EXCLUDE_TOO_HEAVY"),
            chosenVal: round6(dp[i][w])
          });
        }
      }
    }

    // Helper to reconstruct whole picks at column `x`
    function backtrackWhole(col) {
      var picks = [];
      var btSteps = [];
      var rem = col;
      var actualW = 0;
      for (var row = n; row >= 1; row--) {
        var took = choice[row][rem] === 1;
        if (wantTrace) {
          btSteps.push({
            row: row,
            col: rem,
            item: whole[row - 1],
            took: took,
            nextCol: took ? rem - wts[row - 1] : rem
          });
        }
        if (took) {
          picks.push({ item: whole[row - 1], fraction: 1 });
          actualW += whole[row - 1].weight;
          rem -= wts[row - 1];
        }
      }
      picks.reverse();
      return { picks: picks, actualWholeWeight: actualW, btSteps: btSteps };
    }

    // Combine whole DP with divisible fractional fill
    var bestW = W;
    var bestScore = dp[n][W];
    var bestFill = { value: 0, picked: [] };
    var fractionalSweeps = wantTrace ? [] : null;

    if (m > 0) {
      // Precompute prefix sums for O(log m) or O(W + m) two-pointer fractional fill!
      // Two-pointer sweep: iterate x from W down to 0 so leftover room = (W - x) / scale increases monotonically.
      bestScore = -1;
      var prefixW = 0;
      var prefixV = 0;
      var dIdx = 0;
      // Filter positive-value divisible items for fast sweep
      var posDiv = sortedDivisible.filter(function (it) { return it.value > EPS; });

      for (var x = W; x >= 0; x--) {
        var isThreshold = (x === 0) || (dp[n][x] > dp[n][x - 1] + 1e-12);
        var roomScaled = (W - x) / scale;
        while (dIdx < posDiv.length && prefixW + posDiv[dIdx].weight <= roomScaled + EPS) {
          prefixW += posDiv[dIdx].weight;
          prefixV += posDiv[dIdx].value;
          dIdx++;
        }
        var extraRoom = Math.max(0, roomScaled - prefixW);
        var divValSweep = prefixV;
        if (dIdx < posDiv.length && extraRoom > EPS) {
          divValSweep += posDiv[dIdx].value * Math.min(1, extraRoom / posDiv[dIdx].weight);
        }

        // Only evaluate actual full fill at Pareto thresholds (or when coarse/tracing)
        if (isThreshold || coarse || wantTrace) {
          var evalRoom = roomScaled;
          var evalFill = null;
          if (coarse && isThreshold) {
            var btCheck = backtrackWhole(x);
            evalRoom = Math.max(0, capacity - btCheck.actualWholeWeight);
            evalFill = fractionalFillSorted(sortedDivisible, evalRoom);
          } else {
            evalFill = fractionalFillSorted(sortedDivisible, evalRoom);
          }
          var totalCand = dp[n][x] + evalFill.value;
          if (totalCand > bestScore + 1e-9 || (Math.abs(totalCand - bestScore) <= 1e-9 && x < bestW)) {
            bestScore = totalCand;
            bestW = x;
            bestFill = evalFill;
          }
          if (fractionalSweeps && W <= 500) {
            fractionalSweeps.push({
              x: x,
              wholeWeight: round6(x / scale),
              wholeValue: round6(dp[n][x]),
              leftoverRoom: round6(evalRoom),
              divisibleValue: round6(evalFill.value),
              combinedValue: round6(totalCand),
              picked: evalFill.picked.map(function (p) { return packItem(p.item, p.fraction); })
            });
          }
        }
      }
      if (fractionalSweeps) fractionalSweeps.reverse();
    } else {
      // No divisible items: find smallest weight column achieving dp[n][W] for clean minimal weight
      bestW = W;
      while (bestW > 0 && Math.abs(dp[n][bestW - 1] - dp[n][W]) <= 1e-12) {
        bestW--;
      }
      bestScore = dp[n][bestW];
    }

    var bt = backtrackWhole(bestW);
    var chosen = bt.picks.slice();
    if (bestFill.picked.length) {
      bestFill.picked.forEach(function (p) { chosen.push(p); });
    }
    free.forEach(function (fItem) { chosen.push({ item: fItem, fraction: 1 }); });

    var sumValue = 0;
    var sumWeight = 0;
    chosen.forEach(function (p) {
      sumValue += p.item.value * p.fraction;
      sumWeight += p.item.weight * p.fraction;
    });

    var tComp = m > 0 ? "O(n_w * W + m log m + W)" : "O(n_w * W)";
    var sComp = "O(n_w * W)";

    return {
      maxScore: round2(sumValue),
      totalValue: round2(sumValue),
      totalWeight: Number(Math.min(sumWeight, capacity).toFixed(4)),
      remainingCapacity: Number(Math.max(0, capacity - sumWeight).toFixed(4)),
      selectedItems: chosen.map(function (p) { return packItem(p.item, p.fraction); }),
      dpTable: dp,
      dpMeta: {
        wholeCount: n,
        divisibleCount: m,
        freeCount: free.length,
        scale: scale,
        W: W,
        coarse: coarse,
        bestW: bestW
      },
      trace: wantTrace ? {
        wholeItems: whole,
        divisibleItems: sortedDivisible,
        freeItems: free,
        scale: scale,
        W: W,
        weightsScaled: wts,
        coarse: coarse,
        cellSteps: cellSteps,
        fractionalSweeps: fractionalSweeps,
        backtrackSteps: bt.btSteps,
        bestW: bestW
      } : null,
      timeComplexity: tComp,
      spaceComplexity: sComp
    };
  }

  /* ------------------------------------------------------------------ */
  /* Route Planner: BFS + Held-Karp (<=16) + Scalable Exact TSP B&B (>16)*/
  /* ------------------------------------------------------------------ */

  function buildRoutePlan(level) {
    function invalidPlan(reason) {
      var fn = function () { return false; };
      var check = function () { return { feasible: false, exact: true, minMoves: INF, unsupported: false, reason: reason }; };
      var plan = {
        valid: false,
        escapable: false,
        exact: true,
        method: "INVALID_LEVEL",
        k: 0,
        n: 0,
        maxMoves: 0,
        startToExit: INF,
        allReachableFeasible: false,
        reachableChestIds: [],
        unreachableChestIds: [],
        isChestReachable: function () { return false; },
        checkFeasibility: check,
        minMovesForItems: function () { return INF; },
        isFeasible: fn
      };
      fn._routePlan = plan;
      return plan;
    }

    if (!level || !Array.isArray(level.grid) || !(level.rows > 0) || !(level.cols > 0) ||
        !level.start || !level.exit || !(level.maxMoves > 0)) {
      return invalidPlan("Malformed level geometry or missing start/exit.");
    }

    var rows = level.rows, cols = level.cols, grid = level.grid;
    var start = level.start, exit = level.exit, maxMoves = level.maxMoves;
    if (!Number.isInteger(start.row) || !Number.isInteger(start.col) ||
        !Number.isInteger(exit.row) || !Number.isInteger(exit.col) ||
        start.row < 0 || start.row >= rows || start.col < 0 || start.col >= cols ||
        exit.row < 0 || exit.row >= rows || exit.col < 0 || exit.col >= cols) {
      return invalidPlan("Start or exit coordinates are out of bounds.");
    }

    var chests = Array.isArray(level.chests) ? level.chests : [];
    var n = chests.length;

    function bfs(from) {
      var d = new Array(rows);
      for (var r = 0; r < rows; r++) d[r] = new Int32Array(cols).fill(-1);
      if (grid[from.row][from.col] === 1) return d;
      d[from.row][from.col] = 0;
      var q = [{ row: from.row, col: from.col }];
      var h = 0;
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      while (h < q.length) {
        var cur = q[h++];
        if (cur.row === exit.row && cur.col === exit.col && !(cur.row === from.row && cur.col === from.col)) {
          continue; // Stepping on EXIT ends the run immediately in DungeonEngine
        }
        for (var s = 0; s < 4; s++) {
          var nr = cur.row + dirs[s][0];
          var nc = cur.col + dirs[s][1];
          if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
          if (grid[nr][nc] === 1 || d[nr][nc] !== -1) continue;
          d[nr][nc] = d[cur.row][cur.col] + 1;
          q.push({ row: nr, col: nc });
        }
      }
      return d;
    }

    function dist(dMap, p) {
      if (!p || !Number.isInteger(p.row) || !Number.isInteger(p.col)) return INF;
      if (p.row < 0 || p.row >= rows || p.col < 0 || p.col >= cols) return INF;
      var v = dMap[p.row][p.col];
      return v < 0 ? INF : v;
    }

    var startMap = bfs(start);
    var startToExit = dist(startMap, exit);
    var escapable = startToExit <= maxMoves;

    var chestMaps = new Array(n);
    var startToChestAll = new Int32Array(n);
    var chestToExitAll = new Int32Array(n);
    var idToOrigIdx = Object.create(null);

    var reachableOrig = [];
    var reachableIds = [];
    var unreachableIds = [];

    for (var i = 0; i < n; i++) {
      var ch = chests[i];
      idToOrigIdx[ch.id] = i;
      chestMaps[i] = bfs(ch);
      startToChestAll[i] = dist(startMap, ch);
      chestToExitAll[i] = dist(chestMaps[i], exit);
      if (escapable && startToChestAll[i] < INF && chestToExitAll[i] < INF &&
          startToChestAll[i] + chestToExitAll[i] <= maxMoves) {
        reachableOrig.push(i);
        reachableIds.push(ch.id);
      } else {
        unreachableIds.push(ch.id);
      }
    }

    var k = reachableOrig.length;
    var idToReachIdx = Object.create(null);
    var startToK = new Int32Array(k);
    var kToExit = new Int32Array(k);
    var pairDist = new Array(k);

    for (var a = 0; a < k; a++) {
      var oa = reachableOrig[a];
      idToReachIdx[chests[oa].id] = a;
      startToK[a] = startToChestAll[oa];
      kToExit[a] = chestToExitAll[oa];
      pairDist[a] = new Int32Array(k);
      for (var b = 0; b < k; b++) {
        pairDist[a][b] = dist(chestMaps[oa], chests[reachableOrig[b]]);
      }
    }

    // Helper: exact Held-Karp over a subset of reachable indices `sub` (size <= EXACT_MASK_LIMIT)
    function heldKarpSubset(sub) {
      var m = sub.length;
      if (m === 0) return startToExit;
      if (m === 1) return startToK[sub[0]] + kToExit[sub[0]];
      var size = 1 << m;
      var cost = new Int32Array(size * m).fill(INF);
      for (var p = 0; p < m; p++) {
        cost[(1 << p) * m + p] = startToK[sub[p]];
      }
      for (var mask = 1; mask < size; mask++) {
        var base = mask * m;
        for (var last = 0; last < m; last++) {
          if (!(mask & (1 << last))) continue;
          var cur = cost[base + last];
          if (cur >= INF) continue;
          for (var nx = 0; nx < m; nx++) {
            if (mask & (1 << nx)) continue;
            var step = pairDist[sub[last]][sub[nx]];
            if (step >= INF) continue;
            var nm = mask | (1 << nx);
            var nIdx = nm * m + nx;
            if (cur + step < cost[nIdx]) cost[nIdx] = cur + step;
          }
        }
      }
      var best = INF;
      var full = size - 1;
      for (var l = 0; l < m; l++) {
        var c = cost[full * m + l];
        if (c < INF && kToExit[sub[l]] < INF) {
          var tot = c + kToExit[sub[l]];
          if (tot < best) best = tot;
        }
      }
      return best;
    }

    // Exact TSP Branch-and-Bound for checking if a subset > 16 chests fits within maxMoves
    function exactTspBnB(sub) {
      var m = sub.length;
      if (m <= EXACT_MASK_LIMIT) {
        var d = heldKarpSubset(sub);
        return { feasible: d <= maxMoves, minMoves: d, exact: true, unsupported: false };
      }
      if (!escapable) return { feasible: false, minMoves: INF, exact: true, unsupported: false };

      // Quick greedy nearest-neighbor upper bound; if already <= maxMoves, instantly feasible!
      var used = new Uint8Array(m);
      var nnCost = 0;
      var curPos = -1; // -1 means start
      for (var step = 0; step < m; step++) {
        var bestJ = -1, bestD = INF;
        for (var j = 0; j < m; j++) {
          if (used[j]) continue;
          var dStep = curPos === -1 ? startToK[sub[j]] : pairDist[sub[curPos]][sub[j]];
          if (dStep < bestD) { bestD = dStep; bestJ = j; }
        }
        if (bestJ === -1 || bestD >= INF) { nnCost = INF; break; }
        nnCost += bestD;
        used[bestJ] = 1;
        curPos = bestJ;
      }
      if (nnCost < INF && curPos >= 0) nnCost += kToExit[sub[curPos]];
      if (nnCost <= maxMoves) {
        return { feasible: true, minMoves: nnCost, exact: true, unsupported: false };
      }

      // Precompute minimum outgoing edge from each node (towards another node or exit) for fast lower bound
      var minOut = new Int32Array(m);
      for (var u = 0; u < m; u++) {
        var mo = kToExit[sub[u]];
        for (var v = 0; v < m; v++) {
          if (u !== v && pairDist[sub[u]][sub[v]] < mo) mo = pairDist[sub[u]][sub[v]];
        }
        minOut[u] = mo;
      }

      var nodes = 0;
      var t0 = Date.now();
      var aborted = false;
      var bestTour = nnCost;
      var vis = new Uint8Array(m);

      function dfs(lastIdx, visitedCount, costSoFar, sumMinOutRem) {
        if (aborted) return;
        nodes++;
        if (nodes > BNB_NODE_LIMIT || (nodes % 4096 === 0 && Date.now() - t0 > BNB_TIME_LIMIT_MS)) {
          aborted = true;
          return;
        }
        if (visitedCount === m) {
          var tot = costSoFar + kToExit[sub[lastIdx]];
          if (tot < bestTour) bestTour = tot;
          return;
        }
        // Lower bound: costSoFar + remaining minOut sum (wait: includes exit edge for last node once)
        var lb = costSoFar + sumMinOutRem + (lastIdx >= 0 ? minOut[lastIdx] : 0);
        if (lb > maxMoves || lb >= bestTour) return;

        // Order unvisited candidates by nearest distance first to find feasible tour fast
        var cands = [];
        for (var nx = 0; nx < m; nx++) {
          if (vis[nx]) continue;
          var dEdge = lastIdx < 0 ? startToK[sub[nx]] : pairDist[sub[lastIdx]][sub[nx]];
          if (dEdge < INF && costSoFar + dEdge < maxMoves) cands.push({ nx: nx, d: dEdge });
        }
        cands.sort(function (x, y) { return x.d - y.d; });

        for (var c = 0; c < cands.length; c++) {
          var nxNode = cands[c].nx;
          var nextCost = costSoFar + cands[c].d;
          vis[nxNode] = 1;
          dfs(nxNode, visitedCount + 1, nextCost, sumMinOutRem - minOut[nxNode]);
          vis[nxNode] = 0;
          if (bestTour <= maxMoves || aborted) return;
        }
      }

      var totalMinOut = 0;
      for (var z = 0; z < m; z++) totalMinOut += minOut[z];
      dfs(-1, 0, 0, totalMinOut);

      if (bestTour <= maxMoves) {
        return { feasible: true, minMoves: bestTour, exact: true, unsupported: false };
      }
      if (aborted) {
        return {
          feasible: false,
          minMoves: null,
          exact: false,
          unsupported: true,
          reason: "Exact route check exceeded search budget for " + m + " chests."
        };
      }
      return { feasible: false, minMoves: bestTour, exact: true, unsupported: false };
    }

    var exact = k <= EXACT_MASK_LIMIT;
    var minTotal = null;
    var allReachableFeasible = false;

    if (!escapable) {
      allReachableFeasible = false;
    } else if (exact) {
      var size = 1 << k;
      var hkCost = new Int32Array(size * k).fill(INF);
      for (var i0 = 0; i0 < k; i0++) hkCost[(1 << i0) * k + i0] = startToK[i0];
      for (var mask = 1; mask < size; mask++) {
        var mBase = mask * k;
        for (var last = 0; last < k; last++) {
          if (!(mask & (1 << last))) continue;
          var cur = hkCost[mBase + last];
          if (cur >= INF) continue;
          for (var nx = 0; nx < k; nx++) {
            if (mask & (1 << nx)) continue;
            var step = pairDist[last][nx];
            if (step >= INF) continue;
            var nm = mask | (1 << nx);
            var nIdx = nm * k + nx;
            if (cur + step < hkCost[nIdx]) hkCost[nIdx] = cur + step;
          }
        }
      }
      minTotal = new Int32Array(size).fill(INF);
      minTotal[0] = startToExit;
      for (mask = 1; mask < size; mask++) {
        var bestM = INF;
        for (var l = 0; l < k; l++) {
          var c = hkCost[mask * k + l];
          if (c < INF && kToExit[l] < INF && c + kToExit[l] < bestM) bestM = c + kToExit[l];
        }
        minTotal[mask] = bestM;
      }
      allReachableFeasible = k === 0 ? escapable : (minTotal[size - 1] <= maxMoves);
    } else {
      // k > 16: check whether all k reachable chests can fit in a single tour
      var allIndices = [];
      for (var ai = 0; ai < k; ai++) allIndices.push(ai);
      var allRes = exactTspBnB(allIndices);
      allReachableFeasible = !!allRes.feasible;
    }

    function extractReachableIndices(items) {
      if (!escapable) return { ok: false, indices: [], mask: 0 };
      if (!Array.isArray(items) || !items.length) return { ok: true, indices: [], mask: 0 };
      var seen = Object.create(null);
      var indices = [];
      var mask = 0;
      for (var q = 0; q < items.length; q++) {
        var it = items[q];
        if (!it || typeof it.id !== "string") return { ok: false, indices: [], mask: 0 };
        var rIdx = idToReachIdx[it.id];
        if (rIdx === undefined) return { ok: false, indices: [], mask: 0 };
        if (!seen[rIdx]) {
          seen[rIdx] = true;
          indices.push(rIdx);
          if (exact) mask |= (1 << rIdx);
        }
      }
      return { ok: true, indices: indices, mask: mask };
    }

    function checkFeasibility(items) {
      if (!escapable) {
        return { feasible: false, exact: true, minMoves: startToExit, unsupported: false, reason: "Exit unreachable within maxMoves." };
      }
      var ex = extractReachableIndices(items);
      if (!ex.ok) {
        return { feasible: false, exact: true, minMoves: INF, unsupported: false, reason: "Contains chest unreachable within maxMoves." };
      }
      if (!ex.indices.length) {
        return { feasible: true, exact: true, minMoves: startToExit, unsupported: false };
      }
      if (allReachableFeasible) {
        if (exact) return { feasible: true, exact: true, minMoves: minTotal[ex.mask], unsupported: false };
        if (ex.indices.length <= EXACT_MASK_LIMIT) {
          return { feasible: true, exact: true, minMoves: heldKarpSubset(ex.indices), unsupported: false };
        }
        return { feasible: true, exact: true, minMoves: null, unsupported: false };
      }
      if (exact) {
        var mv = minTotal[ex.mask];
        return { feasible: mv <= maxMoves, exact: true, minMoves: mv, unsupported: false };
      }
      return exactTspBnB(ex.indices);
    }

    function isFeasible(items) {
      return checkFeasibility(items).feasible;
    }

    function minMovesForItems(items) {
      var res = checkFeasibility(items);
      return res.minMoves;
    }

    var plan = {
      valid: true,
      escapable: escapable,
      exact: exact,
      method: exact ? "HELD_KARP_BITMASK" : (allReachableFeasible ? "TSP_BNB_ALL_FIT" : "SCALABLE_TSP_BNB"),
      k: k,
      n: n,
      maxMoves: maxMoves,
      startToExit: startToExit,
      allReachableFeasible: allReachableFeasible,
      reachableChestIds: reachableIds,
      unreachableChestIds: unreachableIds,
      minTotalTable: minTotal,
      startToK: startToK,
      kToExit: kToExit,
      pairDist: pairDist,
      reachableItemsFrom: function (validItems) {
        return validItems.filter(function (it) { return idToReachIdx[it.id] !== undefined; });
      },
      isChestReachable: function (id) { return idToReachIdx[id] !== undefined; },
      checkFeasibility: checkFeasibility,
      minMovesForItems: minMovesForItems,
      isFeasible: isFeasible
    };

    // Attach internal reference so existing callers `{ isFeasible: buildRoutePlan(level).isFeasible }`
    // automatically benefit from exact scalable solving & honest unsupported detection.
    isFeasible._routePlan = plan;
    return plan;
  }

  /* ------------------------------------------------------------------ */
  /* Scalable Branch-and-Bound for k > 16 Route-Constrained Knapsack    */
  /* ------------------------------------------------------------------ */

  function solveLargeRouteKnapsack(reachableItems, capacity, plan) {
    var k = reachableItems.length;
    var maxMoves = plan.maxMoves;
    var startToK = plan.startToK;
    var kToExit = plan.kToExit;
    var pairDist = plan.pairDist;

    // Fractional knapsack upper bound on a subset of items
    var sortedByRatio = reachableItems.map(function (it, idx) {
      return { item: it, idx: idx, r: it.weight === 0 ? (it.value > 0 ? Infinity : 0) : it.value / it.weight };
    }).sort(function (a, b) { return b.r - a.r; });

    function upperBoundScore(allowedFlags) {
      var rem = capacity;
      var score = 0;
      for (var i = 0; i < sortedByRatio.length; i++) {
        var entry = sortedByRatio[i];
        if (!allowedFlags[entry.idx]) continue;
        var it = entry.item;
        if (it.weight === 0) {
          score += it.value;
        } else if (rem > EPS) {
          var take = Math.min(it.weight, rem);
          score += it.value * (take / it.weight);
          rem -= take;
        }
      }
      return score;
    }

    var bestRes = knapsack( [], capacity );
    var bestScore = 0;
    var bestMoves = plan.startToExit;
    var nodes = 0;
    var t0 = Date.now();
    var aborted = false;

    var visited = new Uint8Array(k);
    var curPicked = [];

    // Seed initial lower bound using greedy-by-value/distance path
    function evaluateSubset(itemsSubset, moves) {
      var res = knapsack(itemsSubset, capacity);
      if (res.maxScore > bestScore + 1e-9 || (Math.abs(res.maxScore - bestScore) <= 1e-9 && moves < bestMoves)) {
        bestScore = res.maxScore;
        bestMoves = moves;
        bestRes = res;
      }
    }

    function dfs(lastIdx, movesUsed) {
      if (aborted) return;
      nodes++;
      if (nodes > BNB_NODE_LIMIT || (nodes % 2048 === 0 && Date.now() - t0 > BNB_TIME_LIMIT_MS)) {
        aborted = true;
        return;
      }

      // Evaluate current route subset
      if (curPicked.length > 0) {
        var exitCost = movesUsed + kToExit[lastIdx];
        if (exitCost <= maxMoves) {
          evaluateSubset(curPicked, exitCost);
        } else {
          return;
        }
      }

      // Build candidate extensions & optimistic upper bound
      var allowed = new Uint8Array(k);
      var cands = [];
      for (var j = 0; j < k; j++) {
        if (visited[j]) {
          allowed[j] = 1;
          continue;
        }
        var step = lastIdx < 0 ? startToK[j] : pairDist[lastIdx][j];
        if (step >= INF) continue;
        if (movesUsed + step + kToExit[j] <= maxMoves) {
          allowed[j] = 1;
          cands.push({ idx: j, step: step, val: reachableItems[j].value });
        }
      }

      if (!cands.length) return;
      var ub = upperBoundScore(allowed);
      if (ub <= bestScore + 1e-9) return;

      // Branch highest value-per-step first
      cands.sort(function (a, b) {
        return (b.val / Math.max(1, b.step)) - (a.val / Math.max(1, a.step));
      });

      for (var c = 0; c < cands.length; c++) {
        var nx = cands[c].idx;
        var nextMoves = movesUsed + cands[c].step;
        visited[nx] = 1;
        curPicked.push(reachableItems[nx]);
        dfs(nx, nextMoves);
        curPicked.pop();
        visited[nx] = 0;
        if (aborted) return;
      }
    }

    dfs(-1, 0);

    if (aborted) {
      var unconstrained = knapsack(reachableItems, capacity);
      return {
        maxScore: null,
        totalValue: null,
        totalWeight: null,
        remainingCapacity: capacity,
        selectedItems: [],
        dpTable: [[0]],
        exact: false,
        routeConstrained: true,
        routeSupported: false,
        status: "UNSUPPORTED_SCALE",
        unsupportedReason: "Exact route-constrained optimization exceeded search budget (" + BNB_NODE_LIMIT +
          " states / " + BNB_TIME_LIMIT_MS + " ms) for " + k + " reachable chests under tight move limit (" +
          maxMoves + " moves). Unconstrained knapsack cannot be returned as route-feasible.",
        unconstrainedUpperBound: unconstrained.maxScore,
        timeComplexity: "O(k * R * C + B&B exponential worst-case)",
        spaceComplexity: "O(k^2 + n_w * W)"
      };
    }

    bestRes.exact = true;
    bestRes.routeConstrained = true;
    bestRes.routeSupported = true;
    bestRes.status = "OPTIMAL";
    bestRes.routeMoves = bestMoves;
    bestRes.timeComplexity = "O(k * R * C + B&B_states * n_w * W)";
    bestRes.spaceComplexity = "O(k^2 + n_w * W)";
    return bestRes;
  }

  /* ------------------------------------------------------------------ */
  /* Public solveDP Entrypoint                                          */
  /* ------------------------------------------------------------------ */

  function solveDP(items, maxCapacity, opts) {
    opts = opts || {};
    var capacity = Number(maxCapacity);
    var valid = (Array.isArray(items) ? items : []).filter(validItem).map(function (it) {
      return { id: it.id, name: it.name || String(it.id || ""), type: it.type, weight: Number(it.weight), value: Number(it.value) };
    });

    var baseEmpty = {
      maxScore: 0,
      totalValue: 0,
      totalWeight: 0,
      remainingCapacity: Number.isFinite(capacity) && capacity > 0 ? capacity : 0,
      selectedItems: [],
      dpTable: [[0]],
      dpMeta: { wholeCount: 0, divisibleCount: 0, freeCount: 0, scale: 1, W: 0, coarse: false },
      trace: null,
      exact: true,
      routeConstrained: false,
      routeSupported: true,
      status: "OPTIMAL",
      timeComplexity: "O(n * W)",
      spaceComplexity: "O(n * W)"
    };

    if (!Number.isFinite(capacity) || capacity <= 0 || !valid.length) {
      return baseEmpty;
    }

    // Resolve route plan if passed directly, attached to isFeasible, or via opts.level
    var routePlan = opts.routePlan || (typeof opts.isFeasible === "function" && opts.isFeasible._routePlan) || null;
    if (!routePlan && opts.level) {
      routePlan = buildRoutePlan(opts.level);
    }

    // Case 1: Unconstrained classic knapsack (no route constraint requested)
    if (!routePlan && typeof opts.isFeasible !== "function") {
      var plain = knapsack(valid, capacity, opts);
      plain.exact = true;
      plain.routeConstrained = false;
      plain.routeSupported = true;
      plain.status = "OPTIMAL";
      return plain;
    }

    // Case 2: Route-aware solver backed by buildRoutePlan
    if (routePlan) {
      if (!routePlan.escapable) {
        return Object.assign({}, baseEmpty, {
          escapable: false,
          routeConstrained: true,
          status: "UNESCAPABLE",
          routeMoves: routePlan.startToExit
        });
      }

      var reachableItems = routePlan.reachableItemsFrom(valid);
      if (!reachableItems.length) {
        return Object.assign({}, baseEmpty, {
          escapable: true,
          routeConstrained: true,
          status: "OPTIMAL",
          routeMoves: routePlan.startToExit,
          timeComplexity: "O(k * R * C)",
          spaceComplexity: "O(R * C)"
        });
      }

      // Fast exact path: if ALL individually reachable chests can be visited in one tour within maxMoves
      if (routePlan.allReachableFeasible) {
        var fullRes = knapsack(reachableItems, capacity, opts);
        fullRes.escapable = true;
        fullRes.exact = true;
        fullRes.routeConstrained = true;
        fullRes.routeSupported = true;
        fullRes.status = "OPTIMAL";
        fullRes.routeSubsetsEvaluated = 1;
        fullRes.routeMoves = routePlan.minMovesForItems(fullRes.selectedItems);
        fullRes.timeComplexity = routePlan.exact
          ? "O(k * R * C + k^2 * 2^k + " + fullRes.timeComplexity.slice(2, -1) + ")"
          : "O(k * R * C + TSP_BnB + " + fullRes.timeComplexity.slice(2, -1) + ")";
        fullRes.spaceComplexity = routePlan.exact
          ? "O(k * 2^k + n_w * W)"
          : "O(k^2 + n_w * W)";
        return fullRes;
      }

      // Exact Held-Karp bitmask DP over k <= 16 reachable chests using inclusion-maximal feasible subsets
      if (routePlan.exact) {
        var k = reachableItems.length;
        var minTotal = routePlan.minTotalTable;
        var maxMoves = routePlan.maxMoves;
        var size = 1 << k;

        // Collect all inclusion-maximal feasible masks
        var maximalMasks = [];
        for (var mask = 1; mask < size; mask++) {
          if (minTotal[mask] > maxMoves) continue;
          var isMaximal = true;
          for (var bit = 0; bit < k; bit++) {
            if (!(mask & (1 << bit)) && minTotal[mask | (1 << bit)] <= maxMoves) {
              isMaximal = false;
              break;
            }
          }
          if (isMaximal) maximalMasks.push(mask);
        }

        var best = null;
        var bestMoves = INF;
        var evaluatedLog = [];

        for (var mi = 0; mi < maximalMasks.length; mi++) {
          var mMask = maximalMasks[mi];
          var subset = [];
          for (var bi = 0; bi < k; bi++) {
            if (mMask & (1 << bi)) subset.push(reachableItems[bi]);
          }
          var cand = knapsack(subset, capacity, opts);
          var candMoves = routePlan.minMovesForItems(cand.selectedItems);
          evaluatedLog.push({
            subsetNames: subset.map(function (s) { return s.name; }),
            routeMoves: minTotal[mMask],
            chosenMoves: candMoves,
            score: cand.maxScore
          });
          if (!best || cand.maxScore > best.maxScore + 1e-9 ||
              (Math.abs(cand.maxScore - best.maxScore) <= 1e-9 && candMoves < bestMoves)) {
            best = cand;
            bestMoves = candMoves;
          }
        }

        if (!best) {
          best = Object.assign({}, baseEmpty, { routeMoves: routePlan.startToExit });
        }
        best.escapable = true;
        best.exact = true;
        best.routeConstrained = true;
        best.routeSupported = true;
        best.status = "OPTIMAL";
        best.routeMoves = bestMoves;
        best.routeSubsetsEvaluated = maximalMasks.length;
        best.routeSubsetLog = evaluatedLog;
        best.timeComplexity = "O(k * R * C + k^2 * 2^k + M * n_w * W)";
        best.spaceComplexity = "O(k * 2^k + n_w * W)";
        return best;
      }

      // Scalable exact B&B when k > 16 and route constraint binds
      return solveLargeRouteKnapsack(reachableItems, capacity, routePlan);
    }

    // Case 3: Arbitrary custom opts.isFeasible callback without routePlan
    var n = valid.length;
    if (n > 14) {
      // Never silently return unconstrained knapsack as route-feasible!
      var unconstrainedBound = knapsack(valid, capacity);
      return {
        maxScore: null,
        totalValue: null,
        totalWeight: null,
        remainingCapacity: capacity,
        selectedItems: [],
        dpTable: [[0]],
        exact: false,
        routeConstrained: true,
        routeSupported: false,
        status: "UNSUPPORTED_SCALE",
        unsupportedReason: "Custom isFeasible callback requires exhaustive subset check, which exceeds the 14-item limit without a buildRoutePlan(level) route plan.",
        unconstrainedUpperBound: unconstrainedBound.maxScore,
        timeComplexity: "O(2^n * n_w * W) [unsupported > 14]",
        spaceComplexity: "O(n_w * W)"
      };
    }

    var customBest = null;
    for (var cm = 0; cm < (1 << n); cm++) {
      var sub = valid.filter(function (_, idx) { return cm & (1 << idx); });
      if (!opts.isFeasible(sub)) continue;
      var cr = knapsack(sub, capacity, opts);
      if (!customBest || cr.maxScore > customBest.maxScore + 1e-9) {
        customBest = cr;
      }
    }
    if (!customBest) customBest = Object.assign({}, baseEmpty);
    customBest.exact = true;
    customBest.routeConstrained = true;
    customBest.routeSupported = true;
    customBest.status = "OPTIMAL";
    customBest.timeComplexity = "O(2^n * n_w * W)";
    customBest.spaceComplexity = "O(n_w * W)";
    return customBest;
  }

  root.solveDP = solveDP;
  root.buildRoutePlan = buildRoutePlan;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { solveDP: solveDP, buildRoutePlan: buildRoutePlan, knapsack: knapsack };
  }
})(typeof window !== "undefined" ? window : globalThis);
