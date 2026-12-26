/*
 * music.js - Seamless looping background music controller for Dungeon Loot & Treasure Escape
 * Manages low-volume boom-bap instrumental playback, first-gesture autoplay unlock,
 * smooth fade-in, fanfare ducking, and persistent volume/mute state.
 */
(function (root) {
  "use strict";

  var DEFAULT_VOLUME = 0.18;
  var audioEl = null;
  var enabled = true;
  var targetVolume = DEFAULT_VOLUME;
  var duckFactor = 1.0;
  var fadeTimer = null;
  var duckTimer = null;
  var unlockBound = false;
  var fadeCancelled = false;

  function clampVol(v) {
    if (typeof v !== "number" || !isFinite(v)) return DEFAULT_VOLUME;
    var clamped = Math.max(0, Math.min(1, v));
    return Math.round(clamped * 100) / 100;
  }

  function ensureAudioElement() {
    if (audioEl) return audioEl;
    if (typeof document === "undefined") return null;

    var existing = document.getElementById("bgMusicAudio");
    if (existing) {
      audioEl = existing;
    } else {
      audioEl = document.createElement("audio");
      audioEl.id = "bgMusicAudio";
      audioEl.loop = true;
      audioEl.preload = "auto";
      audioEl.setAttribute("aria-hidden", "true");

      var srcOgg = document.createElement("source");
      srcOgg.src = "music/dungeon-theme.ogg";
      srcOgg.type = "audio/ogg";

      var srcMp3 = document.createElement("source");
      srcMp3.src = "music/dungeon-theme.mp3";
      srcMp3.type = "audio/mpeg";

      audioEl.appendChild(srcOgg);
      audioEl.appendChild(srcMp3);
      document.body.appendChild(audioEl);
    }

    audioEl.loop = true;
    audioEl.muted = !enabled;
    audioEl.volume = effectiveVolume();
    return audioEl;
  }

  function effectiveVolume() {
    if (!enabled) return 0;
    return Math.max(0, Math.min(1, targetVolume * duckFactor));
  }

  function stopFade() {
    if (fadeTimer !== null) {
      clearInterval(fadeTimer);
      fadeTimer = null;
    }
  }

  function rampTo(goal, durationMs) {
    var el = ensureAudioElement();
    if (!el) return;
    stopFade();
    var dest = Math.max(0, Math.min(1, goal));
    if (!durationMs || durationMs <= 20) {
      el.volume = dest;
      return;
    }
    var startVol = typeof el.volume === "number" ? el.volume : 0;
    var steps = Math.max(4, Math.round(durationMs / 25));
    var step = 0;
    fadeTimer = setInterval(function () {
      step += 1;
      var t = Math.min(1, step / steps);
      el.volume = Math.max(0, Math.min(1, startVol + (dest - startVol) * t));
      if (t >= 1) stopFade();
    }, 25);
  }

  function unbindUnlock() {
    if (!unlockBound || typeof document === "undefined") return;
    unlockBound = false;
    document.removeEventListener("pointerdown", onFirstGesture, true);
    document.removeEventListener("keydown", onFirstGesture, true);
    document.removeEventListener("touchstart", onFirstGesture, true);
  }

  function onFirstGesture(e) {
    if (e && e.target && e.target.closest && e.target.closest("#musicMuteBtn")) {
      unbindUnlock();
      return;
    }
    tryStart(true);
  }

  function bindUnlock() {
    if (unlockBound || typeof document === "undefined") return;
    unlockBound = true;
    document.addEventListener("pointerdown", onFirstGesture, true);
    document.addEventListener("keydown", onFirstGesture, true);
    document.addEventListener("touchstart", onFirstGesture, true);
  }

  function tryStart(smoothFade) {
    var el = ensureAudioElement();
    if (!el || !enabled || targetVolume <= 0) return false;
    el.muted = false;
    if (!el.paused) {
      unbindUnlock();
      return true;
    }
    try {
      fadeCancelled = false;
      var goal = effectiveVolume();
      if (smoothFade) {
        el.volume = 0;
      } else {
        el.volume = goal;
      }
      var playPromise = el.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise.then(function () {
          unbindUnlock();
          if (enabled && smoothFade && !fadeCancelled) rampTo(effectiveVolume(), 450);
          else if (enabled) el.volume = effectiveVolume();
        }).catch(function () {
          // Autoplay blocked until direct gesture; keep unlock listeners armed
          el.volume = effectiveVolume();
        });
      } else {
        unbindUnlock();
        if (smoothFade && !fadeCancelled) rampTo(goal, 450);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function init(opts) {
    var cfg = opts || {};
    enabled = cfg.enabled !== false;
    targetVolume = clampVol(typeof cfg.volume === "number" ? cfg.volume : DEFAULT_VOLUME);
    var el = ensureAudioElement();
    if (el) {
      el.muted = !enabled;
      el.volume = clampVol(targetVolume * duckFactor);
    }
    bindUnlock();
  }

  function setEnabled(isOn) {
    enabled = !!isOn;
    var el = ensureAudioElement();
    if (!el) return;
    el.muted = !enabled;
    if (!enabled) {
      stopFade();
      try { el.pause(); } catch (e) { /* optional */ }
    } else {
      el.volume = clampVol(targetVolume * duckFactor);
      tryStart(true);
    }
  }

  function setVolume(vol) {
    targetVolume = clampVol(vol);
    fadeCancelled = true;
    stopFade();
    var el = ensureAudioElement();
    if (!el) return;
    el.volume = clampVol(targetVolume * duckFactor);
    if (targetVolume <= 0) {
      if (!el.paused) {
        try { el.pause(); } catch (e) { /* optional */ }
      }
    } else if (enabled && el.paused && !unlockBound) {
      tryStart(false);
    }
  }

  function duck(durationMs) {
    var el = ensureAudioElement();
    if (!el || !enabled || el.paused) return;
    if (duckTimer !== null) {
      clearTimeout(duckTimer);
      duckTimer = null;
    }
    duckFactor = 0.52;
    rampTo(effectiveVolume(), 90);
    duckTimer = setTimeout(function () {
      duckTimer = null;
      duckFactor = 1.0;
      if (enabled) rampTo(effectiveVolume(), 320);
    }, durationMs || 550);
  }

  function isEnabled() {
    return enabled;
  }

  function getVolume() {
    return targetVolume;
  }

  function isPlaying() {
    return !!(audioEl && !audioEl.paused && !audioEl.muted && enabled && targetVolume > 0);
  }

  function getElement() {
    return ensureAudioElement();
  }

  root.DungeonMusic = {
    DEFAULT_VOLUME: DEFAULT_VOLUME,
    init: init,
    setEnabled: setEnabled,
    isEnabled: isEnabled,
    setVolume: setVolume,
    getVolume: getVolume,
    tryStart: tryStart,
    duck: duck,
    isPlaying: isPlaying,
    getElement: getElement
  };
})(typeof window !== "undefined" ? window : globalThis);
