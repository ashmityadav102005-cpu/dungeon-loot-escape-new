/*
 * lab.js - Interactive DAA Algorithm Lab
 * Powered directly by window.solveGreedy, window.solveDP, and window.buildRoutePlan.
 * Sections: A. Greedy Visualizer, B. Interactive DP Table & Mixed Sweep, C. Greedy vs DP Comparison.
 */
(function (root) {
  "use strict";

  var EPS = 1e-6;

  var state = {
    activeTab: "compare",
    sourceKey: "level:0", // "level:<idx>" | "sandbox"
    routeMode: "route",   // "route" | "classic"
    sandboxCap: 10,
    sandboxItems: [
      { id: "sb1", name: "Royal Crown", type: "WHOLE", weight: 6, value: 30 },
      { id: "sb2", name: "Silver Goblet", type: "WHOLE", weight: 5, value: 24 },
      { id: "sb3", name: "Ruby Chalice", type: "WHOLE", weight: 5, value: 24 }
    ],
    greedyStep: 0,
    greedyTimer: null,
    dpStep: 0,
    dpPhase: "table", // "table" | "sweep" | "backtrack"
    dpTimer: null,
    lastComputed: null
  };

  function $(id) { return document.getElementById(id); }
  function fmt(n) { return n == null || !Number.isFinite(n) ? "N/A" : String(Math.round(n * 100) / 100); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function stopTimers() {
    if (state.greedyTimer) { clearInterval(state.greedyTimer); state.greedyTimer = null; }
    if (state.dpTimer) { clearInterval(state.dpTimer); state.dpTimer = null; }
  }

  function getScenario() {
    var levels = root.DUNGEON_LEVELS || [];
    if (state.sourceKey === "sandbox") {
      return {
        isLevel: false,
        title: "Custom Sandbox",
        items: state.sandboxItems.map(function (it) { return Object.assign({}, it); }),
        capacity: state.sandboxCap,
        level: null
      };
    }
    var idx = parseInt(state.sourceKey.split(":")[1], 10) || 0;
    var lv = levels[idx] || levels[0];
    return {
      isLevel: true,
      title: lv.name,
      items: lv.chests.map(function (c) { return Object.assign({}, c); }),
      capacity: lv.maxCapacity,
      level: lv
    };
  }

  function computeBoth() {
    stopTimers();
    var sc = getScenario();
    var useRoute = state.routeMode === "route" && sc.isLevel && sc.level;
    var plan = useRoute ? root.buildRoutePlan(sc.level) : null;
    var optsGreedy = plan ? { isFeasible: plan.isFeasible, trace: true } : { trace: true };
    var optsDP = plan ? { isFeasible: plan.isFeasible, routePlan: plan, trace: true } : { trace: true };

    var greedy = root.solveGreedy(sc.items, sc.capacity, optsGreedy);
    var dp = root.solveDP(sc.items, sc.capacity, optsDP);

    state.lastComputed = { scenario: sc, plan: plan, useRoute: !!useRoute, greedy: greedy, dp: dp };
    state.greedyStep = 0;
    state.dpStep = 0;
    return state.lastComputed;
  }

  function populateSources() {
    var sel = $("labSourceSelect");
    if (!sel) return;
    var prev = sel.value || state.sourceKey;
    sel.textContent = "";
    (root.DUNGEON_LEVELS || []).forEach(function (lv, idx) {
      var opt = document.createElement("option");
      opt.value = "level:" + idx;
      opt.textContent = lv.name + " (Cap " + lv.maxCapacity + " kg)";
      sel.appendChild(opt);
    });
    var sb = document.createElement("option");
    sb.value = "sandbox";
    sb.textContent = "Custom Sandbox";
    sel.appendChild(sb);
    sel.value = prev;
    state.sourceKey = sel.value;
  }

  function renderSandboxList() {
    var box = $("sbItemsList");
    var capEl = $("sbCapacity");
    if (!box) return;
    if (capEl) capEl.value = String(state.sandboxCap);
    box.textContent = "";
    state.sandboxItems.forEach(function (it, idx) {
      var chip = document.createElement("span");
      chip.className = "badge " + (it.type === "DIVISIBLE" ? "cyan" : "");
      chip.style.gap = "8px";
      chip.innerHTML = esc(it.name) + " · " + it.type + " · " + it.weight + "kg · " + it.value + "pts " +
        '<button type="button" data-rm="' + idx + '" aria-label="Remove ' + esc(it.name) + '" ' +
        'style="background:none;border:none;color:inherit;cursor:pointer;font-weight:700;padding:0 2px">x</button>';
      box.appendChild(chip);
    });
    box.querySelectorAll("button[data-rm]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var i = parseInt(btn.getAttribute("data-rm"), 10);
        state.sandboxItems.splice(i, 1);
        renderSandboxList();
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* A. GREEDY ALGORITHM VISUALIZER                                     */
  /* ------------------------------------------------------------------ */

  function renderGreedy() {
    var host = $("labGreedyView");
    if (!host) return;
    var data = state.lastComputed || computeBoth();
    var sc = data.scenario;
    var greedy = data.greedy;
    var steps = greedy.steps || [];
    var totalSteps = steps.length;
    var curIdx = Math.max(0, Math.min(state.greedyStep, totalSteps)); // 0 = initial sorted state, 1..N = step i
    var activeStep = curIdx > 0 ? steps[curIdx - 1] : null;

    var remCap = activeStep ? activeStep.remainingAfter : sc.capacity;
    var curScore = activeStep ? activeStep.totalValueAfter : 0;
    var curWeight = activeStep ? activeStep.totalWeightAfter : 0;
    var pickedSoFar = activeStep ? activeStep.pickedSnapshot : [];

    var narratorText = "";
    if (curIdx === 0) {
      narratorText = "<b>Step 0 (Initialization &amp; Ratio Sort):</b> All " + sc.items.length +
        " treasure items are sorted in descending order of <code class='mono'>value / weight</code> ratio. " +
        "Press <b>Next</b> or <b>Play</b> to step through Greedy's decisions.";
    } else {
      narratorText = "<b>Step " + curIdx + " / " + totalSteps + " — " + esc(activeStep.item.name) +
        " (" + esc(activeStep.decision) + "):</b> " + esc(activeStep.reason);
    }

    var sortedRows = greedy.sortedOrder.map(function (it, idx) {
      var stepObj = steps[idx];
      var processed = idx < curIdx;
      var isCurrent = idx === curIdx - 1;
      var rowClass = isCurrent ? "active-row" : (processed && stepObj && stepObj.takenWeight > 0 ? "picked-row" : (processed ? "skipped-row" : ""));
      var statusBadge = '<span class="badge stone">Pending</span>';
      if (processed && stepObj) {
        if (stepObj.decision === "TAKE_FULL" || stepObj.decision === "TAKE_FREE") statusBadge = '<span class="badge emerald">Taken 100%</span>';
        else if (stepObj.decision === "TAKE_FRACTION") statusBadge = '<span class="badge cyan">Scooped ' + Math.round(stepObj.fraction * 100) + "%</span>";
        else statusBadge = '<span class="badge crimson">' + esc(stepObj.decision.replace("SKIP_", "")) + "</span>";
      }
      var rStr = it.ratio === Infinity ? "Free (Inf)" : it.ratio.toFixed(2) + " /kg";
      return '<tr class="' + rowClass + '">' +
        '<td class="num">#' + (idx + 1) + "</td>" +
        "<td><b>" + esc(it.name) + "</b></td>" +
        '<td><span class="badge ' + (it.type === "DIVISIBLE" ? "cyan" : "") + '">' + it.type + "</span></td>" +
        '<td class="num">' + fmt(it.weight) + " kg</td>" +
        '<td class="num gold">' + fmt(it.value) + " pts</td>" +
        '<td class="num cyan">' + rStr + "</td>" +
        "<td>" + statusBadge + "</td>" +
        "</tr>";
    }).join("");

    var pickedCards = pickedSoFar.length ? pickedSoFar.map(function (p) {
      return '<div class="loot-card ' + (p.type === "DIVISIBLE" ? "divisible" : "") + '">' +
        '<div class="loot-card-top"><strong>' + esc(p.name) + '</strong><span class="badge ' + (p.type === "DIVISIBLE" ? "cyan" : "") + '">' +
        (p.fraction < 1 ? Math.round(p.fraction * 100) + "% Scooped" : "100% Whole") + "</span></div>" +
        '<div class="loot-card-meta"><span>+' + fmt(p.takenWeight) + ' kg</span><span class="gold">+' + fmt(p.takenValue) + " pts</span></div>" +
        "</div>";
    }).join("") : '<div class="loot-empty">No treasures selected yet at this step.</div>';

    var capPct = sc.capacity > 0 ? Math.min(100, (curWeight / sc.capacity) * 100) : 0;

    host.innerHTML =
      '<div class="rpg-panel">' +
        '<div class="panel-heading">' +
          '<h3>Greedy Strategy Trace (' + esc(sc.title) + ")</h3>" +
          '<span class="badge">' + esc(greedy.timeComplexity) + " · " + esc(greedy.spaceComplexity) + "</span>" +
        "</div>" +

        '<div class="playback-bar">' +
          '<button id="gPrevBtn" class="btn sm" type="button"' + (curIdx <= 0 ? " disabled" : "") + ">Prev</button>" +
          '<button id="gPlayBtn" class="btn sm primary" type="button">' + (state.greedyTimer ? "Pause" : "Play") + "</button>" +
          '<button id="gNextBtn" class="btn sm" type="button"' + (curIdx >= totalSteps ? " disabled" : "") + ">Next</button>" +
          '<button id="gResetBtn" class="btn sm ghost" type="button">Reset</button>' +
          '<span class="playback-step-counter">Step ' + curIdx + " / " + totalSteps + "</span>" +
        "</div>" +

        '<div class="narrator-box" aria-live="polite">' + narratorText + "</div>" +

        '<div class="lab-split">' +
          '<div>' +
            '<h4 style="font-size:0.9rem;margin-bottom:8px;color:var(--text-parchment)">Sorted Candidate Queue (by Value / Weight Ratio)</h4>' +
            '<div class="data-table-wrap"><table class="data-table">' +
              "<thead><tr><th>Rank</th><th>Treasure</th><th>Type</th><th>Weight</th><th>Value</th><th>Ratio</th><th>Decision</th></tr></thead>" +
              "<tbody>" + (sortedRows || '<tr><td colspan="7" class="muted">No valid items.</td></tr>') + "</tbody>" +
            "</table></div>" +
          "</div>" +

          '<div style="display:grid;gap:14px">' +
            '<div class="rpg-panel slate" style="padding:14px">' +
              '<div class="stat-grid" style="margin:0 0 10px">' +
                '<div class="stat-box"><span class="label">Score So Far</span><strong class="val gold">' + fmt(curScore) + "</strong></div>" +
                '<div class="stat-box"><span class="label">Remaining Cap</span><strong class="val emerald">' + fmt(remCap) + " kg</strong></div>" +
              "</div>" +
              '<div class="capacity-head"><span>Satchel Fill</span><span class="num">' + fmt(curWeight) + " / " + sc.capacity + " kg</span></div>" +
              '<div class="progress-track"><i style="width:' + capPct.toFixed(1) + '%;background:var(--gold)"></i></div>' +
            "</div>" +
            '<div class="rpg-panel slate" style="padding:14px">' +
              '<h4 style="font-size:0.9rem;margin-bottom:8px">Selected Treasures (' + pickedSoFar.length + ")</h4>" +
              '<div style="display:grid;gap:8px">' + pickedCards + "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";

    $("gPrevBtn").addEventListener("click", function () { stopTimers(); state.greedyStep = Math.max(0, state.greedyStep - 1); renderGreedy(); });
    $("gNextBtn").addEventListener("click", function () { stopTimers(); state.greedyStep = Math.min(totalSteps, state.greedyStep + 1); renderGreedy(); });
    $("gResetBtn").addEventListener("click", function () { stopTimers(); state.greedyStep = 0; renderGreedy(); });
    $("gPlayBtn").addEventListener("click", function () {
      if (state.greedyTimer) {
        stopTimers();
        renderGreedy();
        return;
      }
      if (state.greedyStep >= totalSteps) state.greedyStep = 0;
      state.greedyTimer = setInterval(function () {
        if (state.greedyStep >= totalSteps) {
          stopTimers();
          renderGreedy();
          return;
        }
        state.greedyStep++;
        renderGreedy();
      }, 1150);
      renderGreedy();
    });
  }

  /* ------------------------------------------------------------------ */
  /* B. DYNAMIC PROGRAMMING TABLE VISUALIZER                            */
  /* ------------------------------------------------------------------ */

  function renderDP() {
    var host = $("labDPView");
    if (!host) return;
    var data = state.lastComputed || computeBoth();
    var sc = data.scenario;
    var dp = data.dp;

    if (dp.status === "UNSUPPORTED_SCALE" || dp.status === "UNESCAPABLE") {
      host.innerHTML =
        '<div class="rpg-panel">' +
          '<div class="panel-heading"><h3>Dynamic Programming Visualizer</h3><span class="badge crimson">' + esc(dp.status) + "</span></div>" +
          '<div class="narrator-box">' + esc(dp.unsupportedReason || "Exit is unreachable within the level's move budget.") + "</div>" +
        "</div>";
      return;
    }

    var trace = dp.trace;
    var table = dp.dpTable || [[0]];
    var rows = table.length;
    var cols = table[0] ? table[0].length : 1;
    var wholeItems = (trace && trace.wholeItems) || [];
    var divItems = (trace && trace.divisibleItems) || [];
    var cellSteps = (trace && trace.cellSteps) || [];
    var totalCellSteps = cellSteps.length;
    var scale = (trace && trace.scale) || 1;
    var weightsScaled = (trace && trace.weightsScaled) || [];
    var sweeps = (trace && trace.fractionalSweeps) || [];
    var btSteps = (trace && trace.backtrackSteps) || [];

    // Build lookup map of backtrack path cells
    var btSet = Object.create(null);
    btSteps.forEach(function (b) {
      if (b.took) btSet[b.row + "," + b.col] = true;
    });

    var activeCell = null;
    if (totalCellSteps > 0 && state.dpStep > 0 && state.dpStep <= totalCellSteps) {
      activeCell = cellSteps[state.dpStep - 1];
    }

    var narratorHtml = "";
    var formulaHtml = "";
    if (!wholeItems.length) {
      narratorHtml = "<b>No WHOLE (0/1) items in the optimal candidate set:</b> All items are <b>DIVISIBLE</b>, so no 0/1 capacity table expansion is required. Divisible items fill satchel capacity greedily by <code class='mono'>value/weight</code> ratio.";
      formulaHtml = "<div>Divisible-Only Fast Path: greedy fractional fill over sorted items -> <b>" + fmt(dp.maxScore) + " pts</b></div>";
    } else if (state.dpStep === 0) {
      narratorHtml = "<b>Initial DP Table (Row 0 = Base Case):</b> With 0 items considered, <code class='mono'>dp[0][w] = 0</code> for every capacity <code class='mono'>w = 0.." + (cols - 1) + "</code>. Step forward or click any table cell to inspect the 0/1 transition.";
      formulaHtml = "<div>Base Case: dp[0][w] = 0 &nbsp;|&nbsp; Recurrence: dp[i][w] = max(dp[i-1][w], val[i] + dp[i-1][w - wt[i]])</div>";
    } else if (activeCell) {
      var depCol = activeCell.canFit ? (activeCell.w - activeCell.itemUnits) : -1;
      narratorHtml = "<b>Cell dp[" + activeCell.i + "][" + activeCell.w + "] — " + esc(activeCell.item.name) +
        " (wt=" + fmt(activeCell.item.weight) + " kg, val=" + fmt(activeCell.item.value) + " pts) at capacity " + fmt(activeCell.capUnits) + " kg:</b> " +
        (activeCell.decision === "INCLUDE"
          ? "Including " + esc(activeCell.item.name) + " yields <b>" + fmt(activeCell.includeVal) + "</b>, beating exclude <b>" + fmt(activeCell.excludeVal) + "</b>."
          : activeCell.decision === "EXCLUDE_BETTER"
            ? "Excluding keeps <b>" + fmt(activeCell.excludeVal) + "</b>, which is >= including (<b>" + fmt(activeCell.includeVal) + "</b>)."
            : "Item weight (" + fmt(activeCell.item.weight) + " kg) exceeds column capacity (" + fmt(activeCell.capUnits) + " kg), so we inherit <b>" + fmt(activeCell.excludeVal) + "</b>.");

      formulaHtml =
        "<div>Exclude: dp[" + (activeCell.i - 1) + "][" + activeCell.w + "] = <b class='cyan'>" + fmt(activeCell.excludeVal) + "</b></div>" +
        "<div>Include: " + (activeCell.canFit
          ? fmt(activeCell.item.value) + " + dp[" + (activeCell.i - 1) + "][" + depCol + "] = <b class='gold'>" + fmt(activeCell.includeVal) + "</b>"
          : "<span class='muted'>Not feasible (wt " + activeCell.itemUnits + " > w " + activeCell.w + ")</span>") + "</div>" +
        "<div>Chosen dp[" + activeCell.i + "][" + activeCell.w + "] = <b class='emerald'>" + fmt(activeCell.chosenVal) + "</b> (" + activeCell.decision + ")</div>";
    } else {
      narratorHtml = "<b>Table Complete + Optimal Backtracking:</b> Evaluating <code class='mono'>dp[n][x]</code> combined with fractional fill of DIVISIBLE items on leftover capacity selects optimal whole capacity <b>x = " +
        fmt((trace.bestW || 0) / scale) + " kg</b> for total score <b class='emerald'>" + fmt(dp.maxScore) + " pts</b>.";
      formulaHtml = "<div>Optimal Combined Score = <b class='emerald'>" + fmt(dp.maxScore) + " pts</b> · Weight Used: <b>" + fmt(dp.totalWeight) + " / " + sc.capacity + " kg</b></div>";
    }

    // Build interactive DP table HTML (cap displayed columns nicely if huge)
    var showCols = Math.min(cols, 42);
    var hdrCells = '<th class="row-hdr">Item \\ Cap</th>';
    for (var c = 0; c < showCols; c++) {
      hdrCells += "<th>" + fmt(c / scale) + (scale === 1 ? "kg" : "") + "</th>";
    }
    if (cols > showCols) hdrCells += "<th>... (" + (cols - 1) + ")</th>";

    var bodyRows = "";
    for (var r = 0; r < rows; r++) {
      var isRowActive = activeCell && activeCell.i === r;
      var itemLabel = r === 0 ? "0 (Empty)" : esc(wholeItems[r - 1].name) + " (" + fmt(wholeItems[r - 1].weight) + "kg," + fmt(wholeItems[r - 1].value) + ")";
      var rowHtml = '<tr class="' + (isRowActive ? "dp-active-row" : "") + '"><th class="row-hdr">' + itemLabel + "</th>";
      for (var w = 0; w < showCols; w++) {
        var cls = "dp-cell";
        if (activeCell && activeCell.i === r && activeCell.w === w) cls += " dp-active";
        else if (activeCell && r === activeCell.i - 1 && (w === activeCell.w || (activeCell.canFit && w === activeCell.w - activeCell.itemUnits))) cls += " dp-dep";
        else if (state.dpStep >= totalCellSteps && btSet[r + "," + w]) cls += " dp-path";
        rowHtml += '<td class="' + cls + '" data-r="' + r + '" data-w="' + w + '" tabindex="0">' + fmt(table[r][w]) + "</td>";
      }
      if (cols > showCols) rowHtml += '<td class="muted">...</td>';
      rowHtml += "</tr>";
      bodyRows += rowHtml;
    }

    // Mixed knapsack fractional sweep panel
    var sweepHtml = "";
    if (divItems.length > 0 && sweeps.length > 0) {
      var sweepRows = sweeps.filter(function (s, idx) {
        return idx === 0 || s.x === trace.bestW || s.wholeValue !== sweeps[idx - 1].wholeValue;
      }).map(function (s) {
        var isWinner = s.x === trace.bestW;
        return '<tr class="' + (isWinner ? "picked-row" : "") + '">' +
          '<td class="num">' + fmt(s.wholeWeight) + " kg</td>" +
          '<td class="num">' + fmt(s.wholeValue) + " pts</td>" +
          '<td class="num">' + fmt(s.leftoverRoom) + " kg</td>" +
          '<td class="num cyan">+' + fmt(s.divisibleValue) + " pts</td>" +
          '<td class="num gold"><b>' + fmt(s.combinedValue) + " pts</b>" + (isWinner ? ' <span class="badge emerald">Optimal</span>' : "") + "</td>" +
          "</tr>";
      }).join("");

      sweepHtml =
        '<div class="rpg-panel slate" style="margin-top:16px">' +
          '<div class="panel-heading"><h3>Mixed Knapsack: Combining 0/1 Whole DP + Divisible Fractional Fill</h3><span class="badge cyan">Leftover Room = W - x</span></div>' +
          '<p class="note small" style="margin-bottom:10px">WHOLE items cannot be split so they occupy the 0/1 DP table <code class="mono">dp[n][x]</code>. Any remaining satchel capacity <code class="mono">(W - x)</code> is filled greedily by highest <code class="mono">value/weight</code> ratio among DIVISIBLE items.</p>' +
          '<div class="data-table-wrap"><table class="data-table">' +
            "<thead><tr><th>Whole Budget (x)</th><th>0/1 Whole DP</th><th>Remaining Room</th><th>Divisible Fill</th><th>Combined Total</th></tr></thead>" +
            "<tbody>" + sweepRows + "</tbody>" +
          "</table></div>" +
        "</div>";
    }

    // Route subset log panel (when Held-Karp evaluates multiple maximal feasible route subsets)
    var routeLogHtml = "";
    if (dp.routeSubsetLog && dp.routeSubsetLog.length) {
      var rRows = dp.routeSubsetLog.map(function (entry) {
        var isBest = Math.abs(entry.score - dp.maxScore) <= EPS;
        return '<tr class="' + (isBest ? "picked-row" : "") + '">' +
          "<td>" + esc(entry.subsetNames.join(", ")) + "</td>" +
          '<td class="num">' + entry.routeMoves + " moves</td>" +
          '<td class="num gold"><b>' + fmt(entry.score) + " pts</b>" + (isBest ? ' <span class="badge emerald">Winner</span>' : "") + "</td>" +
          "</tr>";
      }).join("");
      routeLogHtml =
        '<div class="rpg-panel slate" style="margin-top:16px">' +
          '<div class="panel-heading"><h3>Held-Karp Route-Feasible Subsets Evaluated</h3><span class="badge emerald">Maximal Tours &le; ' + sc.level.maxMoves + " moves</span></div>" +
          '<p class="note small" style="margin-bottom:10px">Because visiting all chests exceeds the move limit, Held-Karp bitmask DP identifies every inclusion-maximal tour within ' + sc.level.maxMoves + " moves, then runs mixed DP on each feasible subset.</p>" +
          '<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Feasible Chest Subset</th><th>Min Tour Cost</th><th>Max Knapsack Score</th></tr></thead><tbody>' + rRows + "</tbody></table></div>" +
        "</div>";
    }

    var selectedPills = dp.selectedItems.length ? dp.selectedItems.map(function (p) {
      return "<span>" + esc(p.name) + (p.fraction < 1 ? " (" + Math.round(p.fraction * 100) + "%)" : "") + " · " + fmt(p.takenWeight) + "kg · " + fmt(p.takenValue) + "pts</span>";
    }).join("") : '<span class="muted small">None</span>';

    host.innerHTML =
      '<div class="rpg-panel">' +
        '<div class="panel-heading">' +
          '<h3>Dynamic Programming Matrix (' + esc(sc.title) + ")</h3>" +
          '<span class="badge emerald">' + esc(dp.timeComplexity) + " · " + esc(dp.spaceComplexity) + "</span>" +
        "</div>" +

        '<div class="playback-bar">' +
          '<button id="dpPrevBtn" class="btn sm" type="button"' + (state.dpStep <= 0 ? " disabled" : "") + ">Prev Cell</button>" +
          '<button id="dpPlayBtn" class="btn sm primary" type="button">' + (state.dpTimer ? "Pause" : "Play") + "</button>" +
          '<button id="dpNextBtn" class="btn sm" type="button"' + (state.dpStep >= totalCellSteps + 1 ? " disabled" : "") + ">Next Cell</button>" +
          '<button id="dpFinishBtn" class="btn sm emerald" type="button">Show Optimal Path</button>' +
          '<button id="dpResetBtn" class="btn sm ghost" type="button">Reset</button>' +
          '<span class="playback-step-counter">Cell Step ' + Math.min(state.dpStep, totalCellSteps) + " / " + totalCellSteps + "</span>" +
        "</div>" +

        '<div class="narrator-box" aria-live="polite">' + narratorHtml + "</div>" +
        '<div class="formula-card" style="margin-bottom:14px">' + formulaHtml + "</div>" +

        '<div class="dp-matrix-wrap">' +
          '<table class="dp-matrix" aria-label="Dynamic Programming Table">' +
            "<thead><tr>" + hdrCells + "</tr></thead>" +
            "<tbody>" + bodyRows + "</tbody>" +
          "</table>" +
        "</div>" +

        '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:12px;justify-content:space-between">' +
          '<div class="pills"><span class="badge">Active Cell (Gold)</span><span class="badge cyan">Dependencies (Cyan)</span><span class="badge emerald">Optimal Backtrack (Emerald)</span></div>' +
          '<div><span class="small muted">Optimal Loot: </span><span class="pills" style="display:inline-flex">' + selectedPills + "</span></div>" +
        "</div>" +
        sweepHtml +
        routeLogHtml +
      "</div>";

    $("dpPrevBtn").addEventListener("click", function () { stopTimers(); state.dpStep = Math.max(0, state.dpStep - 1); renderDP(); });
    $("dpNextBtn").addEventListener("click", function () { stopTimers(); state.dpStep = Math.min(totalCellSteps + 1, state.dpStep + 1); renderDP(); });
    $("dpFinishBtn").addEventListener("click", function () { stopTimers(); state.dpStep = totalCellSteps + 1; renderDP(); });
    $("dpResetBtn").addEventListener("click", function () { stopTimers(); state.dpStep = 0; renderDP(); });
    $("dpPlayBtn").addEventListener("click", function () {
      if (state.dpTimer) {
        stopTimers();
        renderDP();
        return;
      }
      if (state.dpStep > totalCellSteps) state.dpStep = 0;
      state.dpTimer = setInterval(function () {
        if (state.dpStep > totalCellSteps) {
          stopTimers();
          renderDP();
          return;
        }
        state.dpStep++;
        renderDP();
      }, 240);
      renderDP();
    });

    // Allow clicking any cell (i >= 1) in the DP matrix to jump directly to that cell's step!
    host.querySelectorAll("td.dp-cell[data-r][data-w]").forEach(function (td) {
      function jump() {
        var r = parseInt(td.getAttribute("data-r"), 10);
        var w = parseInt(td.getAttribute("data-w"), 10);
        if (r === 0) {
          stopTimers();
          state.dpStep = 0;
          renderDP();
          return;
        }
        var found = cellSteps.findIndex(function (s) { return s.i === r && s.w === w; });
        if (found >= 0) {
          stopTimers();
          state.dpStep = found + 1;
          renderDP();
        }
      }
      td.addEventListener("click", jump);
      td.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); jump(); } });
    });
  }

  /* ------------------------------------------------------------------ */
  /* C. GREEDY VS DP COMPARISON                                         */
  /* ------------------------------------------------------------------ */

  function renderCompare() {
    var host = $("labCompareView");
    if (!host) return;
    var data = state.lastComputed || computeBoth();
    var sc = data.scenario;
    var plan = data.plan;

    var gBench = root.DungeonAnalytics.measureMedian(function () {
      return root.solveGreedy(sc.items, sc.capacity, plan ? { isFeasible: plan.isFeasible, trace: false } : { trace: false });
    }, 25, 40);
    var dBench = root.DungeonAnalytics.measureMedian(function () {
      return root.solveDP(sc.items, sc.capacity, plan ? { isFeasible: plan.isFeasible, routePlan: plan, trace: false } : { trace: false });
    }, 25, 30);

    var greedy = gBench.result;
    var dp = dBench.result;
    var gScore = greedy.score;
    var dScore = dp.maxScore != null ? dp.maxScore : 0;
    var diff = Math.round((dScore - gScore) * 100) / 100;

    var reasonText = "";
    if (dp.status === "UNSUPPORTED_SCALE") {
      reasonText = dp.unsupportedReason;
    } else if (diff > EPS) {
      var hasDiv = sc.items.some(function (x) { return x.type === "DIVISIBLE"; });
      if (data.useRoute && dp.routeSubsetsEvaluated > 1) {
        reasonText = "Greedy committed early to a high-ratio distant item (" + (greedy.pickedItems[0] ? greedy.pickedItems[0].name : "top ratio") +
          "), exhausting moves/capacity. Held-Karp + DP evaluated all maximal route-feasible subsets and achieved +" + fmt(diff) + " pts.";
      } else if (hasDiv) {
        reasonText = "Even with divisible items present, Greedy locked capacity into an oversized WHOLE item (" +
          (greedy.pickedItems[0] ? greedy.pickedItems[0].name : "top item") + "). DP checked every 0/1 whole combination and filled leftover capacity fractionally to gain +" + fmt(diff) + " pts.";
      } else {
        reasonText = "On 0/1 WHOLE items, Greedy took the highest value-per-kg item first (" +
          (greedy.pickedItems[0] ? greedy.pickedItems[0].name : "top item") + "), leaving awkward unusable space. DP tested all subsets and found a combination worth +" + fmt(diff) + " pts more.";
      }
    } else {
      var allDiv = sc.items.every(function (x) { return x.type === "DIVISIBLE"; });
      reasonText = allDiv
        ? "All items are DIVISIBLE, so the Greedy choice property holds globally — sorting by value/weight ratio is provably optimal (" + fmt(dScore) + " pts)."
        : "Greedy and DP tie at " + fmt(dScore) + " pts on this instance because the highest-ratio picks happen to align with optimal capacity packing and route reachability.";
    }

    var chartSvg = root.DungeonAnalytics.buildScoreBarChartSVG([
      { label: "Greedy", val: gScore, color: "#D4A64A", text: fmt(gScore) + " pts (" + fmt(greedy.totalWeight) + "kg)" },
      { label: "DP Optimal", val: dScore, color: "#2EA06C", text: fmt(dScore) + " pts (" + fmt(dp.totalWeight) + "kg)" }
    ]);

    function pillsHtml(arr) {
      if (!arr || !arr.length) return '<span class="muted small">None</span>';
      return arr.map(function (x) {
        return "<span>" + esc(x.name) + (x.fraction < 1 ? " " + Math.round(x.fraction * 100) + "%" : "") + " (" + fmt(x.takenWeight) + "kg)</span>";
      }).join("");
    }

    host.innerHTML =
      '<div class="rpg-panel">' +
        '<div class="panel-heading">' +
          '<h3>Greedy vs Dynamic Programming — Identical Input Comparison</h3>' +
          '<span class="badge ' + (diff > EPS ? "emerald" : "cyan") + '">' + (diff > EPS ? "DP Wins by +" + fmt(diff) + " pts" : "Algorithms Tie") + "</span>" +
        "</div>" +

        '<div class="cmp-grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));margin-bottom:16px">' +
          '<div class="cmp-card greedy">' +
            '<h3>Quick Treasure Hunt (Greedy)</h3><strong class="big-score">' + fmt(gScore) + ' pts</strong>' +
            '<div class="kv-row"><span>Weight Used</span><b>' + fmt(greedy.totalWeight) + " / " + sc.capacity + ' kg</b></div>' +
            '<div class="kv-row"><span>Remaining Cap</span><b>' + fmt(greedy.remainingCapacity) + ' kg</b></div>' +
            '<div class="kv-row"><span>Median Runtime</span><b>' + root.DungeonAnalytics.fmtMs(gBench.medianMs) + '</b></div>' +
            '<div class="kv-row"><span>Time Complexity</span><b>' + esc(greedy.timeComplexity) + '</b></div>' +
            '<div class="kv-row"><span>Space Complexity</span><b>' + esc(greedy.spaceComplexity) + '</b></div>' +
            '<div class="pills">' + pillsHtml(greedy.pickedItems) + "</div>" +
          "</div>" +
          '<div class="cmp-card dp">' +
            '<h3>Smart Treasure Hunt (Dynamic Programming)</h3><strong class="big-score">' + (dp.maxScore != null ? fmt(dScore) + " pts" : "Unsupported") + '</strong>' +
            '<div class="kv-row"><span>Weight Used</span><b>' + fmt(dp.totalWeight) + " / " + sc.capacity + ' kg</b></div>' +
            '<div class="kv-row"><span>Remaining Cap</span><b>' + fmt(dp.remainingCapacity) + ' kg</b></div>' +
            '<div class="kv-row"><span>Median Runtime</span><b>' + root.DungeonAnalytics.fmtMs(dBench.medianMs) + '</b></div>' +
            '<div class="kv-row"><span>Time Complexity</span><b>' + esc(dp.timeComplexity) + '</b></div>' +
            '<div class="kv-row"><span>Space Complexity</span><b>' + esc(dp.spaceComplexity) + '</b></div>' +
            '<div class="pills">' + pillsHtml(dp.selectedItems) + "</div>" +
          "</div>" +
        "</div>" +

        '<div class="lab-split">' +
          '<div class="insight-box" style="margin-top:0"><h3>Why Outcomes ' + (diff > EPS ? "Differ" : "Match") + "</h3><p>" + esc(reasonText) + "</p></div>" +
          '<div class="rpg-panel slate" style="padding:10px">' + chartSvg + "</div>" +
        "</div>" +
      "</div>";
  }

  function renderActiveTab() {
    var behindEl = $("view-behind");
    if (behindEl && !behindEl.hidden && root.DungeonStorage) {
      root.DungeonStorage.markLabUsage(state.activeTab);
      if (root.DungeonAnalytics) root.DungeonAnalytics.evaluateAchievements({});
    }
    $("labGreedyView").hidden = state.activeTab !== "greedy";
    $("labDPView").hidden = state.activeTab !== "dp";
    $("labCompareView").hidden = state.activeTab !== "compare";
    if ($("labAnalyticsView")) $("labAnalyticsView").hidden = state.activeTab !== "analytics";

    document.querySelectorAll(".subtab-btn[data-labtab]").forEach(function (b) {
      b.setAttribute("aria-selected", String(b.getAttribute("data-labtab") === state.activeTab));
    });

    if (state.activeTab === "greedy") renderGreedy();
    else if (state.activeTab === "dp") renderDP();
    else if (state.activeTab === "analytics" && root.DungeonAnalytics) root.DungeonAnalytics.renderAnalyticsView();
    else renderCompare();
  }

  function openForLevel(levelIndex, subtab) {
    populateSources();
    state.sourceKey = "level:" + (levelIndex || 0);
    if ($("labSourceSelect")) $("labSourceSelect").value = state.sourceKey;
    if (subtab) state.activeTab = subtab;
    computeBoth();
    renderActiveTab();
  }

  function init() {
    populateSources();
    renderSandboxList();
    computeBoth();
    renderActiveTab();

    if ($("labSourceSelect")) {
      $("labSourceSelect").addEventListener("change", function () {
        state.sourceKey = this.value;
        if (state.sourceKey === "sandbox" && $("labSandboxDetails")) $("labSandboxDetails").open = true;
        computeBoth();
        renderActiveTab();
      });
    }
    if ($("labModeSelect")) {
      $("labModeSelect").addEventListener("change", function () {
        state.routeMode = this.value;
        computeBoth();
        renderActiveTab();
      });
    }
    if ($("labRebuildBtn")) {
      $("labRebuildBtn").addEventListener("click", function () {
        computeBoth();
        renderActiveTab();
      });
    }

    document.querySelectorAll(".subtab-btn[data-labtab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        stopTimers();
        state.activeTab = btn.getAttribute("data-labtab");
        renderActiveTab();
      });
    });

    if ($("sbAddBtn")) {
      $("sbAddBtn").addEventListener("click", function () {
        var name = ($("sbName").value || "").trim() || ("Relic " + (state.sandboxItems.length + 1));
        var type = $("sbType").value;
        var wt = parseFloat($("sbWeight").value);
        var val = parseFloat($("sbValue").value);
        if (!Number.isFinite(wt) || wt <= 0 || !Number.isFinite(val) || val < 0) return;
        state.sandboxItems.push({ id: "sb_" + Date.now() + "_" + state.sandboxItems.length, name: name, type: type, weight: wt, value: val });
        $("sbName").value = "";
        renderSandboxList();
      });
    }
    if ($("sbApplyBtn")) {
      $("sbApplyBtn").addEventListener("click", function () {
        var cap = parseFloat($("sbCapacity").value);
        if (Number.isFinite(cap) && cap > 0) state.sandboxCap = cap;
        state.sourceKey = "sandbox";
        if ($("labSourceSelect")) $("labSourceSelect").value = "sandbox";
        computeBoth();
        renderActiveTab();
      });
    }
  }

  root.DungeonLab = {
    init: init,
    openForLevel: openForLevel,
    renderActiveTab: renderActiveTab,
    stopTimers: stopTimers
  };
})(typeof window !== "undefined" ? window : globalThis);
