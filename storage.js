/*
 * storage.js - Persistent localStorage manager for settings, level progress,
 * run analytics history, and achievements. Safe in-memory fallback if storage is restricted.
 */
(function (root) {
  "use strict";

  var STORAGE_KEY = "dungeon_loot_rpg_v2";

  var DEFAULT_DATA = {
    settings: {
      soundEnabled: true,
      musicEnabled: true,
      musicVolume: 0.18,
      animationsEnabled: true,
      reducedMotion: "auto", // "auto" | "reduce" | "full"
      torchlightEnabled: true,
      touchPadForce: false,
      showRouteHints: false
    },
    levelRecords: {}, // levelId -> { cleared, optimalCleared, beatGreedy, bestScore, bestMovesLeft, bestWeight, lastScore, lastWeight, attempts, lastItems }
    achievements: {}, // id -> { unlockedAt, detail }
    stats: {
      totalRuns: 0,
      totalEscapes: 0,
      totalChestsLooted: 0,
      cumulativeScore: 0,
      greedyVisitedInLab: false,
      dpVisitedInLab: false,
      compareVisitedInLab: false,
      tutorialCompleted: false
    }
  };

  var memoryFallback = JSON.parse(JSON.stringify(DEFAULT_DATA));

  function sanitizeSettings(s) {
    var v = s.musicVolume;
    s.musicVolume = (typeof v === "number" && isFinite(v))
      ? Math.max(0, Math.min(1, Math.round(v * 100) / 100))
      : DEFAULT_DATA.settings.musicVolume;
    s.musicEnabled = s.musicEnabled !== false;
    return s;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function load() {
    try {
      var raw = root.localStorage && root.localStorage.getItem(STORAGE_KEY);
      if (!raw) return clone(memoryFallback);
      var parsed = JSON.parse(raw);
      return {
        settings: sanitizeSettings(Object.assign({}, DEFAULT_DATA.settings, parsed.settings || {})),
        levelRecords: parsed.levelRecords || {},
        achievements: parsed.achievements || {},
        stats: Object.assign({}, DEFAULT_DATA.stats, parsed.stats || {})
      };
    } catch (e) {
      return clone(memoryFallback);
    }
  }

  function save(data) {
    memoryFallback = clone(data);
    try {
      if (root.localStorage) {
        root.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      }
    } catch (e) { /* storage quota or privacy mode */ }
  }

  function getSettings() {
    return load().settings;
  }

  function updateSettings(patch) {
    var data = load();
    Object.assign(data.settings, patch || {});
    sanitizeSettings(data.settings);
    save(data);
    return data.settings;
  }

  function getLevelRecord(levelId) {
    var data = load();
    return data.levelRecords[String(levelId)] || null;
  }

  function getAllLevelRecords() {
    return load().levelRecords;
  }

  function recordRunResult(payload) {
    var data = load();
    var idKey = String(payload.levelId);
    var prev = data.levelRecords[idKey] || {
      cleared: false,
      optimalCleared: false,
      beatGreedy: false,
      bestScore: 0,
      bestMovesLeft: 0,
      bestWeight: 0,
      lastScore: 0,
      lastWeight: 0,
      lastMovesLeft: 0,
      attempts: 0,
      lastItems: []
    };

    prev.attempts += 1;
    prev.lastScore = payload.playerScore;
    prev.lastWeight = payload.playerWeight;
    prev.lastMovesLeft = payload.movesLeft;
    prev.lastWon = !!payload.won;
    prev.lastItems = payload.items || [];

    if (payload.won) {
      prev.cleared = true;
      if (payload.playerScore >= prev.bestScore) {
        prev.bestScore = payload.playerScore;
        prev.bestWeight = payload.playerWeight;
        prev.bestMovesLeft = Math.max(prev.bestMovesLeft, payload.movesLeft);
      }
      if (payload.matchedOptimal) prev.optimalCleared = true;
      if (payload.beatGreedy) prev.beatGreedy = true;
      data.stats.totalEscapes += 1;
      data.stats.cumulativeScore = Math.round((data.stats.cumulativeScore + payload.playerScore) * 100) / 100;
    }

    data.stats.totalRuns += 1;
    data.stats.totalChestsLooted += (payload.items ? payload.items.length : 0);
    data.levelRecords[idKey] = prev;
    save(data);
    return data;
  }

  function markLabUsage(mode) {
    var data = load();
    if (mode === "greedy") data.stats.greedyVisitedInLab = true;
    if (mode === "dp") data.stats.dpVisitedInLab = true;
    if (mode === "compare") data.stats.compareVisitedInLab = true;
    save(data);
    return data;
  }

  function isTutorialCompleted() {
    return !!load().stats.tutorialCompleted;
  }

  function setTutorialCompleted(done) {
    var data = load();
    data.stats.tutorialCompleted = !!done;
    save(data);
    return data;
  }

  function getFullData() {
    return load();
  }

  function unlockAchievement(id, detail) {
    var data = load();
    if (data.achievements[id]) return false;
    data.achievements[id] = {
      unlockedAt: new Date().toISOString(),
      detail: detail || ""
    };
    save(data);
    return true;
  }

  function resetAll() {
    var fresh = clone(DEFAULT_DATA);
    save(fresh);
    return fresh;
  }

  root.DungeonStorage = {
    getSettings: getSettings,
    updateSettings: updateSettings,
    getLevelRecord: getLevelRecord,
    getAllLevelRecords: getAllLevelRecords,
    recordRunResult: recordRunResult,
    markLabUsage: markLabUsage,
    isTutorialCompleted: isTutorialCompleted,
    setTutorialCompleted: setTutorialCompleted,
    getFullData: getFullData,
    unlockAchievement: unlockAchievement,
    resetAll: resetAll
  };
})(typeof window !== "undefined" ? window : globalThis);
