/*
 * ui.js - Fantasy RPG Presentation Controller
 * Manages Dungeon Play view, Adventure Map, HUD, RPG Inventory,
 * Treasure Discovery Modal, End-of-Run Dashboard, Settings, and View Navigation.
 */
(function (root) {
  "use strict";

  var EPS = 1e-6;
  var KEYS = {
    ArrowUp: "UP", ArrowDown: "DOWN", ArrowLeft: "LEFT", ArrowRight: "RIGHT",
    w: "UP", s: "DOWN", a: "LEFT", d: "RIGHT"
  };

  var E = root.DungeonEngine;
  var levels = root.DUNGEON_LEVELS || [];
  var Storage = root.DungeonStorage;
  var SFX = root.DungeonSFX;
  var Analytics = root.DungeonAnalytics;
  var Lab = root.DungeonLab;

  var S = {
    idx: 0,
    st: null,
    prev: null,
    over: false,
    shownKey: null,
    boardKey: null,
    cells: [],
    token: null,
    activeView: "play",
    resetConfirmPending: false,
    lastFocusedBeforeSettings: null
  };

  function $(id) { return document.getElementById(id); }
  function r2(n) { return Math.round(n * 100) / 100; }
  function fmt(n) { return n == null || !Number.isFinite(n) ? "N/A" : String(r2(n)); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function icon(id, cls) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    var u = document.createElementNS("http://www.w3.org/2000/svg", "use");
    s.setAttribute("class", cls || "ic");
    s.setAttribute("aria-hidden", "true");
    u.setAttribute("href", "#" + id);
    s.appendChild(u);
    return s;
  }

  /* ------------------------------------------------------------------ */
  /* View Navigation & Settings                                         */
  /* ------------------------------------------------------------------ */

  function switchView(viewName) {
    S.activeView = viewName;
    if (Lab && viewName !== "lab") Lab.stopTimers();

    var views = ["play", "map", "lab", "analytics", "achievements"];
    views.forEach(function (v) {
      var panel = $("view-" + v);
      if (panel) panel.hidden = v !== viewName;
    });

    document.querySelectorAll(".nav-tab[data-view]").forEach(function (btn) {
      btn.setAttribute("aria-selected", String(btn.getAttribute("data-view") === viewName));
    });

    if (viewName === "map") renderLevelMap();
    if (viewName === "lab" && Lab) Lab.renderActiveTab();
    if (viewName === "analytics" && Analytics) Analytics.renderAnalyticsView();
    if (viewName === "achievements" && Analytics) Analytics.renderAchievementsView();
  }

  function applySettings(settings) {
    if (!settings) return;
    if (SFX) SFX.setMuted(!settings.soundEnabled);
    var muteBtn = $("muteBtn");
    var muteLabel = $("muteLabel");
    if (muteBtn) muteBtn.setAttribute("aria-pressed", String(!settings.soundEnabled));
    if (muteLabel) muteLabel.textContent = settings.soundEnabled ? "Sound On" : "Sound Off";

    document.body.classList.toggle("no-animations", !settings.animationsEnabled);
    document.body.classList.toggle("reduced-motion", settings.reducedMotion === "reduce");
    document.body.classList.toggle("no-torch", !settings.torchlightEnabled);
    document.body.classList.toggle("force-touch", !!settings.touchPadForce);

    if ($("setSound")) $("setSound").checked = !!settings.soundEnabled;
    if ($("setAnimations")) $("setAnimations").checked = !!settings.animationsEnabled;
    if ($("setReducedMotion")) $("setReducedMotion").value = settings.reducedMotion || "auto";
    if ($("setTorchlight")) $("setTorchlight").checked = !!settings.torchlightEnabled;
    if ($("setTouchPad")) $("setTouchPad").checked = !!settings.touchPadForce;
    if ($("setRouteHints")) $("setRouteHints").checked = !!settings.showRouteHints;

    if (S.st) updateRouteHint(S.st);
  }

  function openSettings() {
    S.lastFocusedBeforeSettings = document.activeElement;
    S.resetConfirmPending = false;
    if ($("resetProgressBtn")) $("resetProgressBtn").textContent = "Reset Data";
    $("settingsOverlay").hidden = false;
    if ($("closeSettingsBtn")) $("closeSettingsBtn").focus();
  }

  function closeSettings() {
    $("settingsOverlay").hidden = true;
    S.resetConfirmPending = false;
    if (S.lastFocusedBeforeSettings && typeof S.lastFocusedBeforeSettings.focus === "function") {
      S.lastFocusedBeforeSettings.focus();
    }
  }

  function updateHeaderProgress() {
    var data = Storage ? Storage.getFullData() : { levelRecords: {} };
    var clearedCount = levels.filter(function (lv) {
      var rec = data.levelRecords[String(lv.id)];
      return rec && rec.cleared;
    }).length;
    if ($("hdrLevelBadge")) $("hdrLevelBadge").textContent = "Level " + (S.idx + 1) + "/" + levels.length;
    if ($("hdrClearBadge")) $("hdrClearBadge").textContent = clearedCount + "/" + levels.length + " Cleared";
  }

  /* ------------------------------------------------------------------ */
  /* Game Flow & Controls                                               */
  /* ------------------------------------------------------------------ */

  function loadLevel(i) {
    var idx = Math.max(0, Math.min(levels.length - 1, i || 0));
    S.idx = idx;
    S.over = false;
    S.shownKey = null;
    S.prev = null;
    S.st = null;
    S.boardKey = null;
    if ($("endOverlay")) $("endOverlay").hidden = true;
    showChest(false);
    if ($("levelSelect")) $("levelSelect").value = String(idx);
    if ($("toast")) $("toast").textContent = "";
    updateHeaderProgress();
    E.loadLevel(idx);
  }

  function act(a, w) {
    if (!S.over && S.st && S.st.pendingChest) {
      E.resolveChest(a, w || 0);
    }
  }

  function anyModalOpen() {
    return !$("chestOverlay").hidden || !$("endOverlay").hidden || !$("settingsOverlay").hidden;
  }

  function tryMove(dir) {
    if (S.activeView !== "play" || anyModalOpen()) return;
    if (S.over || !S.st || S.st.status !== "PLAYING") return;
    var before = S.st;
    var hadPending = !!before.pendingChest;
    E.move(dir);
    var after = S.st;
    if (!hadPending && after.status === "PLAYING" && after.movesLeft === before.movesLeft &&
        after.player.row === before.player.row && after.player.col === before.player.col) {
      var g = $("grid");
      g.classList.remove("bump");
      void g.offsetWidth;
      g.classList.add("bump");
      setTimeout(function () { g.classList.remove("bump"); }, 320);
      if (SFX) SFX.play("bump");
    }
  }

  /* ------------------------------------------------------------------ */
  /* Treasure Discovery Modal (Phase 4)                                 */
  /* ------------------------------------------------------------------ */

  function showChest(on) {
    $("chestPanel").hidden = !on;
    $("chestOverlay").hidden = !on;
    if (!on) S.shownKey = null;
  }

  function room() {
    return S.st ? Math.max(0, S.st.remainingCapacity) : 0;
  }

  function maxScoop() {
    return S.st && S.st.pendingChest ? Math.max(0, Math.min(S.st.pendingChest.weight, room())) : 0;
  }

  function syncChestPanel() {
    var c = S.st && S.st.pendingChest;
    if (!c) { showChest(false); return; }

    var rem = room();
    var key = [c.id, rem, c.weight].join(",");
    if (key === S.shownKey && !$("chestPanel").hidden) return;
    var firstOpen = $("chestPanel").hidden;
    S.shownKey = key;

    var divisible = c.type === "DIVISIBLE";
    var heavy = c.weight > rem + EPS;
    var ratioVal = c.weight > 0 ? r2(c.value / c.weight).toFixed(2) + " /kg" : "Free";
    var mx = maxScoop();
    var canScoop = divisible && mx > EPS;

    $("chestShowcase").className = "chest-showcase" + (divisible ? " divisible" : "");
    $("cIcon").firstElementChild.setAttribute("href", divisible ? "#i-dust" : "#i-whole");
    $("cName").textContent = c.name;
    $("cType").textContent = divisible ? "DIVISIBLE (Fractional)" : "WHOLE (0/1 Relic)";
    $("cType").className = "badge" + (divisible ? " cyan" : "");
    $("cDesc").textContent = c.desc || (divisible
      ? "Alchemical treasure that can be portioned by percentage or exact kilogram weight."
      : "An indivisible artifact — must be taken completely or left behind.");

    $("cWeight").textContent = fmt(c.weight) + " kg";
    $("cValue").textContent = fmt(c.value) + " pts";
    $("cRatio").textContent = ratioVal;
    $("cSatchel").textContent = fmt(S.st.currentWeight) + " / " + fmt(S.st.maxCapacity) + " kg";
    $("cRoom").textContent = fmt(rem) + " kg";

    var maxPotential = divisible ? c.value * (mx / c.weight) : (!heavy ? c.value : 0);
    $("cPotential").textContent = (maxPotential > 0 ? "+" + fmt(maxPotential) : "0") + " pts";

    $("takeBtn").disabled = heavy;
    $("takeBtn").hidden = false;
    $("scoopBtn").hidden = !canScoop;

    if (!divisible) {
      $("cRuleBox").innerHTML = heavy
        ? "<b>Whole Item Rule (0/1):</b> This relic cannot be split. It weighs <b>" + fmt(c.weight) +
          " kg</b>, but only <b>" + fmt(rem) + " kg</b> remains in your satchel. You must skip it."
        : "<b>Whole Item Rule (0/1):</b> Must be claimed in full. Taking it leaves <b>" +
          fmt(Math.max(0, rem - c.weight)) + " kg</b> capacity remaining (satchel becomes <b>" +
          fmt(S.st.currentWeight + c.weight) + " / " + fmt(S.st.maxCapacity) + " kg</b>).";
    } else {
      $("cRuleBox").innerHTML = canScoop
        ? "<b>Divisible Treasure Rule:</b> Use the percentage slider or weight field to scoop up to <b>" +
          fmt(mx) + " kg</b> (" + Math.round((mx / c.weight) * 100) + "% of chest)."
        : "<b>Satchel Full:</b> Zero capacity remains. Skip this chest to keep exploring.";
    }

    $("scoopBox").hidden = !canScoop;
    if (canScoop) {
      var maxPct = Math.min(100, Math.round((mx / c.weight) * 1000) / 10);
      var pctRange = $("scoopPctRange");
      var inp = $("scoopInput");
      pctRange.min = "0";
      pctRange.max = String(maxPct);
      pctRange.step = "0.5";
      pctRange.value = String(maxPct);

      inp.min = "0";
      inp.max = String(Math.round(mx * 1e4) / 1e4);
      inp.step = "0.1";
      inp.value = String(Math.round(mx * 100) / 100);

      $("scoopMax").textContent = fmt(mx) + " kg";
      $("scoopMaxPct").textContent = fmt(maxPct) + "%";
      updateScoopPreview();
    }

    $("cNote").textContent = "";
    showChest(true);
    if (SFX && firstOpen) SFX.play("chest");
    if (firstOpen) {
      var focusTarget = !heavy ? $("takeBtn") : (canScoop ? $("scoopBtn") : $("skipBtn"));
      focusTarget.focus();
    }
  }

  function updateScoopPreview() {
    var c = S.st && S.st.pendingChest;
    if (!c) return;
    var rem = room();
    var mx = maxScoop();
    var rawW = parseFloat($("scoopInput").value);
    var amt = Number.isFinite(rawW) && rawW > 0 ? Math.min(rawW, mx) : 0;
    var pct = c.weight > 0 ? Math.min(100, (amt / c.weight) * 100) : 0;
    var pts = c.weight > 0 ? c.value * (amt / c.weight) : 0;

    $("scoopPctLabel").textContent = Math.round(pct) + "%";
    $("scoopPrevWeight").textContent = fmt(amt) + " kg";
    $("scoopPrevScore").textContent = "+" + fmt(pts) + " pts";
    $("scoopPrevRoom").textContent = fmt(Math.max(0, rem - amt)) + " kg";
    paintMeter();
  }

  function syncFromPctSlider() {
    var c = S.st && S.st.pendingChest;
    if (!c) return;
    var mx = maxScoop();
    var pct = parseFloat($("scoopPctRange").value) || 0;
    var w = Math.min(mx, (pct / 100) * c.weight);
    $("scoopInput").value = String(Math.round(w * 100) / 100);
    updateScoopPreview();
  }

  function syncFromWeightInput() {
    var c = S.st && S.st.pendingChest;
    if (!c) return;
    var mx = maxScoop();
    var w = parseFloat($("scoopInput").value);
    if (!Number.isFinite(w) || w < 0) w = 0;
    var clamped = Math.min(mx, w);
    var pct = c.weight > 0 ? (clamped / c.weight) * 100 : 0;
    $("scoopPctRange").value = String(Math.round(pct * 10) / 10);
    updateScoopPreview();
  }

  function setScoopFraction(frac) {
    var c = S.st && S.st.pendingChest;
    if (!c) return;
    var mx = maxScoop();
    var targetW = Math.min(mx, c.weight * frac);
    $("scoopInput").value = String(Math.round(targetW * 100) / 100);
    syncFromWeightInput();
  }

  function scoop(useMax) {
    var c = S.st && S.st.pendingChest;
    if (!c || $("scoopBox").hidden) return;
    var mx = maxScoop();
    var w = useMax ? mx : parseFloat($("scoopInput").value);
    if (!Number.isFinite(w) || w <= 0) {
      $("cNote").textContent = "Enter a scoop amount greater than 0 kg.";
      return;
    }
    if (w > mx + 0.005) {
      $("cNote").textContent = "You can scoop at most " + fmt(mx) + " kg.";
      return;
    }
    act("SCOOP", Math.min(w, mx));
  }

  /* ------------------------------------------------------------------ */
  /* Dungeon Board Rendering                                            */
  /* ------------------------------------------------------------------ */

  function isWallTorch(r, c, rows, cols, grid) {
    if (grid[r][c] !== 1) return false;
    // Deterministic wall torch sconces along upper/outer masonry for atmosphere
    if (r === 0 && c % 4 === 2) return true;
    if ((r === 3 || r === 6) && (c === 0 || c === cols - 1)) return true;
    return false;
  }

  function buildBoard(st) {
    var g = $("grid");
    g.textContent = "";
    S.cells = [];
    document.documentElement.style.setProperty("--cols", String(st.cols));
    g.style.gridTemplateColumns = "repeat(" + st.cols + ", var(--cell))";

    for (var r = 0; r < st.rows; r++) {
      for (var c = 0; c < st.cols; c++) {
        var cell = el("div", "cell");
        cell.setAttribute("role", "gridcell");
        cell.setAttribute("data-r", String(r));
        cell.setAttribute("data-c", String(c));
        g.appendChild(cell);
        S.cells.push(cell);
      }
    }

    S.token = el("div", "token");
    S.token.appendChild(icon("i-player"));
    var face = document.createElement("img");
    face.src = "player.jpg";
    face.alt = "Explorer";
    face.className = "face";
    face.draggable = false;
    face.addEventListener("error", function () { face.remove(); });
    face.addEventListener("load", function () {
      var fallbackSvg = S.token && S.token.querySelector("svg");
      if (fallbackSvg) fallbackSvg.style.display = "none";
    });
    S.token.appendChild(face);
    g.appendChild(S.token);
    S.boardKey = st.levelId + ":" + st.rows + "x" + st.cols;
  }

  function renderBoard(st) {
    var key = st.levelId + ":" + st.rows + "x" + st.cols;
    if (S.boardKey !== key || !S.cells.length) buildBoard(st);

    var byPos = Object.create(null);
    st.chests.forEach(function (ch) { byPos[ch.row + "," + ch.col] = ch; });

    for (var r = 0; r < st.rows; r++) {
      for (var c = 0; c < st.cols; c++) {
        var v = st.grid[r][c];
        var ch = v === 2 ? byPos[r + "," + c] : null;
        var cell = S.cells[r * st.cols + c];
        var isAdj = Math.abs(r - st.player.row) + Math.abs(c - st.player.col) === 1 && v !== 1;
        var sig = (ch ? "c" + ch.type + ch.weight : String(v)) + (isAdj ? ":adj" : "");
        if (cell._sig === sig) continue;
        cell._sig = sig;
        cell.textContent = "";
        cell.removeAttribute("data-tag");
        cell.removeAttribute("title");

        if (v === 1) {
          cell.className = "cell t-wall" + (isWallTorch(r, c, st.rows, st.cols, st.grid) ? " torch" : "");
          cell.setAttribute("aria-label", "Stone wall");
        } else if (v === 9) {
          cell.className = "cell t-exit" + (isAdj ? " clickable-step" : "");
          cell.appendChild(icon("i-exit"));
          cell.setAttribute("aria-label", "Emerald Exit Portal");
          cell.setAttribute("title", "Exit Portal — step here to escape");
        } else if (ch) {
          var isDiv = ch.type === "DIVISIBLE";
          cell.className = "cell t-chest " + (isDiv ? "dust" : "whole") + (isAdj ? " clickable-step" : "");
          cell.appendChild(icon(isDiv ? "i-dust" : "i-whole"));
          cell.setAttribute("data-tag", isDiv ? "%" : "1");
          cell.setAttribute("title", ch.name + " (" + ch.type + ": " + fmt(ch.weight) + " kg, " + fmt(ch.value) + " pts)");
          cell.setAttribute("aria-label", ch.name + " chest");
        } else {
          var variant = "v" + (((r * 7 + c * 13) % 3) + 1);
          cell.className = "cell t-floor " + variant + (isAdj ? " clickable-step" : "");
          cell.setAttribute("aria-label", "Stone floor");
        }
      }
    }

    S.token.style.setProperty("--r", st.player.row);
    S.token.style.setProperty("--c", st.player.col);
  }

  function popup(text, st) {
    var p = el("div", "pop", text);
    p.style.left = "calc(var(--pad) + " + st.player.col + " * (var(--cell) + var(--gap)))";
    p.style.top = "calc(var(--pad) + " + st.player.row + " * (var(--cell) + var(--gap)) - 10px)";
    $("grid").appendChild(p);
    setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 1180);
  }

  /* ------------------------------------------------------------------ */
  /* HUD, Objectives, Capacity Meter & Inventory                        */
  /* ------------------------------------------------------------------ */

  function paintMeter() {
    var st = S.st;
    if (!st) return;
    var pct = st.maxCapacity > 0 ? Math.min(100, (st.currentWeight / st.maxCapacity) * 100) : 0;
    $("meter").style.setProperty("--n", Math.max(1, Math.round(st.maxCapacity)));
    $("meterFill").style.width = pct + "%";
    $("meterFill").className = pct >= 99.99 ? "full" : pct >= 85 ? "warn" : "";
    $("meter").setAttribute("aria-valuenow", String(Math.round(pct)));

    var pv = $("meterPreview");
    var c = st.pendingChest;
    if (c && !$("chestOverlay").hidden) {
      var previewW = c.type === "DIVISIBLE" && !$("scoopBox").hidden
        ? Math.min(parseFloat($("scoopInput").value) || 0, c.weight, room())
        : (c.weight <= room() + EPS ? c.weight : 0);
      pv.style.left = pct + "%";
      pv.style.width = Math.max(0, Math.min(100 - pct, (previewW / st.maxCapacity) * 100)) + "%";
    } else {
      pv.style.width = "0";
    }
  }

  function updateRouteHint(st) {
    var banner = $("routeHintBanner");
    if (!banner || !Storage) return;
    var settings = Storage.getSettings();
    if (!settings.showRouteHints || typeof root.buildRoutePlan !== "function") {
      banner.hidden = true;
      return;
    }
    var tempLv = Object.assign({}, E.getOriginalLevel(), {
      start: st.player,
      chests: st.chests,
      maxMoves: Math.max(1, st.movesLeft)
    });
    var plan = root.buildRoutePlan(tempLv);
    banner.hidden = false;
    if (st.status === "WON") {
      banner.innerHTML = "<b class='emerald'>Route Oracle:</b> Escaped safely through the Exit Portal.";
    } else if (st.movesLeft <= 0 || plan.startToExit >= 1e8) {
      banner.innerHTML = "<b class='crimson'>Route Alert:</b> " +
        (plan.startToExit >= 1e8 ? "Exit is blocked by walls." : "Out of moves — shortest path to exit requires " + plan.startToExit + " moves.");
    } else if (plan.escapable) {
      banner.innerHTML = "<b>Route Oracle:</b> Direct path to exit takes <span class='num emerald'>" + plan.startToExit +
        " moves</span> (" + (st.movesLeft - plan.startToExit) + " detour moves spare).";
    } else {
      banner.innerHTML = "<b class='crimson'>Route Alert:</b> Exit requires " + plan.startToExit + " moves, exceeding remaining " + st.movesLeft + " moves!";
    }
  }

  function paintObjectives(st) {
    var hasLoot = st.playerScore > 0;
    var withinMoves = st.status !== "LOST" && st.movesLeft >= 0;
    var reachedExit = st.status === "WON";

    function setObj(id, stateFlag) {
      var li = $(id);
      if (!li) return;
      li.className = stateFlag === true ? "done" : (stateFlag === false ? "fail" : "");
      li.querySelector(".obj-check").textContent = stateFlag === true ? "✓" : (stateFlag === false ? "!" : "");
    }

    setObj("objLoot", hasLoot ? true : null);
    setObj("objMoves", st.status === "LOST" ? false : (withinMoves ? true : null));
    setObj("objExit", reachedExit ? true : (st.status === "LOST" ? false : null));

    var doneCount = (hasLoot ? 1 : 0) + (st.status !== "LOST" ? 1 : 0) + (reachedExit ? 1 : 0);
    $("objProgressBadge").textContent = doneCount + " / 3";
  }

  function paint(st) {
    var prev = S.prev;
    S.st = st;
    S.prev = st;

    renderBoard(st);

    $("boardRealm").textContent = st.realm || st.levelName;
    $("boardChestCount").textContent = " · " + st.chests.length + " of " + (st.initialChestCount || st.chests.length) + " chests unlooted";
    $("boardDifficulty").textContent = st.difficulty || "Adventurer";

    $("hudLevel").textContent = st.levelName;
    $("hudDesc").textContent = st.description;
    $("hudDiffBadge").textContent = st.difficulty || "Adventurer";

    var totalChests = st.initialChestCount || 1;
    var opened = Math.max(0, totalChests - st.chests.length);
    var progressPct = st.status === "WON" ? 100 : Math.min(95, Math.round((opened / totalChests) * 70 + (st.movesTaken > 0 ? 15 : 0)));
    $("hudRunProgress").textContent = progressPct + "% Progress";

    $("hudMoves").textContent = Math.max(0, st.movesLeft) + " / " + st.maxMoves;
    $("movePill").className = "pill" + (st.movesLeft <= 2 ? " danger" : st.movesLeft <= 5 ? " warn" : "");
    $("hudScore").textContent = fmt(st.playerScore);

    var remCap = Math.max(0, st.remainingCapacity);
    var capPct = st.maxCapacity > 0 ? Math.min(100, Math.round((st.currentWeight / st.maxCapacity) * 100)) : 0;
    $("hudWeight").textContent = fmt(st.currentWeight) + " / " + fmt(st.maxCapacity) + " kg";
    $("hudRemainingCap").textContent = fmt(remCap) + " kg free";
    $("hudCapPct").textContent = capPct + "% full";

    var ev = st.lastEvent;
    var msg = ev && ev.type !== "MOVED" && ev.type !== "LEVEL_LOADED" ? ev.message : "";
    $("toast").textContent = msg;

    var ul = $("hudItems");
    ul.textContent = "";
    $("invCountBadge").textContent = st.collectedItems.length + (st.collectedItems.length === 1 ? " item" : " items");
    if (!st.collectedItems.length) {
      ul.appendChild(el("li", "loot-empty", "Your satchel is empty. Step onto a treasure chest to inspect its contents."));
    } else {
      st.collectedItems.forEach(function (x) {
        var isDiv = x.type === "DIVISIBLE";
        var li = el("li", "loot-card" + (isDiv ? " divisible" : ""));
        var top = el("div", "loot-card-top");
        top.appendChild(el("strong", null, x.name));
        top.appendChild(el("span", "badge" + (isDiv ? " cyan" : ""), isDiv ? Math.round(x.fraction * 100) + "% DIV" : "WHOLE 0/1"));
        var meta = el("div", "loot-card-meta");
        meta.appendChild(el("span", null, fmt(x.takenWeight) + " kg"));
        meta.appendChild(el("span", "gold", "+" + fmt(x.takenValue) + " pts"));
        li.appendChild(top);
        li.appendChild(meta);
        ul.appendChild(li);
      });
    }

    if (prev && prev.levelId === st.levelId && ev && ev.type !== "LEVEL_LOADED") {
      if (st.collectedItems.length > prev.collectedItems.length) {
        var got = st.collectedItems[st.collectedItems.length - 1];
        popup("+" + fmt(got.takenValue) + " pts  +" + fmt(got.takenWeight) + " kg", st);
        if (SFX) SFX.play(got.fraction < 1 ? "scoop" : "loot");
      } else if (st.player.row !== prev.player.row || st.player.col !== prev.player.col) {
        if (SFX) SFX.play("step");
      }
    }

    paintObjectives(st);
    updateRouteHint(st);
    syncChestPanel();
    paintMeter();

    if (st.status !== "PLAYING" && !st.pendingChest) {
      endRun();
    }
  }

  /* ------------------------------------------------------------------ */
  /* End-of-Run Summary & Comparison                                    */
  /* ------------------------------------------------------------------ */

  function itemNames(list) {
    return list.map(function (x) {
      return x.name + (x.fraction < 1 ? " " + Math.round(x.fraction * 100) + "%" : "");
    });
  }

  function makeCmpCard(cls, title, score, best, cap, weight, timeLabel, loot) {
    var c = el("div", "cmp-card " + cls);
    c.appendChild(el("h3", null, title));
    c.appendChild(el("strong", "big-score", score == null ? "Unsupported" : fmt(score) + " pts"));

    var bar = el("div", "progress-track");
    var fill = el("i");
    bar.appendChild(fill);
    c.appendChild(bar);
    requestAnimationFrame(function () {
      fill.style.width = (best > 0 && score != null ? Math.min(100, (score / best) * 100) : 0) + "%";
    });

    var eff = el("div", "kv-row");
    eff.appendChild(el("span", null, "% of DP optimal"));
    eff.appendChild(el("b", null, score == null || best <= 0 ? "-" : Math.round((score / best) * 100) + "%"));
    c.appendChild(eff);

    var wb = el("div", "progress-track wt");
    var wf = el("i");
    wb.appendChild(wf);
    c.appendChild(wb);
    requestAnimationFrame(function () {
      wf.style.width = (cap > 0 ? Math.min(100, (weight / cap) * 100) : 0) + "%";
    });

    var wr = el("div", "kv-row");
    wr.appendChild(el("span", null, "Weight used"));
    wr.appendChild(el("b", null, fmt(weight) + " / " + fmt(cap) + " kg"));
    c.appendChild(wr);

    var tr = el("div", "kv-row");
    tr.appendChild(el("span", null, "Execution time"));
    tr.appendChild(el("b", null, timeLabel));
    c.appendChild(tr);

    var pills = el("div", "pills");
    (loot && loot.length ? loot : ["Nothing"]).forEach(function (t) { pills.appendChild(el("span", null, t)); });
    c.appendChild(pills);
    return c;
  }

  function endRun() {
    if (S.over) return;
    S.over = true;

    var st = S.st;
    var won = st.status === "WON";
    var level = E.getOriginalLevel();
    var cap = level.maxCapacity;
    var plan = root.buildRoutePlan(level);

    var gRes, gTime, dRes, dTime;
    if (Analytics) {
      var gb = Analytics.measureMedian(function () {
        return root.solveGreedy(level.chests, cap, { isFeasible: plan.isFeasible, trace: false });
      }, 15, 25);
      var db = Analytics.measureMedian(function () {
        return root.solveDP(level.chests, cap, { isFeasible: plan.isFeasible, routePlan: plan, trace: false });
      }, 15, 20);
      gRes = gb.result;
      gTime = Analytics.fmtMs(gb.medianMs);
      dRes = db.result;
      dTime = Analytics.fmtMs(db.medianMs);
    } else {
      gRes = root.solveGreedy(level.chests, cap, { isFeasible: plan.isFeasible });
      dRes = root.solveDP(level.chests, cap, { isFeasible: plan.isFeasible, routePlan: plan });
      gTime = "measured";
      dTime = "measured";
    }

    var gScore = gRes ? gRes.score : null;
    var dScore = dRes && dRes.maxScore != null ? dRes.maxScore : null;
    var refBest = Math.max(dScore || 0, gScore || 0, st.playerScore);

    $("endBanner").className = "end-banner" + (won ? "" : " lose");
    $("endTitle").textContent = won ? "Dungeon Escaped!" : "Out of Moves!";
    $("endReason").textContent = won
      ? "You reached the Emerald Exit Portal with " + st.movesLeft + " moves remaining."
      : "Your torch burned out before reaching the exit, so all loot remains sealed in the vault.";

    var cmp = $("cmp");
    cmp.textContent = "";
    cmp.appendChild(makeCmpCard("you", "Your Run", st.playerScore, refBest, cap, st.currentWeight, st.movesTaken + " moves", itemNames(st.collectedItems)));
    cmp.appendChild(makeCmpCard("greedy", "Greedy Heuristic", gScore, refBest, cap, gRes ? gRes.totalWeight : 0, gTime, gRes ? itemNames(gRes.pickedItems) : []));
    cmp.appendChild(makeCmpCard("dp", "DP Optimal (Route-Aware)", dScore, refBest, cap, dRes && dRes.totalWeight != null ? dRes.totalWeight : 0, dTime, dRes ? itemNames(dRes.selectedItems) : []));

    var verdict = $("rVerdict");
    if (dScore == null) {
      verdict.textContent = dRes && dRes.unsupportedReason ? dRes.unsupportedReason : "DP optimum unavailable for this scale.";
    } else if (!won) {
      verdict.textContent = "Escape failed. The route-feasible optimal haul was " + fmt(dScore) + " pts.";
    } else if (st.playerScore >= dScore - EPS) {
      verdict.textContent = "Optimal Victory! You matched the mathematically best score (" + fmt(dScore) + " pts).";
    } else {
      verdict.textContent = "You scored " + fmt(st.playerScore) + " pts (" +
        Math.round((st.playerScore / Math.max(1, dScore)) * 100) + "% of the " + fmt(dScore) + " pt optimum).";
    }

    var ins = $("rInsight");
    if (dRes && dRes.status === "UNSUPPORTED_SCALE") {
      ins.textContent = dRes.unsupportedReason;
    } else if (gScore != null && dScore != null && dScore - gScore > EPS) {
      var gFirst = gRes.pickedItems[0] ? gRes.pickedItems[0].name : "the highest-ratio item";
      if (dRes.routeSubsetsEvaluated > 1) {
        ins.textContent = "Greedy prioritized " + gFirst + " due to its high value-per-kg ratio, consuming too many moves. Held-Karp route planning + Mixed DP found a shorter route yielding " + fmt(dScore) + " pts vs Greedy's " + fmt(gScore) + " pts.";
      } else {
        ins.textContent = "Greedy grabbed " + gFirst + " first because of its high value/weight ratio, blocking better combinations. Dynamic Programming evaluated all 0/1 whole subsets and fractional fills to reach " + fmt(dScore) + " pts vs Greedy's " + fmt(gScore) + " pts.";
      }
    } else if (gScore != null && dScore != null) {
      var allDiv = level.chests.every(function (c) { return c.type === "DIVISIBLE"; });
      ins.textContent = allDiv
        ? "Greedy and DP tie at " + fmt(dScore) + " pts because every item is divisible, where the greedy ratio choice is provably optimal."
        : "Greedy and DP tie at " + fmt(dScore) + " pts here: the highest value-per-kg items fit cleanly alongside fractional/route constraints.";
    }

    var tbl = dRes && dRes.dpTable && dRes.dpTable[0] ? dRes.dpTable : null;
    $("rTable").textContent = tbl
      ? "Whole-Item DP Table: " + tbl.length + " x " + tbl[0].length + " = " + (tbl.length * tbl[0].length) +
        " cells · " + dRes.timeComplexity + (dRes.routeMoves != null ? " · Optimal tour: " + dRes.routeMoves + " moves" : "")
      : (dRes ? dRes.timeComplexity : "");

    // Persist progress & evaluate achievements
    var matchedOptimal = won && dScore != null && st.playerScore >= dScore - EPS;
    var beatGreedy = won && gScore != null && dScore != null && dScore - gScore > EPS && st.playerScore > gScore + EPS;
    if (Storage) {
      Storage.recordRunResult({
        levelId: level.id,
        won: won,
        playerScore: st.playerScore,
        playerWeight: st.currentWeight,
        movesLeft: st.movesLeft,
        matchedOptimal: matchedOptimal,
        beatGreedy: beatGreedy,
        items: st.collectedItems
      });
    }

    var newAchs = Analytics ? Analytics.evaluateAchievements({
      won: won,
      matchedOptimal: matchedOptimal,
      beatGreedy: beatGreedy,
      movesLeft: st.movesLeft,
      maxMoves: level.maxMoves,
      levelName: level.name
    }) : [];

    var achBox = $("endAchievementsBox");
    var achList = $("endAchievementsList");
    if (newAchs.length) {
      achBox.hidden = false;
      achList.textContent = "";
      newAchs.forEach(function (a) {
        achList.appendChild(el("span", "badge", a.title + " (" + a.tier + ")"));
      });
      if (SFX) SFX.play("achievement");
    } else {
      achBox.hidden = true;
    }

    updateHeaderProgress();
    if (SFX) SFX.play(won ? "win" : "lose");
    $("endNext").disabled = levels.length < 2;
    $("endOverlay").hidden = false;
    $("endNext").focus();
  }

  /* ------------------------------------------------------------------ */
  /* Adventure Map (Level Selection Screen)                             */
  /* ------------------------------------------------------------------ */

  function renderLevelMap() {
    var grid = $("levelMapGrid");
    var badge = $("mapSummaryBadge");
    if (!grid) return;

    var data = Storage ? Storage.getFullData() : { levelRecords: {} };
    var cleared = 0;
    grid.textContent = "";

    levels.forEach(function (lv, idx) {
      var rec = data.levelRecords[String(lv.id)] || null;
      if (rec && rec.cleared) cleared++;
      var plan = root.buildRoutePlan(lv);
      var dp = root.solveDP(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible, routePlan: plan, trace: false });

      var statusBadge = rec && rec.optimalCleared
        ? '<span class="badge emerald">Optimal Cleared</span>'
        : rec && rec.cleared
          ? '<span class="badge cyan">Cleared</span>'
          : '<span class="badge stone">Unexplored</span>';

      var card = el("article", "realm-card" + (idx === S.idx ? " active" : ""));
      card.innerHTML =
        '<div class="realm-card-head">' +
          '<div>' +
            '<span class="realm-number">Realm ' + lv.id + " · " + (lv.realm || "Dungeon") + "</span>" +
            '<h3 style="font-size:1.12rem;margin-top:2px">' + lv.name.replace(/^Level \d+:\s*/, "") + "</h3>" +
          "</div>" +
          statusBadge +
        "</div>" +
        '<p class="note small">' + lv.description + "</p>" +
        '<div class="realm-stats">' +
          '<div><span>Chests</span><b>' + lv.chests.length + "</b></div>" +
          '<div><span>Satchel</span><b>' + lv.maxCapacity + " kg</b></div>" +
          '<div><span>Moves</span><b>' + lv.maxMoves + "</b></div>" +
        "</div>" +
        '<div class="realm-footer">' +
          '<div class="small muted">' +
            'Difficulty: <b class="gold">' + (lv.difficulty || "Standard") + "</b>" +
            (rec && rec.cleared ? " · Best: <b class='emerald'>" + fmt(rec.bestScore) + "</b>/" + fmt(dp.maxScore) : " · Opt: <b class='num'>" + fmt(dp.maxScore) + " pts</b>") +
          "</div>" +
          '<button class="btn sm primary" type="button" data-enter="' + idx + '">' + (idx === S.idx ? "Resume" : "Enter Realm") + "</button>" +
        "</div>";
      grid.appendChild(card);
    });

    if (badge) badge.textContent = cleared + " / " + levels.length + " Realms Cleared";
    grid.querySelectorAll("button[data-enter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = parseInt(btn.getAttribute("data-enter"), 10) || 0;
        loadLevel(idx);
        switchView("play");
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Initialization & Event Listeners                                   */
  /* ------------------------------------------------------------------ */

  function init() {
    if (!levels.length || !E || typeof E.loadLevel !== "function") {
      if ($("toast")) $("toast").textContent = "Failed to initialize: levels.js or grid.js missing.";
      return;
    }

    // Preserve HUD portrait fallback if player.jpg cannot load
    var hudFace = $("hudFaceImg");
    var hudFallbackSvg = $("hudAvatarBox") && $("hudAvatarBox").querySelector("svg");
    if (hudFace) {
      hudFace.addEventListener("error", function () { hudFace.remove(); });
      hudFace.addEventListener("load", function () { if (hudFallbackSvg) hudFallbackSvg.style.display = "none"; });
    }
    var legendFace = $("legendFace");
    if (legendFace) {
      legendFace.addEventListener("error", function () {
        var par = legendFace.parentNode;
        legendFace.remove();
        if (par) par.appendChild(icon("i-player"));
      });
    }

    var sel = $("levelSelect");
    levels.forEach(function (lv, i) {
      var o = document.createElement("option");
      o.value = String(i);
      o.textContent = lv.name;
      sel.appendChild(o);
    });

    E.onStateChange(paint);

    // Header navigation tabs
    document.querySelectorAll(".nav-tab[data-view]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchView(btn.getAttribute("data-view"));
      });
    });

    sel.addEventListener("change", function () {
      loadLevel(parseInt(sel.value, 10) || 0);
      switchView("play");
      sel.blur();
    });

    $("restartBtn").addEventListener("click", function () { loadLevel(S.idx); this.blur(); });
    $("endRestart").addEventListener("click", function () { loadLevel(S.idx); });
    $("endNext").addEventListener("click", function () { loadLevel((S.idx + 1) % levels.length); });
    $("endLabBtn").addEventListener("click", function () {
      $("endOverlay").hidden = true;
      if (Lab) Lab.openForLevel(S.idx, "compare");
      switchView("lab");
    });
    $("openLabFromGame").addEventListener("click", function () {
      if (Lab) Lab.openForLevel(S.idx, "greedy");
      switchView("lab");
    });

    $("muteBtn").addEventListener("click", function () {
      if (!Storage) return;
      var cur = Storage.getSettings().soundEnabled;
      applySettings(Storage.updateSettings({ soundEnabled: !cur }));
      this.blur();
    });

    // Settings Modal
    $("settingsBtn").addEventListener("click", openSettings);
    $("closeSettingsBtn").addEventListener("click", closeSettings);
    $("settingsOverlay").addEventListener("click", function (e) {
      if (e.target === $("settingsOverlay")) closeSettings();
    });

    if ($("setSound")) $("setSound").addEventListener("change", function () { applySettings(Storage.updateSettings({ soundEnabled: this.checked })); });
    if ($("setAnimations")) $("setAnimations").addEventListener("change", function () { applySettings(Storage.updateSettings({ animationsEnabled: this.checked })); });
    if ($("setReducedMotion")) $("setReducedMotion").addEventListener("change", function () { applySettings(Storage.updateSettings({ reducedMotion: this.value })); });
    if ($("setTorchlight")) $("setTorchlight").addEventListener("change", function () { applySettings(Storage.updateSettings({ torchlightEnabled: this.checked })); });
    if ($("setTouchPad")) $("setTouchPad").addEventListener("change", function () { applySettings(Storage.updateSettings({ touchPadForce: this.checked })); });
    if ($("setRouteHints")) $("setRouteHints").addEventListener("change", function () { applySettings(Storage.updateSettings({ showRouteHints: this.checked })); });

    if ($("resetProgressBtn")) {
      $("resetProgressBtn").addEventListener("click", function () {
        if (!S.resetConfirmPending) {
          S.resetConfirmPending = true;
          this.textContent = "Confirm Reset?";
          return;
        }
        S.resetConfirmPending = false;
        this.textContent = "Reset Data";
        if (Storage) applySettings(Storage.resetAll().settings);
        updateHeaderProgress();
        if (S.activeView === "map") renderLevelMap();
        if (S.activeView === "achievements" && Analytics) Analytics.renderAchievementsView();
        if (S.activeView === "analytics" && Analytics) Analytics.renderAnalyticsView();
        closeSettings();
      });
    }

    // Chest Modal Events
    $("takeBtn").addEventListener("click", function () { act("TAKE_FULL"); });
    $("scoopBtn").addEventListener("click", function () { scoop(false); });
    $("skipBtn").addEventListener("click", function () { act("SKIP"); });
    $("scoop25Btn").addEventListener("click", function () { setScoopFraction(0.25); });
    $("scoop50Btn").addEventListener("click", function () { setScoopFraction(0.5); });
    $("scoopMaxBtn").addEventListener("click", function () { setScoopFraction(1.0); });
    $("scoopPctRange").addEventListener("input", syncFromPctSlider);
    $("scoopInput").addEventListener("input", syncFromWeightInput);
    $("scoopInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); scoop(false); }
    });

    // Touch D-Pad + Adjacent Grid Click Movement
    document.querySelectorAll(".dpad-btn[data-dir]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        tryMove(btn.getAttribute("data-dir"));
      });
    });

    $("grid").addEventListener("click", function (e) {
      if (!S.st || S.st.status !== "PLAYING" || anyModalOpen()) return;
      var cell = e.target.closest(".cell[data-r][data-c]");
      if (!cell) return;
      var r = parseInt(cell.getAttribute("data-r"), 10);
      var c = parseInt(cell.getAttribute("data-c"), 10);
      var dr = r - S.st.player.row;
      var dc = c - S.st.player.col;
      if (Math.abs(dr) + Math.abs(dc) === 1) {
        if (dr === -1) tryMove("UP");
        else if (dr === 1) tryMove("DOWN");
        else if (dc === -1) tryMove("LEFT");
        else if (dc === 1) tryMove("RIGHT");
      }
    });

    // Analytics selectors
    if ($("analyticsLevelSelect")) {
      $("analyticsLevelSelect").addEventListener("change", function () {
        if (Analytics) Analytics.renderAnalyticsView(parseInt(this.value, 10) || 0);
      });
    }
    if ($("runBenchmarkBtn")) {
      $("runBenchmarkBtn").addEventListener("click", function () {
        if (Analytics) Analytics.renderAnalyticsView(parseInt($("analyticsLevelSelect").value, 10) || 0);
      });
    }

    // Keyboard controls
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !$("settingsOverlay").hidden) {
        e.preventDefault();
        closeSettings();
        return;
      }
      if (S.activeView !== "play" || anyModalOpen()) return;
      var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      var d = KEYS[k];
      if (!d || e.ctrlKey || e.metaKey || e.altKey) return;
      var tag = e.target && e.target.tagName;
      if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
      tryMove(d);
    });

    if (Storage) applySettings(Storage.getSettings());
    if (Lab) Lab.init();
    loadLevel(0);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof window !== "undefined" ? window : globalThis);
