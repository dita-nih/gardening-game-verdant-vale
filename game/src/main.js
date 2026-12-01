// main.js — Verdant Vale: boot, game loop, camera, canvas rendering,
// input, tool use, day/season cycle, weeds, and deterministic ?shot=
// staging for screenshots. Plain Canvas 2D + DOM HUD, zero libraries.
(function () {
  "use strict";

  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var params = new URLSearchParams(window.location.search);
  var shotMode = params.get("shot") || "";
  var SEED = 2026;
  var seed = shotMode ? SEED : (parseInt(params.get("seed") || "", 10) || (SEED + Math.floor(Math.random() * 9000)));
  var rand = World.mulberry32(seed);

  var game = {
    state: "title", // title | playing | paused | over
    world: null, player: null, inventory: null,
    day: 1, dayT: 0, // dayT: 0..1 progress through the day
    camX: 0, camY: 0,
    keys: {}, mouse: { x: 0, y: 0, down: false },
    flash: 0, shake: 0,
    drops: [], // watering droplet particles
    weedTimer: 0,
    over: false,
  };
  var TOTAL_DAYS = 16;

  // ---- run setup ------------------------------------------------------------
  function newRun() {
    game.world = World.makeWorld(seed);
    game.player = Player.makePlayer(game.world.cx, game.world.cy + 320);
    game.inventory = Items.makeInventory();
    game.day = 1; game.dayT = 0.15;
    game.state = "playing";
    game.flash = 0; game.shake = 0; game.drops = [];
    // Pre-till a few beds so the garden looks lived-in from the start.
    var beds = game.world.beds;
    beds[0].tilled = true; beds[1].tilled = true; beds[6].tilled = true;
    beds[7].tilled = true; beds[12].tilled = true; beds[13].tilled = true;
    UI.show("title", false); UI.show("gameover", false); UI.show("pause-screen", false);
    UI.show("hud", true);
    UI.renderHUD(game);
    UI.showMessage("Welcome to Verdant Vale! Till soil, plant seeds, water them.");
  }

  function endDay() {
    game.day++;
    game.dayT = 0;
    if (game.day > TOTAL_DAYS) { gameOver(); return; }
    var season = Crops.seasonForDay(game.day);
    var prev = Crops.seasonForDay(game.day - 1);
    if (season.id !== prev.id) {
      AudioFX.season();
      UI.showMessage(season.emoji + " " + season.name + " arrives! " +
        (season.id === "winter" ? "Crops stop growing in the frost." : "New season, new crops to try."));
    } else {
      AudioFX.dawn();
      UI.showMessage("☀ Day " + game.day + " — the garden wakes up.");
    }
    spawnWeeds();
    UI.renderHUD(game);
  }

  function spawnWeeds() {
    // Each dawn, 1-3 weeds sprout on tilled, empty beds.
    var empty = game.world.beds.filter(function (b) { return b.tilled && !b.crop && !b.weed; });
    var n = 1 + Math.floor(rand() * 3);
    for (var i = 0; i < n && empty.length > 0; i++) {
      var idx = Math.floor(rand() * empty.length);
      empty[idx].weed = true;
      empty.splice(idx, 1);
    }
  }

  function gameOver() {
    game.state = "over";
    var inv = game.inventory;
    document.getElementById("final-stats").textContent =
      "Year 1 complete · 🪙" + inv.coins + " coins · 🌾 " + inv.harvested +
      " crops harvested · " + inv.planted + " planted";
    document.getElementById("final-score").textContent =
      "Final score: " + (inv.earned + inv.harvested * 2) + "  (coins earned + harvest bonus)";
    UI.show("gameover", true);
    AudioFX.gameover();
  }

  function togglePause() {
    if (game.state === "playing") { game.state = "paused"; UI.show("pause-screen", true); }
    else if (game.state === "paused") { game.state = "playing"; UI.show("pause-screen", false); }
  }

  // ---- input ------------------------------------------------------------------
  function screenToWorld(sx, sy) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (sx - rect.left) * (canvas.width / rect.width) + game.camX,
      y: (sy - rect.top) * (canvas.height / rect.height) + game.camY,
    };
  }

  function useToolAt(wx, wy) {
    var bed = game.world.bedAt(wx, wy);
    var result = bed ? Player.useOnBed(game.player, bed, game.inventory) : null;
    if (!result) {
      if (game.world.nearPond(wx, wy, 60)) {
        game.player.canWater = 100;
        UI.showMessage("💧 Watering can refilled at the pond!");
        AudioFX.water();
        return;
      }
      return;
    }
    var base = result.split(":")[0];
    if (base === "till") { AudioFX.dig(); UI.showMessage("Soil tilled — ready for seeds."); }
    else if (base === "plant") { AudioFX.plant(); UI.showMessage("Planted " + Crops.CROPS[result.split(":")[1]].name + "! Keep it watered."); }
    else if (base === "water") {
      AudioFX.water();
      for (var i = 0; i < 10; i++) {
        game.drops.push({ x: wx + (rand() - 0.5) * 50, y: wy - 10 - rand() * 30, vy: 90 + rand() * 60, life: 0.6 });
      }
    }
    else if (base === "harvest") { AudioFX.harvest(); UI.showMessage("Harvested a " + Crops.CROPS[result.split(":")[1]].name + "! Sell it at the shed (B)."); }
    else if (base === "weed") { AudioFX.weed(); UI.showMessage("Weed pulled. The beds breathe again."); }
    else if (base === "till-first") { AudioFX.error(); UI.showMessage("Till the soil with the hoe (1) first."); }
    else if (base === "has-crop") { AudioFX.error(); UI.showMessage("Something already grows here."); }
    else if (base === "no-seed") { AudioFX.error(); UI.showMessage("No " + Crops.CROPS[game.player.seedSel].name + " seeds left — buy more at the shed (B)."); }
    else if (base === "can-empty") { AudioFX.error(); UI.showMessage("The watering can is empty! Refill at the pond."); }
    else if (base === "not-ready") { AudioFX.error(); UI.showMessage("Not ripe yet — keep watering!"); }
    else if (base === "weed-first") { AudioFX.error(); UI.showMessage("A weed blocks this bed — pull it with the hoe (1)."); }
    else if (base === "already-tilled") { AudioFX.error(); UI.showMessage("Already tilled."); }
    else if (base === "nothing") { AudioFX.error(); UI.showMessage("Nothing to harvest here."); }
    UI.renderHUD(game);
  }

  window.addEventListener("keydown", function (e) {
    if (e.code === "KeyP") { togglePause(); return; }
    if (e.code === "KeyH") { UI.show("help-panel", !UI.isShown("help-panel")); return; }
    if (e.code === "KeyM") { var m = AudioFX.toggleMute(); UI.showMessage(m ? "🔇 Sound off" : "🔊 Sound on"); return; }
    if (e.code === "KeyB") {
      if (UI.isShown("shop-panel")) { UI.show("shop-panel", false); }
      else { UI.renderShop(game); UI.show("shop-panel", true); }
      return;
    }
    if (e.code === "Digit1") game.player.tool = "hoe";
    if (e.code === "Digit2") game.player.tool = "seeds";
    if (e.code === "Digit3") game.player.tool = "can";
    if (e.code === "Digit4") game.player.tool = "harvest";
    if (e.code === "KeyQ") {
      var idx = Crops.CROP_LIST.indexOf(game.player.seedSel);
      game.player.seedSel = Crops.CROP_LIST[(idx + 1) % Crops.CROP_LIST.length];
      game.player.tool = "seeds";
    }
    game.keys[e.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].indexOf(e.code) >= 0) e.preventDefault();
    UI.renderHUD(game);
  });
  window.addEventListener("keyup", function (e) { game.keys[e.code] = false; });
  canvas.addEventListener("mousemove", function (e) { game.mouse.x = e.clientX; game.mouse.y = e.clientY; });
  canvas.addEventListener("click", function (e) {
    if (game.state !== "playing") return;
    var w = screenToWorld(e.clientX, e.clientY);
    useToolAt(w.x, w.y);
  });

  // ---- update -----------------------------------------------------------------
  function update(dt) {
    if (game.state !== "playing") return;
    Player.update(game.player, game.keys, dt, game.world);
    // In ?shot= staging the clock and the crops are frozen so screenshots
    // are deterministic.
    if (shotMode) return;
    // Day clock advances; crops grow only while the day runs.
    game.dayT += dt / Crops.DAY_SECONDS;
    if (game.dayT >= 1) endDay();
    var season = Crops.seasonForDay(game.day);
    for (var i = 0; i < game.world.beds.length; i++) {
      Crops.tickBed(game.world.beds[i], dt, season.id, rand);
    }
    for (var d = game.drops.length - 1; d >= 0; d--) {
      var drop = game.drops[d];
      drop.y += drop.vy * dt; drop.life -= dt;
      if (drop.life <= 0) game.drops.splice(d, 1);
    }
    if (game.flash > 0) game.flash = Math.max(0, game.flash - dt * 2);
    if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 20);
    game.camX = Math.max(0, Math.min(game.world.W - canvas.width, game.player.x - canvas.width / 2));
    game.camY = Math.max(0, Math.min(game.world.H - canvas.height, game.player.y - canvas.height / 2));
  }

  // ---- rendering ---------------------------------------------------------------
  function drawCrop(x, y, bed) {
    var crop = Crops.CROPS[bed.crop];
    var cx = x + bed.w / 2;
    if (bed.stage <= 0) {
      // Seeds: little dots in the furrows.
      ctx.fillStyle = "#8a6d3b";
      for (var i = 0; i < 3; i++) ctx.fillRect(x + 20 + i * 36, y + bed.h / 2 - 2, 5, 5);
      return;
    }
    var h = bed.stage === 1 ? 14 : bed.stage === 2 ? 26 : 40;
    var spread = bed.stage === 1 ? 8 : bed.stage === 2 ? 16 : 26;
    ctx.strokeStyle = crop.leaf; ctx.lineWidth = 4; ctx.lineCap = "round";
    for (var s = -1; s <= 1; s++) {
      ctx.beginPath();
      ctx.moveTo(cx + s * spread, y + bed.h - 8);
      ctx.quadraticCurveTo(cx + s * spread * 1.6, y + bed.h - h, cx + s * spread * 1.2, y + bed.h - h - 8);
      ctx.stroke();
    }
    if (bed.stage >= 2) {
      // Leaves.
      ctx.fillStyle = crop.leaf;
      for (var l = -1; l <= 1; l++) {
        ctx.beginPath();
        ctx.ellipse(cx + l * spread, y + bed.h - h + 4, 12, 7, l * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (bed.stage >= crop.stages) {
      // Ripe crop: draw the fruit/vegetable.
      ctx.fillStyle = crop.color;
      if (bed.crop === "carrot") {
        ctx.beginPath(); ctx.moveTo(cx - 9, y + bed.h - 30); ctx.lineTo(cx + 9, y + bed.h - 30);
        ctx.lineTo(cx, y + bed.h - 8); ctx.closePath(); ctx.fill();
      } else if (bed.crop === "pumpkin") {
        ctx.beginPath(); ctx.ellipse(cx, y + bed.h - 22, 22, 16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#7d6608"; ctx.fillRect(cx - 2, y + bed.h - 42, 4, 8);
      } else if (bed.crop === "sunflower") {
        ctx.fillStyle = "#f1c40f";
        for (var p = 0; p < 8; p++) {
          var a = p * Math.PI / 4;
          ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * 14, y + bed.h - 44 + Math.sin(a) * 14, 7, 4, a, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "#7d6608"; ctx.beginPath(); ctx.arc(cx, y + bed.h - 44, 9, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(cx - 8, y + bed.h - 26, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + 8, y + bed.h - 30, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx, y + bed.h - 18, 8, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (bed.moisture <= 20 && bed.stage < crop.stages) {
      // Dry soil warning: little crack marks.
      ctx.strokeStyle = "rgba(120,72,20,0.7)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 12, y + 14); ctx.lineTo(x + 24, y + 24);
      ctx.moveTo(x + bed.w - 12, y + 12); ctx.lineTo(x + bed.w - 26, y + 22); ctx.stroke();
    }
  }

  function drawBed(b) {
    // Soil: darker when wet, pale when dry.
    var wet = b.moisture / 100;
    var base = b.tilled ? (wet > 0.5 ? "#6b4a2f" : "#8a6d4b") : "#5d8a48";
    ctx.fillStyle = base;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = "#4a3520"; ctx.lineWidth = 3;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    if (b.tilled) {
      // Furrow lines.
      ctx.strokeStyle = "rgba(0,0,0,0.18)"; ctx.lineWidth = 2;
      for (var f = 1; f < 4; f++) {
        ctx.beginPath(); ctx.moveTo(b.x + 6, b.y + f * b.h / 4);
        ctx.lineTo(b.x + b.w - 6, b.y + f * b.h / 4); ctx.stroke();
      }
      // Moisture sheen.
      if (wet > 0.4) {
        ctx.fillStyle = "rgba(40,80,160," + (0.10 + wet * 0.12) + ")";
        ctx.fillRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6);
      }
    }
    if (b.crop) drawCrop(b.x, b.y, b);
    if (b.weed) {
      // Spiky weed tuft.
      ctx.strokeStyle = "#1e8449"; ctx.lineWidth = 3; ctx.lineCap = "round";
      var wx = b.x + b.w / 2, wy = b.y + 18;
      for (var w = -2; w <= 2; w++) {
        ctx.beginPath(); ctx.moveTo(wx, wy + 14);
        ctx.quadraticCurveTo(wx + w * 8, wy, wx + w * 12, wy - 12); ctx.stroke();
      }
    }
  }

  function drawPlayer(p) {
    var bob = p.moving ? Math.sin(p.walkPhase) * 3 : 0;
    ctx.save();
    ctx.translate(p.x - game.camX, p.y - game.camY);
    // Shadow.
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath(); ctx.ellipse(0, 14, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
    // Body: green overalls.
    ctx.fillStyle = "#2e7d32";
    ctx.fillRect(-10, -6 + bob * 0.4, 20, 20);
    // Head + straw hat.
    ctx.fillStyle = "#f1c27d";
    ctx.beginPath(); ctx.arc(0, -14 + bob * 0.4, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f7dc6f";
    ctx.beginPath(); ctx.ellipse(0, -20 + bob * 0.4, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d4ac0d";
    ctx.fillRect(-8, -26 + bob * 0.4, 16, 7);
    // Tool in hand: watering can, hoe, seed pouch or basket.
    var hx = p.face * 16, hy = -2 + bob * 0.4;
    if (p.tool === "can") {
      ctx.fillStyle = "#2e86c1";
      ctx.fillRect(hx - 8, hy - 6, 16, 12);
      ctx.fillStyle = "#1a5276";
      ctx.fillRect(hx - 8, hy - 10, 6, 5);
      ctx.strokeStyle = "#1a5276"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(hx + p.face * 8, hy - 2); ctx.lineTo(hx + p.face * 20, hy + 6); ctx.stroke();
      if (p.canWater < 25) { ctx.fillStyle = "#e74c3c"; ctx.font = "bold 12px sans-serif"; ctx.fillText("!", hx - 3, hy - 14); }
    } else if (p.tool === "hoe") {
      ctx.strokeStyle = "#7d6608"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(hx, hy + 8); ctx.lineTo(hx + p.face * 4, hy - 14); ctx.stroke();
      ctx.fillStyle = "#95a5a6";
      ctx.fillRect(hx + p.face * 4 - 8, hy - 18, 16, 5);
    } else if (p.tool === "seeds") {
      ctx.fillStyle = "#a569bd";
      ctx.beginPath(); ctx.arc(hx, hy, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold 10px sans-serif"; ctx.fillText("✿", hx - 5, hy + 4);
    } else {
      ctx.fillStyle = "#a67c52";
      ctx.beginPath(); ctx.arc(hx, hy, 10, 0, Math.PI); ctx.fill();
      ctx.fillRect(hx - 10, hy - 2, 20, 4);
    }
    ctx.restore();
  }

  function render(nowSec) {
    var w = game.world;
    var season = Crops.seasonForDay(game.day);
    var sx = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
    var sy = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
    ctx.save();
    ctx.translate(sx, sy);
    // Sky-tinted background = meadow ground.
    ctx.fillStyle = season.ground;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Mown-grass stripes.
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    for (var s = 0; s < canvas.height; s += 80) ctx.fillRect(0, s - (game.camY % 80), canvas.width, 40);
    // Stepping stones.
    ctx.fillStyle = "#b2babb";
    for (var i = 0; i < w.stones.length; i++) {
      var st = w.stones[i];
      ctx.beginPath(); ctx.ellipse(st.x - game.camX, st.y - game.camY, st.r, st.r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Pond.
    ctx.fillStyle = "#5dade2";
    ctx.beginPath(); ctx.ellipse(w.pond.x - game.camX, w.pond.y - game.camY, w.pond.rx, w.pond.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath(); ctx.ellipse(w.pond.x - game.camX - 40, w.pond.y - game.camY - 20, 60, 14, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#1a5276"; ctx.font = "bold 15px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("💧 Pond — refill your can", w.pond.x - game.camX, w.pond.y - game.camY + 6);
    // Fence around the garden.
    ctx.strokeStyle = "#8d6e63"; ctx.lineWidth = 6;
    ctx.strokeRect(w.fence.x - game.camX, w.fence.y - game.camY, w.fence.w, w.fence.h);
    ctx.fillStyle = "#8d6e63";
    for (var fx = w.fence.x; fx <= w.fence.x + w.fence.w; fx += 60) {
      ctx.fillRect(fx - game.camX - 3, w.fence.y - game.camY - 10, 6, 16);
      ctx.fillRect(fx - game.camX - 3, w.fence.y + w.fence.h - game.camY - 6, 6, 16);
    }
    // Beds.
    for (var b = 0; b < w.beds.length; b++) {
      var bed = w.beds[b];
      ctx.save(); ctx.translate(-game.camX, -game.camY);
      drawBed(bed);
      ctx.restore();
    }
    // Wildflowers.
    for (var f = 0; f < w.flowers.length; f++) {
      var fl = w.flowers[f];
      ctx.fillStyle = fl.color;
      ctx.beginPath(); ctx.arc(fl.x - game.camX, fl.y - game.camY, fl.s, 0, Math.PI * 2); ctx.fill();
    }
    // Trees (season-coloured canopy).
    for (var t = 0; t < w.trees.length; t++) {
      var tr = w.trees[t];
      ctx.fillStyle = "#6e4b2a";
      ctx.fillRect(tr.x - game.camX - 5, tr.y - game.camY, 10, 26);
      ctx.fillStyle = season.leaf;
      ctx.beginPath(); ctx.arc(tr.x - game.camX, tr.y - game.camY - 14, tr.r, 0, Math.PI * 2); ctx.fill();
    }
    // Shed (shop).
    ctx.fillStyle = "#a67c52";
    ctx.fillRect(w.shed.x - game.camX, w.shed.y - game.camY, w.shed.w, w.shed.h);
    ctx.fillStyle = "#7d3c98";
    ctx.beginPath();
    ctx.moveTo(w.shed.x - game.camX - 12, w.shed.y - game.camY);
    ctx.lineTo(w.shed.x - game.camX + w.shed.w / 2, w.shed.y - game.camY - 60);
    ctx.lineTo(w.shed.x - game.camX + w.shed.w + 12, w.shed.y - game.camY);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 18px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("🏪 SEED SHOP (B)", w.shed.x - game.camX + w.shed.w / 2, w.shed.y - game.camY + 60);
    ctx.font = "13px sans-serif";
    ctx.fillText("buy seeds · sell harvests", w.shed.x - game.camX + w.shed.w / 2, w.shed.y - game.camY + 84);
    // Water droplets.
    ctx.fillStyle = "#4aa3df";
    for (var d = 0; d < game.drops.length; d++) {
      var drop = game.drops[d];
      ctx.beginPath(); ctx.arc(drop.x - game.camX, drop.y - game.camY, 3, 0, Math.PI * 2); ctx.fill();
    }
    // Player.
    if (game.player) drawPlayer(game.player);
    // Target highlight: the bed under the mouse cursor.
    if (game.state === "playing") {
      var wp = screenToWorld(game.mouse.x, game.mouse.y);
      var hover = w.bedAt(wp.x, wp.y);
      if (hover) {
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 3;
        ctx.strokeRect(hover.x - game.camX, hover.y - game.camY, hover.w, hover.h);
        var label = hover.weed ? "Weed! Pull it (hoe)" :
          !hover.tilled ? "Untilled — hoe (1)" :
          !hover.crop ? "Tilled — plant " + Crops.CROPS[game.player.seedSel].name + " (2)" :
          hover.stage >= Crops.CROPS[hover.crop].stages ? Crops.CROPS[hover.crop].name + " ready! Harvest (4)" :
          Crops.CROPS[hover.crop].name + " · " + Crops.stageName(hover) + " · water " + Math.round(hover.moisture) + "%";
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        var tw = ctx.measureText(label).width + 16;
        ctx.fillRect(hover.x - game.camX + hover.w / 2 - tw / 2, hover.y - game.camY - 26, tw, 20);
        ctx.fillStyle = "#fff"; ctx.font = "13px sans-serif";
        ctx.fillText(label, hover.x - game.camX + hover.w / 2, hover.y - game.camY - 12);
      }
    }
    // Seasonal tint overlay.
    if (season.id === "autumn") { ctx.fillStyle = "rgba(255,140,0,0.07)"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    if (season.id === "winter") { ctx.fillStyle = "rgba(200,220,255,0.18)"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.restore();
    var flashEl = document.getElementById("flash");
    flashEl.style.opacity = game.flash > 0 ? game.flash : 0;
  }

  // ---- deterministic screenshot staging ---------------------------------------
  function applyShot() {
    newRun();
    var p = game.player, w = game.world;
    // Stand the gardener among the beds, watering can in hand.
    p.x = w.beds[7].x + 60; p.y = w.beds[7].y + w.beds[7].h + 60;
    p.tool = "can"; p.canWater = 78;
    function setBed(i, cropId, stage, moisture, weed) {
      var b = w.beds[i];
      b.tilled = true; b.crop = cropId || null;
      if (cropId) { Crops.plantCrop(b, cropId); b.stage = stage; b.growth = stage / Crops.CROPS[cropId].stages; b.moisture = moisture; }
      if (weed) b.weed = true;
    }
    if (shotMode === "spring") {
      game.day = 2; game.dayT = 0.3;
      setBed(0, "carrot", 1, 70); setBed(1, "carrot", 2, 65); setBed(2, "lettuce", 1, 80);
      setBed(6, "lettuce", 2, 55); setBed(7, "tomato", 1, 75); setBed(8, null, 0, 0);
      setBed(12, "carrot", 2, 60); setBed(13, "sunflower", 1, 70);
      game.inventory.seeds = { carrot: 4, lettuce: 3, tomato: 2, pumpkin: 1, sunflower: 2 };
      game.inventory.harvest = { carrot: 0, lettuce: 0, tomato: 0, pumpkin: 0, sunflower: 0 };
      UI.showMessage("🌸 Spring, Day 2 — beds at several stages of growth.");
    } else if (shotMode === "summer") {
      game.day = 6; game.dayT = 0.35;
      setBed(0, "tomato", 4, 70); setBed(1, "tomato", 4, 65); setBed(2, "sunflower", 4, 80);
      setBed(6, "carrot", 3, 60); setBed(7, "tomato", 3, 75); setBed(8, "sunflower", 4, 70);
      setBed(12, "lettuce", 3, 55); setBed(13, "pumpkin", 2, 65);
      game.inventory.seeds = { carrot: 2, lettuce: 1, tomato: 3, pumpkin: 2, sunflower: 1 };
      game.inventory.harvest = { carrot: 3, lettuce: 2, tomato: 1, pumpkin: 0, sunflower: 0 };
      game.inventory.coins = 48; game.inventory.earned = 48;
      UI.showMessage("☀️ Summer, Day 6 — tomatoes and sunflowers ripe for harvest!");
    } else if (shotMode === "harvest") {
      game.day = 7; game.dayT = 0.5;
      setBed(0, "pumpkin", 4, 60); setBed(1, "tomato", 4, 70); setBed(2, "carrot", 3, 65);
      setBed(6, "lettuce", 3, 60); setBed(7, "sunflower", 4, 75); setBed(8, null, 0, 0);
      game.inventory.seeds = { carrot: 5, lettuce: 4, tomato: 3, pumpkin: 2, sunflower: 3 };
      game.inventory.harvest = { carrot: 6, lettuce: 4, tomato: 5, pumpkin: 2, sunflower: 3 };
      game.inventory.coins = 86; game.inventory.earned = 86; game.inventory.harvested = 20;
      p.x = w.shed.x - 60; p.y = w.shed.y + 90;
      UI.renderShop(game); UI.show("shop-panel", true);
      UI.showMessage("🧺 Harvest day! Sell at the shed shop.");
    } else if (shotMode === "autumn") {
      game.day = 10; game.dayT = 0.3;
      setBed(0, "pumpkin", 4, 55); setBed(1, "pumpkin", 3, 60); setBed(2, "sunflower", 4, 65);
      setBed(6, "carrot", 3, 50); setBed(7, "tomato", 2, 55); setBed(8, "lettuce", 2, 60);
      setBed(12, "pumpkin", 4, 70); setBed(13, "carrot", 2, 55);
      w.beds[3].tilled = true; w.beds[3].weed = true;
      game.inventory.seeds = { carrot: 3, lettuce: 2, tomato: 1, pumpkin: 4, sunflower: 1 };
      game.inventory.harvest = { carrot: 4, lettuce: 1, tomato: 2, pumpkin: 3, sunflower: 2 };
      game.inventory.coins = 120; game.inventory.earned = 120; game.inventory.harvested = 28;
      UI.showMessage("🍂 Autumn, Day 10 — pumpkins ripe before the frost.");
    }
    game.camX = Math.max(0, Math.min(w.W - canvas.width, p.x - canvas.width / 2));
    game.camY = Math.max(0, Math.min(w.H - canvas.height, p.y - canvas.height / 2));
    UI.renderHUD(game);
  }

  // ---- boot --------------------------------------------------------------------
  window.GAME = game;
  window.__GAME_ERRORS__ = [];
  window.addEventListener("error", function (e) { window.__GAME_ERRORS__.push(String(e.message)); });
  document.getElementById("start-btn").addEventListener("click", function () { AudioFX.unlock(); newRun(); });
  document.getElementById("resume-btn").addEventListener("click", togglePause);
  document.getElementById("restart-btn").addEventListener("click", function () { newRun(); });
  document.getElementById("restart-btn2").addEventListener("click", function () { newRun(); });
  document.getElementById("help-close").addEventListener("click", function () { UI.show("help-panel", false); });
  document.getElementById("shop-close").addEventListener("click", function () { UI.show("shop-panel", false); });

  if (shotMode) {
    applyShot();
  } else {
    game.world = World.makeWorld(seed);
    game.player = Player.makePlayer(game.world.cx, game.world.cy + 320);
    game.inventory = Items.makeInventory();
    game.camX = Math.max(0, Math.min(game.world.W - canvas.width, game.player.x - canvas.width / 2));
    game.camY = Math.max(0, Math.min(game.world.H - canvas.height, game.player.y - canvas.height / 2));
  }
  var marker = document.getElementById("test-marker");
  marker.setAttribute("data-ready", "true");
  marker.textContent = "VERDANT-VALE-READY seed=" + seed + " shot=" + shotMode;

  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt);
    if (game.world && game.player) render(now / 1000);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
