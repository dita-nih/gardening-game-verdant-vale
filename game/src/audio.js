// audio.js — WebAudio oscillator synth for Verdant Vale. All sounds are
// generated in code; nothing is downloaded. Best-effort: never throws.
(function (global) {
  "use strict";

  var ctx = null, muted = false, unlocked = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch (e) { ctx = null; }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted || !unlocked) return;
    var c = ensure();
    if (!c) return;
    try {
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.08, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + dur);
    } catch (e) { /* ignore */ }
  }

  var AudioFX = {
    unlock: function () {
      unlocked = true;
      var c = ensure();
      if (c && c.state === "suspended") { try { c.resume(); } catch (e) {} }
    },
    toggleMute: function () { muted = !muted; return muted; },
    isMuted: function () { return muted; },
    dig: function () { tone(140, 0.12, "triangle", 0.10, 70); },
    plant: function () { tone(520, 0.10, "sine", 0.07, 780); },
    water: function () {
      tone(900, 0.25, "sine", 0.05, 300);
      setTimeout(function () { tone(700, 0.2, "sine", 0.04, 250); }, 90);
    },
    harvest: function () { tone(660, 0.09, "square", 0.05); setTimeout(function () { tone(880, 0.12, "square", 0.05); }, 80); },
    coin: function () { tone(990, 0.08, "sine", 0.07); setTimeout(function () { tone(1320, 0.15, "sine", 0.07); }, 70); },
    weed: function () { tone(300, 0.15, "sawtooth", 0.05, 120); },
    error: function () { tone(160, 0.15, "square", 0.05, 110); },
    season: function () {
      [523, 659, 784].forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.25, "triangle", 0.07); }, i * 110);
      });
    },
    dawn: function () { tone(392, 0.3, "sine", 0.06, 587); },
    gameover: function () {
      [392, 330, 262].forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.35, "triangle", 0.07); }, i * 180);
      });
    },
  };

  global.AudioFX = AudioFX;
})(typeof window !== "undefined" ? window : globalThis);
