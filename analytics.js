/*
 * analytics.js - Achievement Evaluator & Performance Analytics Engine
 * Computes genuine warm-up + median micro-benchmarks, optimality metrics,
 * custom SVG comparison charts, and complexity breakdowns.
 */
(function (root) {
  "use strict";

  var EPS = 1e-6;

  var ACHIEVEMENTS = [
    {
      id: "first_escape",
      title: "First Escape",
      tier: "Bronze",
      desc: "Escape any dungeon vault alive before your moves expire.",
      check: function (data) { return data.stats.totalEscapes >= 1; }
    },
    {
      id: "optimal_collector",
      title: "Master Loot Collector",
      tier: "Gold",
      desc: "Match the Smart Treasure Hunt's highest possible score in any dungeon.",
      check: function (data) {
        return Object.keys(data.levelRecords).some(function (k) { return data.levelRecords[k].optimalCleared; });
      }
    },
    {
      id: "perfect_escape",
      title: "Perfect Escape",
      tier: "Gold",
      desc: "Match the top treasure score while keeping at least 25% of your moves spare.",
      check: function (data, ctx) {
        if (ctx && ctx.won && ctx.matchedOptimal && ctx.maxMoves > 0 && (ctx.movesLeft / ctx.maxMoves) >= 0.25) return true;
        return !!data.achievements.perfect_escape;
      }
    },
    {
      id: "greedy_challenger",
      title: "Smart Strategist",
      tier: "Emerald",
      desc: "Outscore the Quick Treasure Hunt on a tricky multi-chest vault.",
      check: function (data) {
        return Object.keys(data.levelRecords).some(function (k) { return data.levelRecords[k].beatGreedy; });
      }
    },
    {
      id: "efficient_explorer",
      title: "Swift Explorer",
      tier: "Bronze",
      desc: "Reach the exit portal with at least half of your starting moves remaining.",
      check: function (data, ctx) {
        if (ctx && ctx.won && ctx.maxMoves > 0 && (ctx.movesLeft / ctx.maxMoves) >= 0.5) return true;
        var levels = root.DUNGEON_LEVELS || [];
        return levels.some(function (lv) {
          var rec = data.levelRecords[String(lv.id)];
          return rec && rec.cleared && (rec.bestMovesLeft / lv.maxMoves) >= 0.5;
        });
      }
    },
    {
      id: "treasure_hunter",
      title: "Treasure Hunter",
      tier: "Gold",
      desc: "Collect 100 or more cumulative treasure points across successful escapes.",
      check: function (data) { return data.stats.cumulativeScore >= 100; }
    },
    {
      id: "master_strategist",
      title: "Grand Vault Champion",
      tier: "Mythic",
      desc: "Achieve the Smart Treasure Hunt's top score in every dungeon realm.",
      check: function (data) {
        var levels = root.DUNGEON_LEVELS || [];
        return levels.length > 0 && levels.every(function (lv) {
          var rec = data.levelRecords[String(lv.id)];
          return rec && rec.optimalCleared;
        });
      }
    },
    {
      id: "algorithm_scholar",
      title: "Curious Explorer",
      tier: "Cyan",
      desc: "Peek inside both Quick Treasure Hunt and Smart Treasure Hunt guides in Behind the Game.",
      check: function (data) {
        return !!(data.stats.greedyVisitedInLab && data.stats.dpVisitedInLab);
      }
    }
  ];

  function evaluateAchievements(context) {
    if (!root.DungeonStorage) return [];
    var data = root.DungeonStorage.getFullData();
    var newlyUnlocked = [];
    ACHIEVEMENTS.forEach(function (ach) {
      if (data.achievements[ach.id]) return;
      if (ach.check(data, context)) {
        var added = root.DungeonStorage.unlockAchievement(ach.id, context && context.levelName ? context.levelName : "");
        if (added) newlyUnlocked.push(ach);
      }
    });
    return newlyUnlocked;
  }

  function renderMedalSVG(tier, unlocked) {
    var color = !unlocked ? "#5e584f" :
      tier === "Mythic" ? "#EBD08B" :
      tier === "Gold" ? "#D4A64A" :
      tier === "Emerald" ? "#57D197" :
      tier === "Cyan" ? "#7DD1E0" : "#C98A52";
    return '<svg viewBox="0 0 36 36" width="28" height="28" aria-hidden="true">' +
      '<polygon points="18,3 22.4,12 32.2,13.4 25.1,20.3 26.8,30 18,25.4 9.2,30 10.9,20.3 3.8,13.4 13.6,12" ' +
      'fill="' + (unlocked ? color : "none") + '" fill-opacity="' + (unlocked ? "0.24" : "0") + '" ' +
      'stroke="' + color + '" stroke-width="2" stroke-linejoin="round"/></svg>';
  }

  function renderAchievementsView() {
    var grid = document.getElementById("achievementsGrid");
    var badge = document.getElementById("achCounterBadge");
    if (!grid || !root.DungeonStorage) return;

    var data = root.DungeonStorage.getFullData();
    var unlockedCount = 0;
    grid.textContent = "";

    ACHIEVEMENTS.forEach(function (ach) {
      var rec = data.achievements[ach.id];
      var unlocked = !!rec;
      if (unlocked) unlockedCount++;

      var card = document.createElement("article");
      card.className = "ach-card" + (unlocked ? " unlocked" : "");
      card.innerHTML =
        '<div class="ach-medal">' + renderMedalSVG(ach.tier, unlocked) + "</div>" +
        '<div style="flex:1">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
            '<h3 style="font-size:0.98rem;color:' + (unlocked ? "var(--gold-bright)" : "var(--text-stone)") + '">' + ach.title + "</h3>" +
            '<span class="badge ' + (unlocked ? "emerald" : "stone") + '">' + (unlocked ? "Unlocked" : ach.tier) + "</span>" +
          "</div>" +
          '<p class="note small" style="margin-top:5px">' + ach.desc + "</p>" +
          (unlocked && rec.unlockedAt
            ? '<p class="num small muted" style="margin-top:6px;font-size:0.72rem">Earned ' + new Date(rec.unlockedAt).toLocaleDateString() + "</p>"
            : "") +
        "</div>";
      grid.appendChild(card);
    });

    if (badge) {
      badge.textContent = unlockedCount + " / " + ACHIEVEMENTS.length + " Unlocked";
      badge.className = "badge " + (unlockedCount === ACHIEVEMENTS.length ? "emerald" : "");
    }
  }

  /* ------------------------------------------------------------------ */
  /* Empirical Micro-Benchmarking (Warm-up + Median Timing)             */
  /* ------------------------------------------------------------------ */

  function measureMedian(fn, samples, batchSize) {
    samples = samples || 25;
    batchSize = batchSize || 40;
    var perf = root.performance || Date;
    var result = null;
    // Warm-up passes
    for (var w = 0; w < 5; w++) result = fn();

    var timings = [];
    for (var s = 0; s < samples; s++) {
      var t0 = perf.now();
      for (var b = 0; b < batchSize; b++) {
        result = fn();
      }
      var elapsed = (perf.now() - t0) / batchSize;
      timings.push(elapsed);
    }
    timings.sort(function (a, b) { return a - b; });
    var mid = Math.floor(timings.length / 2);
    var medianMs = timings.length % 2 === 0 ? (timings[mid - 1] + timings[mid]) / 2 : timings[mid];
    return {
      result: result,
      medianMs: medianMs,
      minMs: timings[0],
      maxMs: timings[timings.length - 1],
      samples: samples,
      batchSize: batchSize
    };
  }

  function fmtMs(ms) {
    if (!Number.isFinite(ms)) return "N/A";
    if (ms < 0.001) return (ms * 1000).toFixed(2) + " us";
    if (ms < 1) return ms.toFixed(4) + " ms";
    return ms.toFixed(2) + " ms";
  }

  function fmtNum(n) {
    if (n == null || !Number.isFinite(n)) return "N/A";
    return String(Math.round(n * 100) / 100);
  }

  function escapeXml(str) {
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function buildScoreBarChartSVG(entries) {
    var maxVal = Math.max(1, entries.reduce(function (m, e) { return Math.max(m, e.val || 0); }, 0));
    var w = 480, h = 200, padL = 94, padR = 168, barH = 26, gap = 22, topY = 34;
    var plotW = w - padL - padR;

    var rows = entries.map(function (e, idx) {
      var y = topY + idx * (barH + gap);
      var bw = Math.max(0, ((e.val || 0) / maxVal) * plotW);
      return '<g>' +
        '<text x="' + (padL - 10) + '" y="' + (y + 17) + '" text-anchor="end" fill="#D6CBB4" font-size="12" font-family="Plus Jakarta Sans, sans-serif">' + escapeXml(e.label) + '</text>' +
        '<rect x="' + padL + '" y="' + y + '" width="' + plotW + '" height="' + barH + '" rx="5" fill="#12100E" stroke="#332E29"/>' +
        '<rect x="' + padL + '" y="' + y + '" width="' + bw.toFixed(1) + '" height="' + barH + '" rx="5" fill="' + e.color + '"/>' +
        '<text x="' + (w - 14) + '" y="' + (y + 17) + '" text-anchor="end" fill="#F2EAD7" font-size="11.5" font-weight="700" font-family="JetBrains Mono, monospace">' + escapeXml(e.text) + '</text>' +
        '</g>';
    }).join("");

    return '<svg class="chart-svg" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="Score comparison bar chart">' +
      '<rect x="0" y="0" width="' + w + '" height="' + h + '" rx="10" fill="#110F0E" stroke="#2D2823"/>' +
      '<text x="16" y="20" fill="#EBD08B" font-size="12" font-family="Cinzel, serif" font-weight="700">Score &amp; Capacity Comparison</text>' +
      rows + "</svg>";
  }

  function buildMultiLevelChartSVG(levelMetrics) {
    var w = 440, h = 200, padL = 42, padB = 34, padT = 30, padR = 16;
    var plotW = w - padL - padR, plotH = h - padT - padB;
    var maxScore = Math.max(10, levelMetrics.reduce(function (m, x) { return Math.max(m, x.dp || 0, x.greedy || 0, x.player || 0); }, 0));
    var groupW = plotW / Math.max(1, levelMetrics.length);
    var bw = Math.min(20, groupW * 0.24);

    var gridLines = [0, 0.5, 1].map(function (frac) {
      var gy = padT + plotH * (1 - frac);
      var label = Math.round(maxScore * frac);
      return '<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (w - padR) + '" y2="' + gy.toFixed(1) + '" stroke="#2B2622" stroke-dasharray="3 3"/>' +
        '<text x="' + (padL - 6) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end" fill="#9C9486" font-size="10" font-family="JetBrains Mono, monospace">' + label + "</text>";
    }).join("");

    var groups = levelMetrics.map(function (m, i) {
      var cx = padL + groupW * i + groupW / 2;
      function bar(val, offset, color) {
        var bh = Math.max(0, ((val || 0) / maxScore) * plotH);
        return '<rect x="' + (cx + offset).toFixed(1) + '" y="' + (padT + plotH - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="3" fill="' + color + '"/>';
      }
      return '<g>' +
        bar(m.player, -bw * 1.6, "#4CA3B3") +
        bar(m.greedy, -bw * 0.5, "#D4A64A") +
        bar(m.dp, bw * 0.6, "#2EA06C") +
        '<text x="' + cx.toFixed(1) + '" y="' + (h - 12) + '" text-anchor="middle" fill="#D6CBB4" font-size="11" font-family="JetBrains Mono, monospace">L' + m.id + "</text>" +
        "</g>";
    }).join("");

    var legend = '<g transform="translate(220,16)" font-size="10" font-family="Plus Jakarta Sans, sans-serif">' +
      '<rect x="0" y="-8" width="8" height="8" rx="2" fill="#4CA3B3"/><text x="12" y="0" fill="#D6CBB4">Best Run</text>' +
      '<rect x="68" y="-8" width="8" height="8" rx="2" fill="#D4A64A"/><text x="80" y="0" fill="#D6CBB4">Greedy</text>' +
      '<rect x="130" y="-8" width="8" height="8" rx="2" fill="#2EA06C"/><text x="142" y="0" fill="#D6CBB4">DP Opt</text>' +
      "</g>";

    return '<svg class="chart-svg" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="Cross-level score chart">' +
      '<rect x="0" y="0" width="' + w + '" height="' + h + '" rx="10" fill="#110F0E" stroke="#2D2823"/>' +
      '<text x="16" y="18" fill="#EBD08B" font-size="12" font-family="Cinzel, serif" font-weight="700">Realm Score Profile</text>' +
      legend + gridLines + groups + "</svg>";
  }

  function renderAnalyticsView(levelIdx) {
    var container = document.getElementById("analyticsRoot");
    var select = document.getElementById("analyticsLevelSelect");
    var levels = root.DUNGEON_LEVELS || [];
    if (!container || !levels.length) return;

    if (select && !select.options.length) {
      levels.forEach(function (lv, idx) {
        var opt = document.createElement("option");
        opt.value = String(idx);
        opt.textContent = lv.name;
        select.appendChild(opt);
      });
    }
    var idx = typeof levelIdx === "number" ? levelIdx : (select ? parseInt(select.value, 10) || 0 : 0);
    if (select) select.value = String(idx);

    var level = levels[idx];
    var data = root.DungeonStorage ? root.DungeonStorage.getFullData() : { levelRecords: {} };
    var rec = data.levelRecords[String(level.id)] || null;

    var plan = root.buildRoutePlan(level);
    var routeBench = measureMedian(function () { return root.buildRoutePlan(level); }, 15, 10);
    var greedyBench = measureMedian(function () {
      return root.solveGreedy(level.chests, level.maxCapacity, { isFeasible: plan.isFeasible, trace: false });
    }, 25, 40);
    var dpBench = measureMedian(function () {
      return root.solveDP(level.chests, level.maxCapacity, { isFeasible: plan.isFeasible, routePlan: plan, trace: false });
    }, 25, 30);

    var greedy = greedyBench.result;
    var dp = dpBench.result;
    var playerScore = rec ? rec.bestScore : null;
    var playerWeight = rec ? rec.bestWeight : 0;
    var dpScore = dp && dp.maxScore != null ? dp.maxScore : null;
    var optPct = (playerScore != null && dpScore > 0) ? Math.round((playerScore / dpScore) * 100) + "%" : "Not cleared";
    var dpUtil = dp && dp.totalWeight != null ? Math.round((dp.totalWeight / level.maxCapacity) * 100) + "%" : "N/A";
    var gUtil = greedy ? Math.round((greedy.totalWeight / level.maxCapacity) * 100) + "%" : "N/A";

    var allLevelMetrics = levels.map(function (lv) {
      var p = root.buildRoutePlan(lv);
      var g = root.solveGreedy(lv.chests, lv.maxCapacity, { isFeasible: p.isFeasible, trace: false });
      var d = root.solveDP(lv.chests, lv.maxCapacity, { isFeasible: p.isFeasible, routePlan: p, trace: false });
      var r = data.levelRecords[String(lv.id)];
      return { id: lv.id, player: r ? r.bestScore : 0, greedy: g.score, dp: d.maxScore || 0 };
    });

    var barChart = buildScoreBarChartSVG([
      { label: "Player Best", val: playerScore || 0, color: "#4CA3B3", text: playerScore != null ? fmtNum(playerScore) + " pts" : "0 pts (unplayed)" },
      { label: "Greedy", val: greedy.score, color: "#D4A64A", text: fmtNum(greedy.score) + " pts (" + gUtil + " cap)" },
      { label: "DP Optimal", val: dpScore || 0, color: "#2EA06C", text: dpScore != null ? fmtNum(dpScore) + " pts (" + dpUtil + " cap)" : "Unsupported" }
    ]);
    var multiChart = buildMultiLevelChartSVG(allLevelMetrics);

    function listTags(arr) {
      if (!arr || !arr.length) return '<span class="muted small">None</span>';
      return arr.map(function (x) {
        return "<span>" + escapeXml(x.name) + (x.fraction < 1 ? " (" + Math.round(x.fraction * 100) + "%)" : "") + "</span>";
      }).join("");
    }

    container.innerHTML =
      '<div class="kpi-grid">' +
        '<div class="kpi-card"><span class="k-label">Your Best Score</span><strong class="k-val cyan">' + (playerScore != null ? fmtNum(playerScore) + " pts" : "—") + '</strong><span class="small muted">' + (rec && rec.cleared ? "Optimality: " + optPct : "Complete realm to record") + '</span></div>' +
        '<div class="kpi-card"><span class="k-label">Greedy Heuristic</span><strong class="k-val gold">' + fmtNum(greedy.score) + ' pts</strong><span class="small muted">Satchel: ' + fmtNum(greedy.totalWeight) + " / " + level.maxCapacity + ' kg (' + gUtil + ')</span></div>' +
        '<div class="kpi-card"><span class="k-label">DP Route-Optimal</span><strong class="k-val emerald">' + (dpScore != null ? fmtNum(dpScore) + " pts" : "Unsupported") + '</strong><span class="small muted">Satchel: ' + fmtNum(dp.totalWeight) + " / " + level.maxCapacity + ' kg (' + dpUtil + ')</span></div>' +
        '<div class="kpi-card"><span class="k-label">Median Solver Time</span><strong class="k-val">' + fmtMs(dpBench.medianMs) + '</strong><span class="small muted">Greedy: ' + fmtMs(greedyBench.medianMs) + " · Route: " + fmtMs(routeBench.medianMs) + '</span></div>' +
      "</div>" +

      '<div class="charts-grid">' +
        '<div class="rpg-panel">' + barChart + "</div>" +
        '<div class="rpg-panel">' + multiChart + "</div>" +
      "</div>" +

      '<div class="rpg-panel" style="margin-bottom:18px">' +
        '<div class="panel-heading"><h3>Selected Items &amp; Utilization Breakdown</h3><span class="badge stone">Benchmark: 25 median samples (after 5 warm-ups)</span></div>' +
        '<div class="cmp-grid">' +
          '<div class="cmp-card you"><h3>Your Best Run</h3><div class="kv-row"><span>Weight Used</span><b>' + (rec ? fmtNum(playerWeight) : "0") + " / " + level.maxCapacity + ' kg</b></div><div class="pills">' + listTags(rec ? rec.lastItems : []) + "</div></div>" +
          '<div class="cmp-card greedy"><h3>Greedy Selection</h3><div class="kv-row"><span>Weight Used</span><b>' + fmtNum(greedy.totalWeight) + " / " + level.maxCapacity + ' kg</b></div><div class="pills">' + listTags(greedy.pickedItems) + "</div></div>" +
          '<div class="cmp-card dp"><h3>DP Optimal Selection</h3><div class="kv-row"><span>Weight Used</span><b>' + fmtNum(dp.totalWeight) + " / " + level.maxCapacity + ' kg</b></div><div class="pills">' + listTags(dp.selectedItems) + "</div></div>" +
        "</div>" +
      "</div>" +

      '<div class="rpg-panel slate">' +
        '<div class="panel-heading"><h3>Theoretical Asymptotic Complexity vs Browser Execution Time</h3><span class="badge cyan">Honest Runtime Accounting</span></div>' +
        '<div class="data-table-wrap">' +
          '<table class="data-table">' +
            "<thead><tr><th>Algorithm Stage</th><th>Theoretical Time Complexity</th><th>Theoretical Space Complexity</th><th>Median Browser Time</th><th>Measured Range</th></tr></thead>" +
            "<tbody>" +
              '<tr><td><b>Greedy (Route-Checked)</b></td><td class="num">' + escapeXml(greedy.timeComplexity) + '</td><td class="num">' + escapeXml(greedy.spaceComplexity) + '</td><td class="num gold">' + fmtMs(greedyBench.medianMs) + '</td><td class="num muted">' + fmtMs(greedyBench.minMs) + " – " + fmtMs(greedyBench.maxMs) + "</td></tr>" +
              '<tr><td><b>BFS + Held-Karp Route Plan</b></td><td class="num">O(k * R * C + k^2 * 2^k)</td><td class="num">O(R * C + k * 2^k)</td><td class="num cyan">' + fmtMs(routeBench.medianMs) + '</td><td class="num muted">' + fmtMs(routeBench.minMs) + " – " + fmtMs(routeBench.maxMs) + "</td></tr>" +
              '<tr><td><b>Mixed DP + Route Feasibility</b></td><td class="num">' + escapeXml(dp.timeComplexity) + '</td><td class="num">' + escapeXml(dp.spaceComplexity) + '</td><td class="num emerald">' + fmtMs(dpBench.medianMs) + '</td><td class="num muted">' + fmtMs(dpBench.minMs) + " – " + fmtMs(dpBench.maxMs) + "</td></tr>" +
            "</tbody>" +
          "</table>" +
        "</div>" +
        '<p class="note small" style="margin-top:10px">Note: JavaScript browsers intentionally coarsen high-resolution timers (~5-100 us) against timing side-channels and do not expose exact per-call heap allocation bytes, so memory is reported analytically via space complexity while timings reflect real batched <code class="mono">performance.now()</code> medians.</p>' +
      "</div>";
  }

  root.DungeonAnalytics = {
    ACHIEVEMENTS: ACHIEVEMENTS,
    evaluateAchievements: evaluateAchievements,
    renderAchievementsView: renderAchievementsView,
    renderAnalyticsView: renderAnalyticsView,
    measureMedian: measureMedian,
    buildScoreBarChartSVG: buildScoreBarChartSVG,
    fmtMs: fmtMs,
    EPS: EPS
  };
})(typeof window !== "undefined" ? window : globalThis);
