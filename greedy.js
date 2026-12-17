/*
 * greedy.js - Greedy solver (value/weight ratio, fractional for DIVISIBLE, all-or-nothing for WHOLE)
 *
 * window.solveGreedy(items, maxCapacity, opts?)
 *   -> { score, totalValue, totalWeight, remainingCapacity, pickedItems, skippedItems,
 *        timeComplexity, spaceComplexity, routeConstrained, steps }
 *
 *   opts.isFeasible(itemsTakenSoFarPlusCandidate) (optional) vetoes items the player could not
 *   route to within the move limit. Without it, this is the textbook fractional/mixed greedy solver.
 *   opts.trace (optional boolean): when true (default true for interactive lab), records every
 *   sorting & selection decision in `steps`.
 */
(function (root) {
  "use strict";

  var EPS = 1e-9;

  function round6(n) {
    return Math.round(n * 1e6) / 1e6;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function normalizeItem(it, origIndex) {
    if (!it || (it.type !== "WHOLE" && it.type !== "DIVISIBLE")) return null;
    var w = Number(it.weight);
    var v = Number(it.value);
    if (!Number.isFinite(w) || w < 0 || !Number.isFinite(v) || v < 0) return null;
    return {
      id: it.id,
      name: it.name || String(it.id || "Item " + (origIndex + 1)),
      type: it.type,
      weight: w,
      value: v,
      _origIndex: origIndex
    };
  }

  function ratio(it) {
    if (it.weight === 0) return it.value > 0 ? Infinity : 0;
    return it.value / it.weight;
  }

  function solveGreedy(items, maxCapacity, opts) {
    opts = opts || {};
    var hasFeasibility = typeof opts.isFeasible === "function";
    var timeComp = hasFeasibility ? "O(n log n + n * R)" : "O(n log n)";
    var spaceComp = "O(n)";

    var empty = {
      score: 0,
      totalValue: 0,
      totalWeight: 0,
      remainingCapacity: Math.max(0, Number.isFinite(Number(maxCapacity)) ? Number(maxCapacity) : 0),
      pickedItems: [],
      skippedItems: [],
      sortedOrder: [],
      steps: [],
      timeComplexity: timeComp,
      spaceComplexity: spaceComp,
      routeConstrained: hasFeasibility
    };

    var capacity = Number(maxCapacity);
    if (!Array.isArray(items) || !Number.isFinite(capacity) || capacity <= 0) {
      return empty;
    }

    var normalized = [];
    for (var k = 0; k < items.length; k++) {
      var norm = normalizeItem(items[k], k);
      if (norm) normalized.push(norm);
    }

    if (!normalized.length) return empty;

    // Sort by value/weight ratio descending; break ties cleanly by original index for determinism.
    var sorted = normalized.slice().sort(function (a, b) {
      var ra = ratio(a), rb = ratio(b);
      if (rb !== ra) return rb > ra ? 1 : -1;
      return a._origIndex - b._origIndex;
    });

    var sortedOrder = sorted.map(function (it) {
      return {
        id: it.id,
        name: it.name,
        type: it.type,
        weight: it.weight,
        value: it.value,
        ratio: it.weight === 0 ? (it.value > 0 ? Infinity : 0) : round6(it.value / it.weight)
      };
    });

    var remaining = capacity;
    var totalValue = 0;
    var totalWeight = 0;
    var picked = [];
    var skipped = [];
    var steps = [];
    var wantTrace = opts.trace !== false;

    for (var i = 0; i < sorted.length; i++) {
      var item = sorted[i];
      var itemRatio = ratio(item);
      var remBefore = round6(Math.max(0, remaining));
      var decision = "";
      var reason = "";
      var fraction = 0;
      var takenW = 0;
      var takenV = 0;

      if (item.value <= EPS) {
        decision = "SKIP_ZERO_VALUE";
        reason = item.name + " has 0 value, so taking it adds no score" + (hasFeasibility ? " and could waste moves." : ".");
      } else if (remaining <= EPS && item.weight > 0) {
        decision = "SKIP_FULL";
        reason = "Backpack is already full (" + round2(remBefore) + " kg left), so " + item.name + " cannot fit.";
      } else if (item.weight === 0) {
        fraction = 1;
      } else if (item.type === "WHOLE") {
        if (item.weight <= remaining + EPS) {
          fraction = 1;
        } else {
          decision = "SKIP_OVERWEIGHT";
          reason = item.name + " is WHOLE (" + round2(item.weight) + " kg) and exceeds remaining capacity (" + round2(remBefore) + " kg).";
        }
      } else {
        fraction = Math.min(1, remaining / item.weight);
      }

      if (fraction > 0) {
        if (hasFeasibility && !opts.isFeasible(picked.concat(item))) {
          decision = "SKIP_ROUTE";
          reason = item.name + " cannot be visited and escaped within the remaining dungeon move limit.";
          fraction = 0;
        }
      }

      if (fraction > 0) {
        takenW = item.weight === 0 ? 0 : (fraction >= 1 - EPS ? item.weight : round6(item.weight * fraction));
        if (takenW > remaining && takenW <= remaining + EPS) takenW = remaining;
        var trueFrac = item.weight === 0 ? 1 : (fraction >= 1 - EPS ? 1 : takenW / item.weight);
        takenV = trueFrac === 1 ? item.value : item.value * trueFrac;

        var entry = {
          id: item.id,
          name: item.name,
          weight: item.weight,
          value: item.value,
          type: item.type,
          fraction: Number(trueFrac.toFixed(4)),
          takenWeight: Number(takenW.toFixed(4)),
          takenValue: Number(takenV.toFixed(4))
        };
        picked.push(entry);

        totalWeight = round6(Math.min(capacity, totalWeight + takenW));
        remaining = round6(Math.max(0, capacity - totalWeight));
        totalValue += takenV;

        if (trueFrac >= 1 - EPS) {
          decision = item.weight === 0 ? "TAKE_FREE" : "TAKE_FULL";
          reason = "Selected full " + item.name + " (ratio " + (itemRatio === Infinity ? "free" : itemRatio.toFixed(2)) +
            "/kg): +" + round2(takenW) + " kg, +" + round2(takenV) + " pts. " + round2(remaining) + " kg left.";
        } else {
          decision = "TAKE_FRACTION";
          reason = item.name + " is DIVISIBLE: scooped " + Math.round(trueFrac * 1000) / 10 + "% (" +
            round2(takenW) + " / " + round2(item.weight) + " kg) to fill remaining capacity for +" + round2(takenV) + " pts.";
        }
      } else {
        skipped.push({
          id: item.id,
          name: item.name,
          weight: item.weight,
          value: item.value,
          type: item.type,
          reasonCode: decision,
          reason: reason
        });
      }

      if (wantTrace) {
        steps.push({
          stepIndex: i + 1,
          item: {
            id: item.id,
            name: item.name,
            type: item.type,
            weight: item.weight,
            value: item.value,
            ratio: itemRatio === Infinity ? Infinity : round6(itemRatio)
          },
          decision: decision,
          reason: reason,
          fraction: Number((fraction || 0).toFixed(4)),
          takenWeight: Number(takenW.toFixed(4)),
          takenValue: Number(takenV.toFixed(4)),
          remainingBefore: remBefore,
          remainingAfter: round6(Math.max(0, remaining)),
          totalWeightAfter: round6(totalWeight),
          totalValueAfter: round2(totalValue),
          pickedSnapshot: picked.slice()
        });
      }
    }

    return {
      score: round2(totalValue),
      totalValue: round2(totalValue),
      totalWeight: Number(Math.min(totalWeight, capacity).toFixed(4)),
      remainingCapacity: Number(Math.max(0, capacity - totalWeight).toFixed(4)),
      pickedItems: picked,
      skippedItems: skipped,
      sortedOrder: sortedOrder,
      steps: steps,
      timeComplexity: timeComp,
      spaceComplexity: spaceComp,
      routeConstrained: hasFeasibility
    };
  }

  root.solveGreedy = solveGreedy;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { solveGreedy: solveGreedy };
  }
})(typeof window !== "undefined" ? window : globalThis);
