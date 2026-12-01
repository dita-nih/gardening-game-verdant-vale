// world.js — Verdant Vale garden generation (seeded, deterministic).
// A fenced garden: 3 rows x 6 tilled beds, a pond (refill the watering can),
// a shed (the shop), trees, wildflowers, paths and fences. All art is drawn
// in code; nothing is loaded from the network.
(function (global) {
  "use strict";

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // World size in pixels. The garden sits in the middle; the rest is meadow.
  var W = 2040, H = 1440;

  function makeWorld(seed) {
    var rand = mulberry32(seed);
    var world = { W: W, H: H, seed: seed, cx: W / 2, cy: H / 2 };

    // --- garden beds: 3 rows x 6 plots, each 120x86 with 26px paths -------
    world.beds = [];
    var bedW = 120, bedH = 86, gapX = 30, gapY = 34;
    var startX = W / 2 - (6 * bedW + 5 * gapX) / 2;
    var startY = 430;
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 6; c++) {
        world.beds.push({
          row: r, col: c,
          x: startX + c * (bedW + gapX),
          y: startY + r * (bedH + gapY),
          w: bedW, h: bedH,
          // Plot state, filled by crops.js at run start:
          tilled: false, crop: null, stage: 0, moisture: 0, weed: false,
          growth: 0, // 0..1 progress to next stage
        });
      }
    }

    // --- pond (bottom-left): refill the watering can here ------------------
    world.pond = { x: 260, y: 1080, rx: 190, ry: 110 };

    // --- shed (top-right): the seed shop -----------------------------------
    world.shed = { x: W - 330, y: 300, w: 210, h: 150 };

    // --- fence around the garden -------------------------------------------
    world.fence = { x: startX - 70, y: startY - 70, w: 6 * bedW + 5 * gapX + 140, h: 3 * bedH + 2 * gapY + 140 };

    // --- decorative trees (outside the fence) ------------------------------
    world.trees = [];
    var treeSpots = [
      [120, 220], [W - 150, 180], [90, 760], [W - 110, 700],
      [330, 120], [W - 420, 130], [150, 1260], [W - 180, 1240],
      [760, 90], [1250, 110], [W - 620, 1320], [560, 1330],
    ];
    for (var t = 0; t < treeSpots.length; t++) {
      world.trees.push({ x: treeSpots[t][0], y: treeSpots[t][1], r: 34 + rand() * 16, hue: rand() });
    }

    // --- wildflowers scattered on the meadow -------------------------------
    world.flowers = [];
    for (var f = 0; f < 150; f++) {
      var fx = 40 + rand() * (W - 80), fy = 40 + rand() * (H - 80);
      if (world.pond && Math.pow((fx - world.pond.x) / world.pond.rx, 2) + Math.pow((fy - world.pond.y) / world.pond.ry, 2) < 1.2) continue;
      if (fx > world.fence.x - 20 && fx < world.fence.x + world.fence.w + 20 &&
          fy > world.fence.y - 20 && fy < world.fence.y + world.fence.h + 20) continue;
      world.flowers.push({ x: fx, y: fy, color: ["#ff6b9d", "#ffd93d", "#c084fc", "#ffffff", "#ff9f43"][Math.floor(rand() * 5)], s: 3 + rand() * 3 });
    }

    // --- stepping-stone path from the gate to the shed ----------------------
    world.stones = [];
    for (var s = 0; s < 9; s++) {
      world.stones.push({ x: W / 2 + 260 + s * 46, y: 300 + Math.sin(s * 1.1) * 14, r: 15 });
    }

    world.isWater = function (x, y) {
      var dx = (x - this.pond.x) / this.pond.rx, dy = (y - this.pond.y) / this.pond.ry;
      return dx * dx + dy * dy < 1;
    };
    world.bedAt = function (x, y) {
      for (var i = 0; i < this.beds.length; i++) {
        var b = this.beds[i];
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
      }
      return null;
    };
    world.nearPond = function (x, y, dist) {
      var dx = Math.max(0, Math.abs(x - this.pond.x) - this.pond.rx);
      var dy = Math.max(0, Math.abs(y - this.pond.y) - this.pond.ry);
      return Math.hypot(dx, dy) < (dist || 90);
    };
    world.nearShed = function (x, y, dist) {
      var cx = Math.max(this.shed.x, Math.min(x, this.shed.x + this.shed.w));
      var cy = Math.max(this.shed.y, Math.min(y, this.shed.y + this.shed.h));
      return Math.hypot(x - cx, y - cy) < (dist || 110);
    };
    world.solidAt = function (x, y) {
      // Trees, shed and pond block walking; beds can be walked around but
      // not through (they are raised).
      if (this.isWater(x, y)) return true;
      if (x >= this.shed.x - 6 && x <= this.shed.x + this.shed.w + 6 &&
          y >= this.shed.y - 6 && y <= this.shed.y + this.shed.h + 6) return true;
      for (var i = 0; i < this.trees.length; i++) {
        var tr = this.trees[i];
        if (Math.hypot(x - tr.x, y - tr.y) < tr.r * 0.55) return true;
      }
      return false;
    };

    return world;
  }

  global.World = { makeWorld: makeWorld, mulberry32: mulberry32 };
})(typeof window !== "undefined" ? window : globalThis);
