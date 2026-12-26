/*
 * sfx.js - Web Audio API synthesizer for fantasy dungeon audio feedback
 */
(function (root) {
  "use strict";

  var ctx = null;
  var muted = false;

  var PRESETS = {
    step: [[220, 0, 0.045, "triangle", 0.06], [155, 0.02, 0.035, "sine", 0.035]],
    bump: [[105, 0, 0.13, "sawtooth", 0.095], [75, 0.05, 0.11, "triangle", 0.065]],
    chest: [[440, 0, 0.08, "triangle", 0.085], [554, 0.07, 0.11, "triangle", 0.085]],
    loot: [[659, 0, 0.09, "triangle", 0.09], [880, 0.07, 0.14, "triangle", 0.09], [1174, 0.14, 0.16, "sine", 0.075]],
    scoop: [[587, 0, 0.07, "sine", 0.08], [784, 0.06, 0.09, "sine", 0.08], [1046, 0.11, 0.13, "triangle", 0.07]],
    win: [[523, 0, 0.14, "triangle", 0.095], [659, 0.11, 0.14, "triangle", 0.095], [784, 0.22, 0.16, "triangle", 0.105], [1047, 0.34, 0.34, "triangle", 0.115]],
    lose: [[293, 0, 0.22, "sawtooth", 0.085], [233, 0.18, 0.24, "sawtooth", 0.08], [164, 0.36, 0.42, "sawtooth", 0.08]],
    achievement: [[659, 0, 0.09, "sine", 0.085], [880, 0.08, 0.11, "sine", 0.09], [1318, 0.16, 0.25, "triangle", 0.10]]
  };

  function beep(freq, start, dur, type, vol) {
    if (!ctx) return;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    var t = ctx.currentTime + start;
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.045, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function play(name) {
    if (muted || !PRESETS[name]) return;
    try {
      if ((name === "win" || name === "lose" || name === "achievement") &&
          root.DungeonMusic && typeof root.DungeonMusic.duck === "function") {
        root.DungeonMusic.duck(650);
      }
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      ctx = ctx || new AC();
      if (ctx.state === "suspended") ctx.resume();
      PRESETS[name].forEach(function (n) {
        beep(n[0], n[1], n[2], n[3], n[4]);
      });
    } catch (e) { /* audio optional */ }
  }

  function setMuted(isMuted) {
    muted = !!isMuted;
  }

  function isMuted() {
    return muted;
  }

  root.DungeonSFX = {
    play: play,
    setMuted: setMuted,
    isMuted: isMuted
  };
})(typeof window !== "undefined" ? window : globalThis);
