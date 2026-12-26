/*
 * ui.js - Beginner-Friendly Fantasy RPG Presentation Controller
 * Manages Home Screen, Interactive Tutorial, Dungeon Play, Level Selection,
 * 3-Option Scoop Discovery Modal, Restart Confirmation, Rewards, Settings, and Behind the Game.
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
  var Music = root.DungeonMusic;
  var Analytics = root.DungeonAnalytics;
  var Lab = root.DungeonLab;

  var TUTORIAL_STEPS = [
    {
      title: "1. Explore the Dungeon",
      body: "Use Arrow Keys, WASD, click nearby floor tiles, or tap the touch arrows to move one square at a time. Stone walls block your path without using up a move.",
      icons: ["i-player", "i-compass"]
    },
    {
      title: "2. Two Types of Treasure",
      body: "Step onto chests to open them. Whole Relics must fit completely in your backpack. Potion & Dust chests can be portioned with a quick 25%, 50%, or 75% scoop!",
      icons: ["i-whole", "i-dust"]
    },
    {
      title: "3. Watch Bag Weight & Moves",
      body: "Every treasure adds weight to your satchel, and every step uses one move from your lantern. Leave enough room and moves to reach the exit safely!",
      icons: ["i-dust", "i-crest"]
    },
    {
      title: "4. Reach the Exit Portal",
      body: "Once you've collected your favorite haul, step onto the glowing green Exit Portal before your moves reach zero to keep your score and unlock new realms.",
      icons: ["i-exit"]
    }
  ];

  var S = {
    idx: 0,
    st: null,
    prev: null,
    over: false,
    shownKey: null,
    boardKey: null,
    cells: [],
    token: null,
    activeView: "home",
    selectedScoopPct: null,
    tutStep: 0,
    tutStartAfter: false,
    resetConfirmPending: false,
    lastFocusedBeforeModal: null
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

  function levelTitle(lv) {
    return lv.playerTitle || lv.name;
  }

  function levelDesc(lv) {
    return lv.playerDesc || lv.description;
  }

  function levelDiff(lv) {
    return lv.playerDifficulty || lv.difficulty || "Easy";
  }

  /* ------------------------------------------------------------------ */
  /* View Navigation, Home Screen & Settings                            */
  /* ------------------------------------------------------------------ */

  function switchView(viewName) {
    S.activeView = viewName;
    if (Lab && viewName !== "behind") Lab.stopTimers();

    var views = ["home", "play", "map", "achievements", "behind"];
    views.forEach(function (v) {
      var panel = $("view-" + v);
      if (panel) panel.hidden = v !== viewName;
    });

    document.querySelectorAll(".nav-tab[data-view]").forEach(function (btn) {
      btn.setAttribute("aria-selected", String(btn.getAttribute("data-view") === viewName));
    });

    if (viewName === "home") updateHomeStats();
    if (viewName === "map") renderLevelMap();
    if (viewName === "achievements" && Analytics) Analytics.renderAchievementsView();
    if (viewName === "behind" && Lab) Lab.renderActiveTab();
  }

  function updateHomeStats() {
    var data = Storage ? Storage.getFullData() : { levelRecords: {} };
    var cleared = levels.filter(function (lv) {
      var rec = data.levelRecords[String(lv.id)];
      return rec && rec.cleared;
    }).length;
    if ($("homeProgressPill")) {
      $("homeProgressPill").textContent = cleared + " / " + levels.length + " Completed";
    }
    var hasProgress = S.st && S.st.status === "PLAYING" && (S.st.movesTaken > 0 || S.st.collectedItems.length > 0);
    if ($("homePlayBtn")) {
      $("homePlayBtn").innerHTML = '<svg class="ic-sm" aria-hidden="true"><use href="#i-play"/></svg> ' +
        (hasProgress ? "Resume Adventure" : "Play Game");
    }
  }

  function applySettings(settings) {
    if (!settings) return;
    if (SFX) SFX.setMuted(!settings.soundEnabled);
    var muteBtn = $("muteBtn");
    var muteLabel = $("muteLabel");
    if (muteBtn) muteBtn.setAttribute("aria-pressed", String(!settings.soundEnabled));
    if (muteLabel) muteLabel.textContent = settings.soundEnabled ? "SFX On" : "SFX Off";

    var musicEnabled = settings.musicEnabled !== false;
    var musicVol = (typeof settings.musicVolume === "number" && isFinite(settings.musicVolume))
      ? Math.max(0, Math.min(1, settings.musicVolume))
      : 0.18;
    var volPct = Math.round(musicVol * 100);
    var musicActive = musicEnabled && volPct > 0;

    if (Music) {
      Music.setVolume(musicVol);
      Music.setEnabled(musicEnabled);
    }

    var musicMuteBtn = $("musicMuteBtn");
    var musicMuteLabel = $("musicMuteLabel");
    if (musicMuteBtn) {
      musicMuteBtn.setAttribute("aria-pressed", String(!musicActive));
      musicMuteBtn.classList.toggle("is-muted", !musicActive);
    }
    if (musicMuteLabel) musicMuteLabel.textContent = musicActive ? "Music" : "Muted";
    if ($("musicVolSlider")) $("musicVolSlider").value = String(volPct);
    if ($("musicVolLabel")) $("musicVolLabel").textContent = volPct + "%";

    document.body.classList.toggle("no-animations", !settings.animationsEnabled);
    document.body.classList.toggle("reduced-motion", settings.reducedMotion === "reduce");
    document.body.classList.toggle("no-torch", !settings.torchlightEnabled);
    document.body.classList.toggle("force-touch", !!settings.touchPadForce);

    if ($("setSound")) $("setSound").checked = !!settings.soundEnabled;
    if ($("setMusicEnabled")) $("setMusicEnabled").checked = musicEnabled;
    if ($("setMusicVolume")) $("setMusicVolume").value = String(volPct);
    if ($("setMusicVolVal")) $("setMusicVolVal").textContent = volPct + "%";
    if ($("setAnimations")) $("setAnimations").checked = !!settings.animationsEnabled;
    if ($("setReducedMotion")) $("setReducedMotion").value = settings.reducedMotion || "auto";
    if ($("setTorchlight")) $("setTorchlight").checked = !!settings.torchlightEnabled;
    if ($("setTouchPad")) $("setTouchPad").checked = !!settings.touchPadForce;
    if ($("setRouteHints")) $("setRouteHints").checked = !!settings.showRouteHints;

    if (S.st) updateRouteHint(S.st);
  }

  function openSettings() {
    S.lastFocusedBeforeModal = document.activeElement;
    S.resetConfirmPending = false;
    if ($("resetProgressBtn")) $("resetProgressBtn").textContent = "Reset Data";
    $("settingsOverlay").hidden = false;
    if ($("closeSettingsBtn")) $("closeSettingsBtn").focus();
  }

  function closeSettings() {
    $("settingsOverlay").hidden = true;
    S.resetConfirmPending = false;
    if (S.lastFocusedBeforeModal && typeof S.lastFocusedBeforeModal.focus === "function") {
      S.lastFocusedBeforeModal.focus();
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
    updateHomeStats();
  }

  /* ------------------------------------------------------------------ */
  /* Beginner Tutorial Overlay                                          */
  /* ------------------------------------------------------------------ */

  function renderTutorialStep() {
    var step = TUTORIAL_STEPS[S.tutStep] || TUTORIAL_STEPS[0];
    $("tutStepBadge").textContent = "Step " + (S.tutStep + 1) + " of " + TUTORIAL_STEPS.length;
    $("tutTitle").textContent = step.title;
    $("tutBody").textContent = step.body;

    var vis = $("tutVisual");
    vis.textContent = "";
    step.icons.forEach(function (icId) {
      if (icId === "i-player") {
        var img = document.createElement("img");
        img.src = "player.jpg";
        img.alt = "Explorer";
        img.className = "face";
        img.style.width = "52px";
        img.style.height = "52px";
        img.addEventListener("error", function () {
          img.remove();
          vis.appendChild(icon("i-player"));
        });
        vis.appendChild(img);
      } else {
        vis.appendChild(icon(icId));
      }
    });

    var dots = $("tutDots");
    dots.textContent = "";
    TUTORIAL_STEPS.forEach(function (_, idx) {
      dots.appendChild(el("span", "tut-dot" + (idx === S.tutStep ? " active" : "")));
    });

    $("tutPrevBtn").disabled = S.tutStep === 0;
    $("tutNextBtn").textContent = S.tutStep >= TUTORIAL_STEPS.length - 1 ? "Start Playing!" : "Next";
  }

  function openTutorial(startAfter) {
    S.lastFocusedBeforeModal = document.activeElement;
    S.tutStep = 0;
    S.tutStartAfter = !!startAfter;
    renderTutorialStep();
    $("tutorialOverlay").hidden = false;
    $("tutNextBtn").focus();
  }

  function closeTutorial(markDone) {
    $("tutorialOverlay").hidden = true;
    if (markDone && Storage) Storage.setTutorialCompleted(true);
    if (S.tutStartAfter) {
      S.tutStartAfter = false;
      switchView("play");
    } else if (S.lastFocusedBeforeModal && typeof S.lastFocusedBeforeModal.focus === "function") {
      S.lastFocusedBeforeModal.focus();
    }
  }

  function startAdventureFromHome() {
    switchView("play");
    if (Storage && !Storage.isTutorialCompleted()) {
      openTutorial(true);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Restart Confirmation & Level Flow                                  */
  /* ------------------------------------------------------------------ */

  function hasActiveProgress() {
    return S.st && S.st.status === "PLAYING" && (S.st.movesTaken > 0 || S.st.collectedItems.length > 0);
  }

  function requestRestart() {
    if (!hasActiveProgress()) {
      loadLevel(S.idx);
      return;
    }
    S.lastFocusedBeforeModal = document.activeElement;
    var itemsCount = S.st.collectedItems.length;
    var movesUsed = S.st.movesTaken;
    $("crMessage").textContent = "You have collected " + itemsCount + (itemsCount === 1 ? " treasure" : " treasures") +
      " and taken " + movesUsed + (movesUsed === 1 ? " step" : " steps") +
      " on this level. Restarting will reset your run from the entrance.";
    $("confirmRestartOverlay").hidden = false;
    $("crCancelBtn").focus();
  }

  function closeRestartConfirm(confirmed) {
    $("confirmRestartOverlay").hidden = true;
    if (confirmed) {
      loadLevel(S.idx);
    } else if (S.lastFocusedBeforeModal && typeof S.lastFocusedBeforeModal.focus === "function") {
      S.lastFocusedBeforeModal.focus();
    }
  }

  function loadLevel(i) {
    var idx = Math.max(0, Math.min(levels.length - 1, i || 0));
    S.idx = idx;
    S.over = false;
    S.shownKey = null;
    S.prev = null;
    S.st = null;
    S.boardKey = null;
    S.selectedScoopPct = null;
    if ($("endOverlay")) $("endOverlay").hidden = true;
    if ($("confirmRestartOverlay")) $("confirmRestartOverlay").hidden = true;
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
    return !$("chestOverlay").hidden ||
      !$("endOverlay").hidden ||
      !$("settingsOverlay").hidden ||
      !$("tutorialOverlay").hidden ||
      !$("confirmRestartOverlay").hidden;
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
  /* Treasure Discovery Modal (Whole vs 25/50/75% Scoop Cards)          */
  /* ------------------------------------------------------------------ */

  function showChest(on) {
    $("chestPanel").hidden = !on;
    $("chestOverlay").hidden = !on;
    if (!on) {
      S.shownKey = null;
      S.selectedScoopPct = null;
    }
  }

  function room() {
    return S.st ? Math.max(0, S.st.remainingCapacity) : 0;
  }

  function updateScoopCardsUI(c, rem) {
    var options = [
      { id: "scoopCard25", pct: 0.25 },
      { id: "scoopCard50", pct: 0.50 },
      { id: "scoopCard75", pct: 0.75 }
    ];

    var anyFit = false;
    var largestFitting = null;

    options.forEach(function (opt) {
      var card = $(opt.id);
      if (!card) return;
      var wt = r2(c.weight * opt.pct);
      var pts = r2(c.value * opt.pct);
      var fits = wt <= rem + EPS && wt > EPS;
      if (fits) {
        anyFit = true;
        largestFitting = opt.pct;
      }

      card.disabled = !fits;
      card.querySelector(".sc-wt").textContent = "+" + fmt(wt) + " kg";
      card.querySelector(".sc-pts").textContent = "+" + fmt(pts) + " pts";
      card.querySelector(".sc-after").textContent = fits
        ? fmt(Math.max(0, rem - wt)) + " kg space left after"
        : "Too heavy (" + fmt(rem) + " kg left)";
    });

    // Default to largest fitting card if current selection is null or disabled
    if (S.selectedScoopPct == null || (c.weight * S.selectedScoopPct > rem + EPS)) {
      S.selectedScoopPct = largestFitting;
    }

    options.forEach(function (opt) {
      var card = $(opt.id);
      if (!card) return;
      var isSel = !card.disabled && S.selectedScoopPct === opt.pct;
      card.classList.toggle("selected", isSel);
      card.setAttribute("aria-checked", String(isSel));
    });

    if (S.selectedScoopPct != null) {
      var selPctLabel = Math.round(S.selectedScoopPct * 100) + "% Scoop";
      var selPts = fmt(c.value * S.selectedScoopPct);
      $("scoopSelectedTag").textContent = "Chosen: " + selPctLabel + " (+" + selPts + " pts)";
      $("scoopSelectedTag").className = "badge";
      $("scoopBtn").disabled = false;
      $("scoopBtn").textContent = "Collect " + selPctLabel;
    } else {
      $("scoopSelectedTag").textContent = "Not enough bag space";
      $("scoopSelectedTag").className = "badge crimson";
      $("scoopBtn").disabled = true;
      $("scoopBtn").textContent = "Collect Scoop";
    }

    paintMeter();
    return anyFit;
  }

  function syncChestPanel() {
    var c = S.st && S.st.pendingChest;
    if (!c) { showChest(false); return; }

    var rem = room();
    var key = [c.id, rem, c.weight].join(",");
    if (key === S.shownKey && !$("chestPanel").hidden) return;
    var firstOpen = $("chestPanel").hidden;
    S.shownKey = key;
    S.selectedScoopPct = null;

    var divisible = c.type === "DIVISIBLE";
    var heavy = c.weight > rem + EPS;

    $("chestShowcase").className = "chest-showcase" + (divisible ? " divisible" : "");
    $("cIcon").firstElementChild.setAttribute("href", divisible ? "#i-dust" : "#i-whole");
    $("cName").textContent = c.name;
    $("cType").textContent = divisible ? "Portionable Treasure" : "Whole Relic";
    $("cType").className = "badge" + (divisible ? " cyan" : "");
    $("cDesc").textContent = c.desc || (divisible
      ? "You can scoop 25%, 50%, or 75% of this treasure into your satchel."
      : "An indivisible treasure — take the whole relic or leave it behind.");

    $("cWeight").textContent = fmt(c.weight) + " kg";
    $("cValue").textContent = fmt(c.value) + " pts";
    $("cRoom").textContent = fmt(rem) + " kg";

    if (!divisible) {
      $("scoopBox").hidden = true;
      $("scoopBtn").hidden = true;
      $("takeBtn").hidden = false;
      $("takeBtn").disabled = heavy;
      $("takeBtn").textContent = "Take Relic (+" + fmt(c.value) + " pts)";
      $("cRuleBox").innerHTML = heavy
        ? "<b>Too heavy right now:</b> This relic weighs <b>" + fmt(c.weight) +
          " kg</b>, but you only have <b>" + fmt(rem) + " kg</b> free in your bag. Skip it to keep exploring."
        : "<b>Whole Relic:</b> Must be taken in full. Packing it adds <b>" + fmt(c.weight) +
          " kg</b> and leaves <b>" + fmt(Math.max(0, rem - c.weight)) + " kg</b> space in your bag.";
    } else {
      $("scoopBox").hidden = false;
      $("scoopBtn").hidden = false;
      $("takeBtn").hidden = true; // Portionable chests use only the 3 clean scoop options (25%, 50%, 75%)
      var anyFit = updateScoopCardsUI(c, rem);
      $("cRuleBox").innerHTML = anyFit
        ? "<b>Choose Your Scoop:</b> Pick <b>25%</b>, <b>50%</b>, or <b>75%</b> below depending on how much bag space you want to save for other chests."
        : "<b>Not Enough Space:</b> Even a 25% scoop (" + fmt(c.weight * 0.25) + " kg) exceeds your remaining <b>" + fmt(rem) + " kg</b> space. Skip this chest and head for the exit!";
    }

    $("cNote").textContent = "";
    showChest(true);
    if (SFX && firstOpen) SFX.play("chest");
    if (firstOpen) {
      var focusTarget = !divisible
        ? (!heavy ? $("takeBtn") : $("skipBtn"))
        : ($("scoopBtn").disabled ? $("skipBtn") : $("scoopBtn"));
      focusTarget.focus();
    }
  }

  function confirmSelectedScoop() {
    var c = S.st && S.st.pendingChest;
    if (!c || c.type !== "DIVISIBLE") return;
    if (S.selectedScoopPct == null) {
      $("cNote").textContent = "Select a 25%, 50%, or 75% scoop option, or choose Skip Chest.";
      return;
    }
    var rem = room();
    var w = Math.round(c.weight * S.selectedScoopPct * 1e6) / 1e6;
    if (w > rem + EPS) {
      $("cNote").textContent = "That scoop is too heavy for your remaining bag space (" + fmt(rem) + " kg).";
      return;
    }
    act("SCOOP", Math.min(w, rem));
  }

  /* ------------------------------------------------------------------ */
  /* Dungeon Board Rendering                                            */
  /* ------------------------------------------------------------------ */

  function isWallTorch(r, c, rows, cols, grid) {
    if (grid[r][c] !== 1) return false;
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
          cell.setAttribute("aria-label", "Green Exit Portal");
          cell.setAttribute("title", "Exit Portal — step here to finish the level");
        } else if (ch) {
          var isDiv = ch.type === "DIVISIBLE";
          cell.className = "cell t-chest " + (isDiv ? "dust" : "whole") + (isAdj ? " clickable-step" : "");
          cell.appendChild(icon(isDiv ? "i-dust" : "i-whole"));
          cell.setAttribute("data-tag", isDiv ? "%" : "1");
          cell.setAttribute("title", ch.name + " (" + fmt(ch.weight) + " kg, " + fmt(ch.value) + " pts)");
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
  /* HUD, Goals, Satchel & Helpful Feedback                             */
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
      var previewW = 0;
      if (c.type === "DIVISIBLE") {
        previewW = S.selectedScoopPct != null ? Math.min(c.weight * S.selectedScoopPct, room()) : 0;
      } else {
        previewW = c.weight <= room() + EPS ? c.weight : 0;
      }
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
      banner.innerHTML = "<b class='emerald'>Path Helper:</b> You reached the Exit Portal safely!";
    } else if (st.movesLeft <= 0 || plan.startToExit >= 1e8) {
      banner.innerHTML = "<b class='crimson'>Path Helper:</b> " +
        (plan.startToExit >= 1e8 ? "The exit is blocked by stone walls." : "Out of moves — the shortest path to the exit takes " + plan.startToExit + " steps.");
    } else if (plan.escapable) {
      banner.innerHTML = "<b>Path Helper:</b> Shortest path to the exit takes <span class='num emerald'>" + plan.startToExit +
        " steps</span> (" + (st.movesLeft - plan.startToExit) + " extra steps to explore).";
    } else {
      banner.innerHTML = "<b class='crimson'>Path Helper:</b> You need " + plan.startToExit + " steps to reach the exit, but only " + st.movesLeft + " moves remain!";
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

  function friendlyFeedbackMessage(st) {
    var ev = st.lastEvent;
    if (!ev || ev.type === "MOVED" || ev.type === "LEVEL_LOADED") return "";
    if (ev.type === "BLOCKED_WALL") return "A stone wall blocks the way — try another direction.";
    if (ev.type === "OUT_OF_BOUNDS") return "Dungeon walls surround the edge — stay inside the vault.";
    if (ev.type === "ITEM_TAKEN" || ev.type === "ITEM_SCOOPED") {
      if (st.remainingCapacity <= EPS) {
        return ev.message + " Your satchel is full — head for the green Exit Portal!";
      }
      if (st.chests.length === 0) {
        return ev.message + " Every chest is cleared — reach the Exit Portal to win!";
      }
      return ev.message + " Keep exploring or head to the Exit Portal.";
    }
    return ev.message;
  }

  function paint(st) {
    var prev = S.prev;
    S.st = st;
    S.prev = st;

    var curLv = levels[S.idx] || {};
    renderBoard(st);

    $("boardRealm").textContent = curLv.realm || levelTitle(curLv);
    $("boardChestCount").textContent = " · " + st.chests.length + " treasure" + (st.chests.length === 1 ? "" : "s") + " left";
    $("boardDifficulty").textContent = levelDiff(curLv);

    $("hudLevel").textContent = levelTitle(curLv);
    $("hudDesc").textContent = levelDesc(curLv);
    $("hudDiffBadge").textContent = levelDiff(curLv);

    var totalChests = st.initialChestCount || 1;
    var uniqueLooted = Object.create(null);
    st.collectedItems.forEach(function (it) { if (it && it.id) uniqueLooted[it.id] = true; });
    var opened = Math.min(totalChests, Object.keys(uniqueLooted).length);
    var progressPct = st.status === "WON" ? 100 : Math.min(95, Math.round((opened / totalChests) * 70 + (st.movesTaken > 0 ? 15 : 0)));
    $("hudRunProgress").textContent = progressPct + "% Done";

    $("hudMoves").textContent = Math.max(0, st.movesLeft) + " / " + st.maxMoves;
    $("movePill").className = "pill" + (st.movesLeft <= 2 ? " danger" : st.movesLeft <= 5 ? " warn" : "");
    $("hudScore").textContent = fmt(st.playerScore);
    if ($("hudChestsLooted")) $("hudChestsLooted").textContent = opened + " / " + totalChests;

    var remCap = Math.max(0, st.remainingCapacity);
    var capPct = st.maxCapacity > 0 ? Math.min(100, Math.round((st.currentWeight / st.maxCapacity) * 100)) : 0;
    $("hudWeight").textContent = fmt(st.currentWeight) + " / " + fmt(st.maxCapacity) + " kg";
    $("hudRemainingCap").textContent = fmt(remCap) + " kg space left";
    $("hudCapPct").textContent = capPct + "% full";

    $("toast").textContent = friendlyFeedbackMessage(st);

    var ul = $("hudItems");
    ul.textContent = "";
    $("invCountBadge").textContent = st.collectedItems.length + (st.collectedItems.length === 1 ? " item" : " items");
    if (!st.collectedItems.length) {
      ul.appendChild(el("li", "loot-empty", "Your satchel is empty. Walk onto any treasure chest to collect loot!"));
    } else {
      st.collectedItems.forEach(function (x) {
        var isDiv = x.type === "DIVISIBLE";
        var li = el("li", "loot-card" + (isDiv ? " divisible" : ""));
        var top = el("div", "loot-card-top");
        top.appendChild(el("strong", null, x.name));
        top.appendChild(el("span", "badge" + (isDiv ? " cyan" : ""), isDiv ? Math.round(x.fraction * 100) + "% Scoop" : "Whole Relic"));
        var meta = el("div", "loot-card-meta");
        meta.appendChild(el("span", null, fmt(x.takenWeight) + " kg"));
        meta.appendChild(el("span", "gold", "+" + fmt(x.takenValue) + " pts"));
        li.appendChild(top);
        li.appendChild(meta);
        ul.appendChild(li);
      });
    }

    var ev = st.lastEvent;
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
    updateHomeStats();
    syncChestPanel();
    paintMeter();

    if (st.status !== "PLAYING" && !st.pendingChest) {
      endRun();
    }
  }

  /* ------------------------------------------------------------------ */
  /* End-of-Run Summary (Player-Friendly, No Technical Jargon)          */
  /* ------------------------------------------------------------------ */

  function itemNames(list) {
    return list.map(function (x) {
      return x.name + (x.fraction < 1 ? " (" + Math.round(x.fraction * 100) + "%)" : "");
    });
  }

  function makeCmpCard(cls, title, score, best, cap, weight, subLabel, loot) {
    var c = el("div", "cmp-card " + cls);
    c.appendChild(el("h3", null, title));
    c.appendChild(el("strong", "big-score", score == null ? "—" : fmt(score) + " pts"));

    var bar = el("div", "progress-track");
    var fill = el("i");
    bar.appendChild(fill);
    c.appendChild(bar);
    requestAnimationFrame(function () {
      fill.style.width = (best > 0 && score != null ? Math.min(100, (score / best) * 100) : 0) + "%";
    });

    var wr = el("div", "kv-row");
    wr.appendChild(el("span", null, "Bag weight"));
    wr.appendChild(el("b", null, fmt(weight) + " / " + fmt(cap) + " kg"));
    c.appendChild(wr);

    var sr = el("div", "kv-row");
    sr.appendChild(el("span", null, "Strategy"));
    sr.appendChild(el("b", null, subLabel));
    c.appendChild(sr);

    var pills = el("div", "pills");
    (loot && loot.length ? loot : ["No treasure"]).forEach(function (t) { pills.appendChild(el("span", null, t)); });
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

    // Run underlying Greedy & DP algorithms silently in the background
    var gRes = root.solveGreedy(level.chests, cap, { isFeasible: plan.isFeasible, trace: false });
    var dRes = root.solveDP(level.chests, cap, { isFeasible: plan.isFeasible, routePlan: plan, trace: false });

    var gScore = gRes ? gRes.score : null;
    var dScore = dRes && dRes.maxScore != null ? dRes.maxScore : null;
    var refBest = Math.max(dScore || 0, gScore || 0, st.playerScore);

    $("endBanner").className = "end-banner" + (won ? "" : " lose");
    $("endTitle").textContent = won ? "Level Complete!" : "Out of Moves!";
    $("endReason").textContent = won
      ? "You escaped safely through the Exit Portal with " + st.movesLeft + " moves to spare!"
      : "Your lantern ran out of steps before you reached the Exit Portal, so your loot stayed behind.";

    var cmp = $("cmp");
    cmp.textContent = "";
    cmp.appendChild(makeCmpCard("you", "Your Run", st.playerScore, refBest, cap, st.currentWeight, st.movesTaken + " steps", itemNames(st.collectedItems)));
    cmp.appendChild(makeCmpCard("greedy", "Quick Treasure Hunt", gScore, refBest, cap, gRes ? gRes.totalWeight : 0, "Fast picks", gRes ? itemNames(gRes.pickedItems) : []));
    cmp.appendChild(makeCmpCard("dp", "Smart Treasure Hunt", dScore, refBest, cap, dRes && dRes.totalWeight != null ? dRes.totalWeight : 0, "Best strategy", dRes ? itemNames(dRes.selectedItems) : []));

    var verdict = $("rVerdict");
    if (dScore == null) {
      verdict.textContent = won ? "You escaped with " + fmt(st.playerScore) + " pts!" : "Better luck next run — try a shorter path to the exit.";
    } else if (!won) {
      verdict.textContent = "Try heading toward the green Exit Portal a little sooner — up to " + fmt(dScore) + " pts can be carried out in time!";
    } else if (st.playerScore >= dScore - EPS) {
      verdict.textContent = "Top Haul! You matched the Smart Treasure Hunt's best possible score (" + fmt(dScore) + " pts)!";
    } else if (gScore != null && st.playerScore > gScore + EPS) {
      verdict.textContent = "Great Strategy! You beat the Quick Treasure Hunt (" + fmt(st.playerScore) + " pts vs " + fmt(gScore) + " pts)!";
    } else {
      verdict.textContent = "Nice escape with " + fmt(st.playerScore) + " pts! Smart Treasure Hunt found a way to carry " + fmt(dScore) + " pts.";
    }

    var ins = $("rInsight");
    if (gScore != null && dScore != null && dScore - gScore > EPS) {
      var gFirst = gRes.pickedItems[0] ? gRes.pickedItems[0].name : "the flashiest chest";
      if (dRes.routeSubsetsEvaluated > 1) {
        ins.textContent = "Tip: Grabbing " + gFirst + " takes a long detour and eats up too many moves. Taking treasures along the shorter path scores " + fmt(dScore) + " pts instead of " + fmt(gScore) + " pts.";
      } else {
        ins.textContent = "Tip: Grabbing the single flashiest chest (" + gFirst + ") fills your bag awkwardly. Skipping it lets you combine other treasures for " + fmt(dScore) + " pts instead of " + fmt(gScore) + " pts!";
      }
    } else if (dScore != null) {
      ins.textContent = "Tip: Filling remaining bag space with 25%, 50%, or 75% scoops helps squeeze maximum value out of every kilogram.";
    }

    var hasNext = S.idx + 1 < levels.length;
    $("rNextStep").textContent = won
      ? (hasNext ? "Click Next Level to raid the next vault, or Play Again to improve your score." : "You've reached the final vault! Replay any level or check your Rewards.")
      : "Click Play Again to retry this dungeon with a fresh lantern.";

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
      levelName: levelTitle(level)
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
    $("endNext").textContent = hasNext ? "Next Level" : "Replay From Level 1";
    $("endOverlay").hidden = false;
    $("endNext").focus();
  }

  /* ------------------------------------------------------------------ */
  /* Level Selection (Adventure Map)                                    */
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
        ? '<span class="badge emerald">Top Haul!</span>'
        : rec && rec.cleared
          ? '<span class="badge cyan">Completed</span>'
          : '<span class="badge stone">New</span>';

      var card = el("article", "realm-card" + (idx === S.idx ? " active" : ""));
      card.innerHTML =
        '<div class="realm-card-head">' +
          '<div>' +
            '<span class="realm-number">Vault ' + lv.id + " · " + (lv.realm || "Dungeon") + "</span>" +
            '<h3 style="font-size:1.12rem;margin-top:2px">' + levelTitle(lv).replace(/^Level \d+:\s*/, "") + "</h3>" +
          "</div>" +
          statusBadge +
        "</div>" +
        '<p class="note small">' + levelDesc(lv) + "</p>" +
        '<div class="realm-stats">' +
          '<div><span>Treasures</span><b>' + lv.chests.length + "</b></div>" +
          '<div><span>Bag Limit</span><b>' + lv.maxCapacity + " kg</b></div>" +
          '<div><span>Moves</span><b>' + lv.maxMoves + "</b></div>" +
        "</div>" +
        '<div class="realm-footer">' +
          '<div class="small muted">' +
            'Difficulty: <b class="gold">' + levelDiff(lv) + "</b>" +
            (rec && rec.cleared ? " · Your Best: <b class='emerald'>" + fmt(rec.bestScore) + "</b>/" + fmt(dp.maxScore) : " · Best Possible: <b class='num'>" + fmt(dp.maxScore) + " pts</b>") +
          "</div>" +
          '<button class="btn sm primary" type="button" data-enter="' + idx + '">' + (idx === S.idx ? "Play Now" : "Enter Vault") + "</button>" +
        "</div>";
      grid.appendChild(card);
    });

    if (badge) badge.textContent = cleared + " / " + levels.length + " Completed";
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

  function bindPortraitFallback(imgEl, fallbackParent) {
    if (!imgEl) return;
    var svg = fallbackParent && fallbackParent.querySelector("svg");
    imgEl.addEventListener("error", function () { imgEl.remove(); });
    imgEl.addEventListener("load", function () { if (svg) svg.style.display = "none"; });
  }

  function init() {
    if (!levels.length || !E || typeof E.loadLevel !== "function") {
      if ($("toast")) $("toast").textContent = "Could not load dungeon levels.";
      return;
    }

    bindPortraitFallback($("hudFaceImg"), $("hudAvatarBox"));
    bindPortraitFallback($("homeFaceImg"), document.querySelector(".home-hero-avatar"));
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
      o.textContent = levelTitle(lv);
      sel.appendChild(o);
    });

    E.onStateChange(paint);

    // Header navigation tabs & brand home button
    document.querySelectorAll(".nav-tab[data-view]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchView(btn.getAttribute("data-view"));
      });
    });
    if ($("brandHomeBtn")) {
      $("brandHomeBtn").addEventListener("click", function () { switchView("home"); });
      $("brandHomeBtn").addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); switchView("home"); }
      });
    }

    // Home Screen Buttons
    if ($("homePlayBtn")) $("homePlayBtn").addEventListener("click", startAdventureFromHome);
    if ($("homeTutorialBtn")) $("homeTutorialBtn").addEventListener("click", function () { openTutorial(false); });
    if ($("homeLevelsBtn")) $("homeLevelsBtn").addEventListener("click", function () { switchView("map"); });
    if ($("homeRewardsBtn")) $("homeRewardsBtn").addEventListener("click", function () { switchView("achievements"); });
    if ($("homeBehindBtn")) {
      $("homeBehindBtn").addEventListener("click", function () {
        if (Lab) Lab.openForLevel(S.idx, "compare");
        switchView("behind");
      });
    }

    // Tutorial Modal Buttons
    if ($("tutPrevBtn")) {
      $("tutPrevBtn").addEventListener("click", function () {
        if (S.tutStep > 0) { S.tutStep--; renderTutorialStep(); }
      });
    }
    if ($("tutNextBtn")) {
      $("tutNextBtn").addEventListener("click", function () {
        if (S.tutStep < TUTORIAL_STEPS.length - 1) {
          S.tutStep++;
          renderTutorialStep();
        } else {
          closeTutorial(true);
        }
      });
    }
    if ($("tutSkipBtn")) $("tutSkipBtn").addEventListener("click", function () { closeTutorial(true); });
    if ($("helpBtn")) $("helpBtn").addEventListener("click", function () { openTutorial(false); });
    if ($("openTutorialFromGame")) $("openTutorialFromGame").addEventListener("click", function () { openTutorial(false); });

    // Confirm Restart Modal
    if ($("crCancelBtn")) $("crCancelBtn").addEventListener("click", function () { closeRestartConfirm(false); });
    if ($("crConfirmBtn")) $("crConfirmBtn").addEventListener("click", function () { closeRestartConfirm(true); });

    sel.addEventListener("change", function () {
      loadLevel(parseInt(sel.value, 10) || 0);
      switchView("play");
      sel.blur();
    });

    $("restartBtn").addEventListener("click", function () {
      if (S.activeView !== "play") switchView("play");
      requestRestart();
      this.blur();
    });
    $("endRestart").addEventListener("click", function () { loadLevel(S.idx); });
    $("endNext").addEventListener("click", function () { loadLevel((S.idx + 1) % levels.length); });
    if ($("endBehindBtn")) {
      $("endBehindBtn").addEventListener("click", function () {
        $("endOverlay").hidden = true;
        if (Lab) Lab.openForLevel(S.idx, "compare");
        switchView("behind");
      });
    }
    if ($("behindBackToPlayBtn")) {
      $("behindBackToPlayBtn").addEventListener("click", function () { switchView("play"); });
    }

    $("muteBtn").addEventListener("click", function () {
      if (!Storage) return;
      var cur = Storage.getSettings().soundEnabled;
      applySettings(Storage.updateSettings({ soundEnabled: !cur }));
      this.blur();
    });

    function onVolumeChange(rawPct) {
      if (!Storage) return;
      var pct = Math.max(0, Math.min(100, parseInt(rawPct, 10) || 0));
      var cur = Storage.getSettings();
      var patch = { musicVolume: Math.round(pct) / 100 };
      if (pct > 0 && cur.musicEnabled === false) patch.musicEnabled = true;
      var updated = Storage.updateSettings(patch);
      applySettings(updated);
      if (Music && updated.musicEnabled && updated.musicVolume > 0) Music.tryStart(false);
    }

    if ($("musicMuteBtn")) {
      $("musicMuteBtn").addEventListener("click", function () {
        if (!Storage) return;
        var cur = Storage.getSettings();
        var nextEnabled = cur.musicEnabled === false ? true : !(cur.musicVolume > 0 ? cur.musicEnabled : false);
        var patch = { musicEnabled: nextEnabled };
        if (nextEnabled && !(cur.musicVolume > 0)) patch.musicVolume = 0.18;
        var updated = Storage.updateSettings(patch);
        applySettings(updated);
        if (Music && updated.musicEnabled) Music.tryStart(true);
        this.blur();
      });
    }
    if ($("musicVolSlider")) {
      $("musicVolSlider").addEventListener("input", function () { onVolumeChange(this.value); });
    }

    // Settings Modal
    $("settingsBtn").addEventListener("click", openSettings);
    $("closeSettingsBtn").addEventListener("click", closeSettings);
    $("settingsOverlay").addEventListener("click", function (e) {
      if (e.target === $("settingsOverlay")) closeSettings();
    });

    if ($("setSound")) $("setSound").addEventListener("change", function () { applySettings(Storage.updateSettings({ soundEnabled: this.checked })); });
    if ($("setMusicEnabled")) {
      $("setMusicEnabled").addEventListener("change", function () {
        var patch = { musicEnabled: this.checked };
        if (this.checked && !(Storage.getSettings().musicVolume > 0)) patch.musicVolume = 0.18;
        var updated = Storage.updateSettings(patch);
        applySettings(updated);
        if (Music && updated.musicEnabled) Music.tryStart(true);
      });
    }
    if ($("setMusicVolume")) {
      $("setMusicVolume").addEventListener("input", function () { onVolumeChange(this.value); });
    }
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
        if (S.activeView === "behind" && Lab) Lab.renderActiveTab();
        closeSettings();
      });
    }

    // Chest Modal Events (Whole Take + 25/50/75% Scoop Cards + Skip)
    $("takeBtn").addEventListener("click", function () { act("TAKE_FULL"); });
    $("scoopBtn").addEventListener("click", confirmSelectedScoop);
    $("skipBtn").addEventListener("click", function () { act("SKIP"); });

    ["scoopCard25", "scoopCard50", "scoopCard75"].forEach(function (cid) {
      var card = $(cid);
      if (!card) return;
      card.addEventListener("click", function () {
        if (card.disabled || !S.st || !S.st.pendingChest) return;
        S.selectedScoopPct = parseFloat(card.getAttribute("data-pct"));
        updateScoopCardsUI(S.st.pendingChest, room());
      });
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

    // Behind-the-Game Analytics selectors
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
      if (e.key === "Escape") {
        if (!$("settingsOverlay").hidden) { e.preventDefault(); closeSettings(); return; }
        if (!$("tutorialOverlay").hidden) { e.preventDefault(); closeTutorial(true); return; }
        if (!$("confirmRestartOverlay").hidden) { e.preventDefault(); closeRestartConfirm(false); return; }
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

    if (Storage) {
      var initSettings = Storage.getSettings();
      if (Music) {
        Music.init({
          enabled: initSettings.musicEnabled !== false,
          volume: typeof initSettings.musicVolume === "number" ? initSettings.musicVolume : 0.18
        });
      }
      applySettings(initSettings);
    }
    if (Lab) Lab.init();
    loadLevel(0);
    switchView("home");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof window !== "undefined" ? window : globalThis);
