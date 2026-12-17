/*
 * grid.js - Dungeon Loot & Treasure Escape
 * Core game state machine: movement, chest prompts, loot state, win/loss.
 *
 * - Vanilla JS, no import/export. Load after levels.js. Exposes window.DungeonEngine.
 * - No DOM and no keyboard handling here: ui.js owns all input and rendering.
 *
 * Cell codes: 0 floor, 1 wall, 2 chest, 8 start, 9 exit
 * Level : { id, name, description, rows, cols, grid, start, exit, maxMoves, maxCapacity, chests }
 * Chest : { id, row, col, name, type: "WHOLE" | "DIVISIBLE", weight, value }
 */
(function (root) {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Constants                                                          */
  /* ------------------------------------------------------------------ */

  var EPS = 1e-6;

  var CELL = Object.freeze({ FLOOR: 0, WALL: 1, CHEST: 2, START: 8, EXIT: 9 });
  var STATUS = Object.freeze({ PLAYING: "PLAYING", WON: "WON", LOST: "LOST" });
  var ITEM_TYPE = Object.freeze({ WHOLE: "WHOLE", DIVISIBLE: "DIVISIBLE" });
  var ACTIONS = Object.freeze({ SKIP: "SKIP", TAKE_FULL: "TAKE_FULL", SCOOP: "SCOOP" });

  var DIRECTIONS = Object.freeze({
    UP: { dRow: -1, dCol: 0 },
    DOWN: { dRow: 1, dCol: 0 },
    LEFT: { dRow: 0, dCol: -1 },
    RIGHT: { dRow: 0, dCol: 1 }
  });

  /* ------------------------------------------------------------------ */
  /* Helpers                                                            */
  /* ------------------------------------------------------------------ */

  function deepClone(obj) {
    return obj == null ? obj : JSON.parse(JSON.stringify(obj));
  }

  // Trim floating-point noise (e.g. 0.30000000000000004 -> 0.3).
  function round(n) {
    return Math.round(n * 1e6) / 1e6;
  }

  function inBounds(row, col, rows, cols) {
    return Number.isInteger(row) && Number.isInteger(col) &&
      row >= 0 && row < rows && col >= 0 && col < cols;
  }

  function isValidCellCode(code) {
    return code === CELL.FLOOR || code === CELL.WALL || code === CELL.CHEST ||
      code === CELL.START || code === CELL.EXIT;
  }

  // Safe even when levels.js was never loaded.
  function getLevelList() {
    var list = root.DUNGEON_LEVELS;
    return Array.isArray(list) && list.length ? list : [];
  }

  // Returns null if valid, otherwise a descriptive reason string.
  function levelProblem(level) {
    if (!level || typeof level !== "object") return "level is not an object";
    var rows = level.rows, cols = level.cols;
    if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows <= 0 || cols <= 0) {
      return "rows and cols must be positive integers";
    }
    if (!Array.isArray(level.grid) || level.grid.length !== rows) return "grid must have " + rows + " rows";
    for (var r = 0; r < rows; r++) {
      if (!Array.isArray(level.grid[r]) || level.grid[r].length !== cols) {
        return "grid row " + r + " must have " + cols + " columns";
      }
      for (var c = 0; c < cols; c++) {
        if (!isValidCellCode(level.grid[r][c])) {
          return "grid cell (" + r + "," + c + ") has invalid code " + level.grid[r][c];
        }
      }
    }
    var s = level.start, e = level.exit;
    if (!s || !inBounds(s.row, s.col, rows, cols)) return "start is missing or out of bounds";
    if (!e || !inBounds(e.row, e.col, rows, cols)) return "exit is missing or out of bounds";
    if (s.row === e.row && s.col === e.col) return "start and exit cannot occupy the same cell";
    if (level.grid[s.row][s.col] === CELL.WALL) return "start is on a wall";
    if (level.grid[s.row][s.col] === CELL.CHEST || level.grid[s.row][s.col] === CELL.EXIT) {
      return "start must be on a floor or start (8) cell";
    }
    if (level.grid[e.row][e.col] === CELL.WALL) return "exit is on a wall";
    if (level.grid[e.row][e.col] === CELL.CHEST) return "exit cannot be on a chest (2) cell";
    if (!Number.isFinite(level.maxCapacity) || !(level.maxCapacity > 0)) return "maxCapacity must be finite and > 0";
    if (!Number.isInteger(level.maxMoves) || !(level.maxMoves > 0)) return "maxMoves must be a positive integer";
    if (!Array.isArray(level.chests)) return "chests must be an array";

    var seenIds = Object.create(null);
    var seenPos = Object.create(null);
    for (var i = 0; i < level.chests.length; i++) {
      var ch = level.chests[i];
      if (!ch || typeof ch.id !== "string" || !ch.id || seenIds[ch.id]) {
        return "chest " + i + " needs a unique non-empty string id";
      }
      seenIds[ch.id] = true;
      if (!inBounds(ch.row, ch.col, rows, cols) || level.grid[ch.row][ch.col] !== CELL.CHEST) {
        return "chest " + ch.id + " is not on a chest (2) cell";
      }
      var posKey = ch.row + "," + ch.col;
      if (seenPos[posKey]) return "chest " + ch.id + " duplicates position (" + posKey + ")";
      seenPos[posKey] = true;
      if (ch.type !== ITEM_TYPE.WHOLE && ch.type !== ITEM_TYPE.DIVISIBLE) {
        return "chest " + ch.id + " type must be WHOLE or DIVISIBLE";
      }
      if (!Number.isFinite(ch.weight) || !(ch.weight > 0) || !Number.isFinite(ch.value) || !(ch.value >= 0)) {
        return "chest " + ch.id + " has invalid weight/value";
      }
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Engine state                                                       */
  /* ------------------------------------------------------------------ */

  var listeners = [];
  var pristineLevel = null; // untouched deep copy, used by restart()

  var state = {
    levelId: null,
    levelName: "",
    difficulty: "",
    realm: "",
    description: "",
    rows: 0,
    cols: 0,
    exit: { row: 0, col: 0 },
    maxCapacity: 0,
    maxMoves: 0,
    movesLeft: 0,
    movesTaken: 0,
    currentWeight: 0,
    playerScore: 0,
    collectedItems: [],
    player: { row: 0, col: 0 },
    grid: [],
    chests: [],
    initialChestCount: 0,
    pendingChest: null, // { row, col, item }
    status: STATUS.PLAYING,
    lastEvent: null // extra: { type, message } for HUD toasts
  };

  function remainingCapacity() {
    return round(Math.max(0, state.maxCapacity - state.currentWeight));
  }

  function findChest(row, col) {
    for (var i = 0; i < state.chests.length; i++) {
      if (state.chests[i].row === row && state.chests[i].col === col) return i;
    }
    return -1;
  }

  function setEvent(type, message) {
    state.lastEvent = { type: type, message: message };
  }

  /** Clean snapshot (deep copy — mutating it never affects the engine). */
  function getState() {
    return {
      levelId: state.levelId,
      levelName: state.levelName,
      difficulty: state.difficulty,
      realm: state.realm,
      description: state.description,
      rows: state.rows,
      cols: state.cols,
      exit: { row: state.exit.row, col: state.exit.col },
      maxCapacity: state.maxCapacity,
      maxMoves: state.maxMoves,
      movesLeft: state.movesLeft,
      movesTaken: state.movesTaken,
      currentWeight: state.currentWeight,
      playerScore: state.playerScore,
      collectedItems: deepClone(state.collectedItems),
      player: { row: state.player.row, col: state.player.col },
      grid: deepClone(state.grid),
      chests: deepClone(state.chests),
      initialChestCount: state.initialChestCount,
      pendingChest: deepClone(state.pendingChest),
      status: state.status,
      remainingCapacity: remainingCapacity(),
      lastEvent: deepClone(state.lastEvent)
    };
  }

  function notify() {
    var snap = getState();
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](getState()); // each listener gets its own copy
      } catch (err) {
        if (root.console) root.console.error("DungeonEngine listener error:", err);
      }
    }
    return snap;
  }

  // Record an event, notify, and return the fresh state (contract: methods return getState()).
  function finish(type, message) {
    setEvent(type, message);
    return notify();
  }

  // After a chest is resolved, the player may have arrived on their last move.
  function checkOutOfMoves() {
    if (state.status === STATUS.PLAYING && !state.pendingChest && state.movesLeft <= 0) {
      state.status = STATUS.LOST;
      return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* Public API                                                         */
  /* ------------------------------------------------------------------ */

  function loadLevel(levelIndexOrObj) {
    var source;
    if (levelIndexOrObj && typeof levelIndexOrObj === "object") {
      source = levelIndexOrObj;
    } else {
      var list = getLevelList();
      var index = typeof levelIndexOrObj === "number" ? levelIndexOrObj : 0;
      if (!list.length) throw new Error("DungeonEngine: window.DUNGEON_LEVELS is missing (load levels.js first).");
      if (index < 0 || index >= list.length) throw new Error("DungeonEngine: level index " + index + " does not exist.");
      source = list[index];
    }
    var problem = levelProblem(source);
    if (problem) throw new Error("DungeonEngine: invalid level (" + problem + ").");

    pristineLevel = deepClone(source); // never mutate caller's data
    var lvl = deepClone(pristineLevel);

    state.levelId = lvl.id;
    state.levelName = lvl.name || "";
    state.difficulty = lvl.difficulty || "Adventurer";
    state.realm = lvl.realm || "";
    state.description = lvl.description || "";
    state.rows = lvl.rows;
    state.cols = lvl.cols;
    state.exit = { row: lvl.exit.row, col: lvl.exit.col };
    state.maxCapacity = lvl.maxCapacity;
    state.maxMoves = lvl.maxMoves;
    state.grid = lvl.grid;
    state.chests = lvl.chests;
    state.initialChestCount = lvl.chests.length;

    // The player is drawn separately: start tile becomes floor, exit tile is forced to 9,
    // and any stray chest tile without a chest object becomes floor.
    for (var r = 0; r < state.rows; r++) {
      for (var c = 0; c < state.cols; c++) {
        var v = state.grid[r][c];
        if (v === CELL.START || (v === CELL.CHEST && findChest(r, c) === -1)) state.grid[r][c] = CELL.FLOOR;
      }
    }
    state.grid[state.exit.row][state.exit.col] = CELL.EXIT;

    state.player = { row: lvl.start.row, col: lvl.start.col };
    state.movesLeft = lvl.maxMoves;
    state.movesTaken = 0;
    state.currentWeight = 0;
    state.playerScore = 0;
    state.collectedItems = [];
    state.pendingChest = null;
    state.status = STATUS.PLAYING;

    return finish("LEVEL_LOADED", "Entered " + (state.levelName || "the dungeon") + ".");
  }

  function restart() {
    return loadLevel(pristineLevel || 0);
  }

  function resolveDirection(a, b) {
    if (typeof a === "number" && typeof b === "number") {
      for (var name in DIRECTIONS) {
        if (DIRECTIONS[name].dRow === a && DIRECTIONS[name].dCol === b) return name;
      }
      return null;
    }
    var key = String(a || "").toUpperCase();
    return DIRECTIONS[key] ? key : null;
  }

  function move(direction, dColArg) {
    if (state.status !== STATUS.PLAYING) return finish("GAME_OVER", "The run is over.");
    if (state.pendingChest) return finish("CHEST_PENDING", "Decide what to do with the chest first.");

    var dirName = resolveDirection(direction, dColArg);
    if (!dirName) return finish("INVALID_DIRECTION", "Unknown direction.");
    var dir = DIRECTIONS[dirName];

    var nextRow = state.player.row + dir.dRow;
    var nextCol = state.player.col + dir.dCol;

    if (!inBounds(nextRow, nextCol, state.rows, state.cols)) return finish("OUT_OF_BOUNDS", "You can't leave the dungeon that way.");
    if (state.grid[nextRow][nextCol] === CELL.WALL) return finish("BLOCKED_WALL", "Stone masonry blocks your path.");

    state.player = { row: nextRow, col: nextCol };
    state.movesLeft -= 1;
    state.movesTaken += 1;

    var cell = state.grid[nextRow][nextCol];

    if (cell === CELL.CHEST) {
      var ci = findChest(nextRow, nextCol);
      if (ci !== -1) {
        var chest = state.chests[ci];
        state.pendingChest = deepClone(chest);
        return finish("CHEST_FOUND", "Discovered " + chest.name + "!");
      }
    } else if (cell === CELL.EXIT) {
      state.status = STATUS.WON;
      return finish("WON", "You escaped with " + state.playerScore + " pts of loot!");
    }

    if (state.movesLeft <= 0) {
      state.status = STATUS.LOST;
      return finish("LOST", "Out of moves! The dungeon claims you.");
    }

    return finish("MOVED", "Moved " + dirName + ".");
  }

  function resolveChest(action, scoopWeight) {
    if (scoopWeight === undefined) scoopWeight = 0;
    if (state.status !== STATUS.PLAYING) return finish("GAME_OVER", "The run is over.");
    if (!state.pendingChest) return finish("NO_PENDING_CHEST", "There is no chest to open.");

    var pc = state.pendingChest;
    var ci = findChest(pc.row, pc.col);
    if (ci === -1) {
      state.pendingChest = null;
      return finish("CHEST_MISSING", "That chest is already empty.");
    }

    var chest = state.chests[ci];
    var item = chest;
    var cap = remainingCapacity();
    var act = String(action || "").toUpperCase();
    var type, message;

    if (act === ACTIONS.SKIP) {
      state.pendingChest = null; // chest stays on grid (2) and can be revisited
      type = "CHEST_SKIPPED";
      message = "You left " + item.name + " behind.";

    } else if (act === ACTIONS.TAKE_FULL) {
      if (item.weight > cap + EPS) {
        return finish("OVER_CAPACITY", "Too heavy! " + item.name + " weighs " + item.weight +
          " kg but only " + cap + " kg capacity is left.");
      }
      var takenWeight = item.weight;
      var takenValue = item.value;
      state.currentWeight = Math.min(state.maxCapacity, round(state.currentWeight + takenWeight));
      state.playerScore = round(state.playerScore + takenValue);
      state.collectedItems.push(Object.assign(deepClone(item), {
        fraction: 1, takenWeight: takenWeight, takenValue: takenValue
      }));
      state.grid[chest.row][chest.col] = CELL.FLOOR;
      state.chests.splice(ci, 1);
      state.pendingChest = null;
      type = "ITEM_TAKEN";
      message = "Claimed " + item.name + " (+" + takenValue + " pts).";

    } else if (act === ACTIONS.SCOOP) {
      if (item.type !== ITEM_TYPE.DIVISIBLE) {
        return finish("NOT_DIVISIBLE", item.name + " can't be split — take it whole or skip it.");
      }
      var maxScoop = Math.min(item.weight, cap);
      var w = round(Number(scoopWeight));
      if (!isFinite(w) || w <= 0) {
        return finish("INVALID_SCOOP", "Scoop must be more than 0 and at most " + maxScoop + " kg.");
      }
      if (maxScoop <= EPS) {
        return finish("INVALID_SCOOP", "Your backpack is full.");
      }
      if (w > maxScoop + EPS) {
        return finish("INVALID_SCOOP", "You can scoop at most " + maxScoop + " kg.");
      }
      w = Math.min(w, maxScoop);

      var before = item.weight;
      var remaining = round(before - w);
      var emptied = remaining <= EPS;
      if (emptied) w = Math.min(before, cap + EPS);
      var actualW = emptied && before <= cap + EPS ? before : w;
      var scoopValue = (emptied && before <= cap + EPS) ? item.value : round(item.value * (actualW / before));
      var fraction = actualW / before;

      state.currentWeight = Math.min(state.maxCapacity, round(state.currentWeight + actualW));
      state.playerScore = round(state.playerScore + scoopValue);
      state.collectedItems.push(Object.assign(deepClone(item), {
        fraction: round(fraction), takenWeight: round(actualW), takenValue: round(scoopValue)
      }));

      if (emptied) {
        state.grid[chest.row][chest.col] = CELL.FLOOR;
        state.chests.splice(ci, 1);
      } else {
        item.weight = remaining;
        item.value = Math.max(0, round(item.value - scoopValue));
      }
      state.pendingChest = null;
      type = "ITEM_SCOOPED";
      message = "Scooped " + round(actualW) + " kg of " + item.name + " (+" + round(scoopValue) + " pts)" +
        (emptied ? "." : ", " + item.weight + " kg left in the chest.");

    } else {
      return finish("INVALID_ACTION", "Unknown chest action: " + action);
    }

    if (checkOutOfMoves()) {
      return finish("LOST", message + " But you're out of moves!");
    }
    return finish(type, message);
  }

  function onStateChange(callback) {
    if (typeof callback !== "function") return function () {};
    listeners.push(callback);
    return function unsubscribe() {
      var i = listeners.indexOf(callback);
      if (i !== -1) listeners.splice(i, 1);
    };
  }

  root.DungeonEngine = {
    loadLevel: loadLevel,
    move: move,
    resolveChest: resolveChest,
    getState: getState,
    onStateChange: onStateChange,
    restart: restart,
    getRemainingCapacity: remainingCapacity,
    getLevelCount: function () { return getLevelList().length; },
    getOriginalLevel: function () { return deepClone(pristineLevel); },
    validateLevel: levelProblem,
    CELL: CELL,
    STATUS: STATUS,
    ACTIONS: ACTIONS
  };

  if (getLevelList().length) loadLevel(0);
})(typeof window !== "undefined" ? window : globalThis);
