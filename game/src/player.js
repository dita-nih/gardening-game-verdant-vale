// player.js — The gardener: WASD movement, collision, the watering can,
// and tool use on garden beds (hoe / plant / water / harvest / weed).
(function (global) {
  "use strict";

  var TOOLS = ["hoe", "seeds", "can", "harvest"];
  var TOOL_NAMES = { hoe: "Hoe", seeds: "Seeds", can: "Watering Can", harvest: "Harvest" };

  function makePlayer(x, y) {
    return {
      x: x, y: y, r: 16, speed: 210,
      face: 1, // 1 right, -1 left
      tool: "can", // start holding the watering can
      seedSel: "carrot", // which seed is selected for planting
      canWater: 100, // watering can level 0..100
      moving: false,
      walkPhase: 0,
    };
  }

  function update(p, keys, dt, world) {
    var dx = 0, dy = 0;
    if (keys["KeyA"] || keys["ArrowLeft"]) dx -= 1;
    if (keys["KeyD"] || keys["ArrowRight"]) dx += 1;
    if (keys["KeyW"] || keys["ArrowUp"]) dy -= 1;
    if (keys["KeyS"] || keys["ArrowDown"]) dy += 1;
    p.moving = dx !== 0 || dy !== 0;
    if (p.moving) {
      var len = Math.hypot(dx, dy);
      dx /= len; dy /= len;
      p.face = dx !== 0 ? (dx > 0 ? 1 : -1) : p.face;
      p.walkPhase += dt * 10;
      var nx = p.x + dx * p.speed * dt;
      var ny = p.y + dy * p.speed * dt;
      if (!world.solidAt(nx, p.y)) p.x = nx;
      if (!world.solidAt(p.x, ny)) p.y = ny;
      p.x = Math.max(24, Math.min(world.W - 24, p.x));
      p.y = Math.max(24, Math.min(world.H - 24, p.y));
    }
    // Standing near the pond refills the watering can.
    if (world.nearPond(p.x, p.y, 110) && p.canWater < 100) {
      p.canWater = Math.min(100, p.canWater + dt * 60);
    }
  }

  // Use the selected tool on a bed. Returns an event string for sound/message.
  function useOnBed(p, bed, inv) {
    if (!bed) return null;
    if (p.tool === "hoe") {
      if (bed.weed) { bed.weed = false; return "weed"; }
      if (bed.crop) return "has-crop";
      if (bed.tilled) return "already-tilled";
      bed.tilled = true; bed.moisture = 35;
      return "till";
    }
    if (p.tool === "seeds") {
      if (bed.weed) return "weed-first";
      if (bed.crop) return "has-crop";
      if (!bed.tilled) return "till-first";
      if ((inv.seeds[p.seedSel] || 0) <= 0) return "no-seed";
      inv.seeds[p.seedSel]--;
      Crops.plantCrop(bed, p.seedSel);
      inv.planted++;
      return "plant:" + p.seedSel;
    }
    if (p.tool === "can") {
      if (!bed.tilled) return "till-first";
      if (p.canWater < 12) return "can-empty";
      p.canWater = Math.max(0, p.canWater - 12);
      bed.moisture = Math.min(100, bed.moisture + 55);
      inv.watered++;
      return "water";
    }
    if (p.tool === "harvest") {
      if (bed.weed) { bed.weed = false; return "weed"; }
      if (!bed.crop) return "nothing";
      if (bed.stage < Crops.CROPS[bed.crop].stages) return "not-ready";
      var cropId = Crops.harvestBed(bed);
      inv.harvest[cropId] = (inv.harvest[cropId] || 0) + 1;
      inv.harvested++;
      return "harvest:" + cropId;
    }
    return null;
  }

  global.Player = {
    makePlayer: makePlayer, update: update, useOnBed: useOnBed,
    TOOLS: TOOLS, TOOL_NAMES: TOOL_NAMES,
  };
})(typeof window !== "undefined" ? window : globalThis);
