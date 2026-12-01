// ui.js — DOM HUD for Verdant Vale: coins, season calendar, inventory
// (seeds + harvests), tool bar, shop panel, messages and overlays.
(function (global) {
  "use strict";

  function el(id) { return document.getElementById(id); }
  function show(id, on) { var n = el(id); if (n) n.classList.toggle("hidden", !on); }
  function isShown(id) { var n = el(id); return n && !n.classList.contains("hidden"); }

  var msgTimer = null;
  function showMessage(text) {
    var m = el("message");
    if (!m) return;
    m.textContent = text;
    m.classList.remove("hidden");
    if (msgTimer) clearTimeout(msgTimer);
    msgTimer = setTimeout(function () { m.classList.add("hidden"); }, 3200);
  }

  function renderHUD(game) {
    var inv = game.inventory;
    el("coins-num").textContent = inv.coins;
    el("score-num").textContent = inv.earned;
    el("day-label").textContent = "Day " + game.day + " / 16";
    var season = Crops.seasonForDay(game.day);
    el("season-label").textContent = season.emoji + " " + season.name;
    el("season-year").textContent = "Year 1";
    // Season progress: 4 days per season.
    var dayInSeason = ((game.day - 1) % 4) + 1;
    el("season-fill").style.width = (dayInSeason / 4 * 100) + "%";
    el("season-fill").style.background = season.leaf;
    // Day progress bar (time left in the day).
    el("day-fill").style.width = (game.dayT * 100) + "%";
    // Watering can level.
    el("can-fill").style.width = game.player.canWater + "%";
    el("can-num").textContent = Math.round(game.player.canWater);
    // Tool bar.
    var tools = Player.TOOLS;
    for (var i = 0; i < tools.length; i++) {
      var slot = el("tool-" + tools[i]);
      if (slot) slot.classList.toggle("selected", game.player.tool === tools[i]);
    }
    // Selected seed chip.
    var seedChip = el("seed-chip");
    if (seedChip) {
      var crop = Crops.CROPS[game.player.seedSel];
      seedChip.textContent = crop.emoji + " " + crop.name + " ×" + (inv.seeds[game.player.seedSel] || 0);
    }
    renderInventory(game);
  }

  function renderInventory(game) {
    var inv = game.inventory;
    var box = el("inventory");
    if (!box) return;
    var html = '<div class="inv-group"><span class="inv-title">🌱 Seeds</span>';
    for (var i = 0; i < Crops.CROP_LIST.length; i++) {
      var id = Crops.CROP_LIST[i];
      var crop = Crops.CROPS[id];
      html += '<div class="slot' + (game.player.seedSel === id ? " selected" : "") + '" data-seed="' + id + '" title="' + crop.name + ' seed — ' + crop.seedPrice + ' coins">' +
        crop.emoji + '<span class="slot-num">' + (inv.seeds[id] || 0) + "</span></div>";
    }
    html += '</div><div class="inv-group"><span class="inv-title">🧺 Harvest</span>';
    for (var j = 0; j < Crops.CROP_LIST.length; j++) {
      var hid = Crops.CROP_LIST[j];
      var hcrop = Crops.CROPS[hid];
      html += '<div class="slot" data-harvest="' + hid + '" title="' + hcrop.name + ' — sells for ' + hcrop.sellPrice + ' coins">' +
        hcrop.emoji + '<span class="slot-num">' + (inv.harvest[hid] || 0) + "</span></div>";
    }
    html += "</div>";
    box.innerHTML = html;
    // Click a seed slot to select that seed for planting.
    var slots = box.querySelectorAll("[data-seed]");
    for (var k = 0; k < slots.length; k++) {
      (function (s) {
        s.addEventListener("click", function () {
          game.player.seedSel = s.getAttribute("data-seed");
          game.player.tool = "seeds";
          renderHUD(game);
        });
      })(slots[k]);
    }
  }

  function renderShop(game) {
    var inv = game.inventory;
    var list = el("shop-list");
    if (!list) return;
    var html = "";
    for (var i = 0; i < Crops.CROP_LIST.length; i++) {
      var id = Crops.CROP_LIST[i];
      var crop = Crops.CROPS[id];
      html += '<div class="shop-row"><span class="shop-emoji">' + crop.emoji + '</span>' +
        '<span class="shop-name">' + crop.name + '</span>' +
        '<span class="shop-desc">' + crop.desc + "</span>" +
        '<button class="buy-btn" data-buy="' + id + '">Buy seed 🪙' + crop.seedPrice + "</button>" +
        '<button class="sell-btn" data-sell="' + id + '">Sell ×' + (inv.harvest[id] || 0) + " 🪙" + crop.sellPrice + "</button></div>";
    }
    html += '<div class="shop-row total"><span>Harvest in store: 🧺 ' + Items.totalHarvest(inv) + "</span>" +
      '<button id="sell-all-btn">Sell all harvest</button>' +
      "<span>Coins: 🪙 " + inv.coins + "</span></div>";
    list.innerHTML = html;
    var buys = list.querySelectorAll("[data-buy]");
    for (var b = 0; b < buys.length; b++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          var err = Items.buySeed(inv, btn.getAttribute("data-buy"));
          if (err) { showMessage("Not enough coins for that seed!"); AudioFX.error(); }
          else { AudioFX.coin(); showMessage("Bought a " + Crops.CROPS[btn.getAttribute("data-buy")].name + " seed."); }
          renderShop(game); renderHUD(game);
        });
      })(buys[b]);
    }
    var sells = list.querySelectorAll("[data-sell]");
    for (var s = 0; s < sells.length; s++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          var err = Items.sellOne(inv, btn.getAttribute("data-sell"));
          if (err) { showMessage("Nothing to sell yet — harvest something first!"); AudioFX.error(); }
          else { AudioFX.coin(); showMessage("Sold one " + Crops.CROPS[btn.getAttribute("data-sell")].name + "!"); }
          renderShop(game); renderHUD(game);
        });
      })(sells[s]);
    }
    var sellAll = el("sell-all-btn");
    if (sellAll) {
      sellAll.addEventListener("click", function () {
        var res = Items.sellAll(inv);
        if (res.sold === 0) { showMessage("Nothing to sell yet."); AudioFX.error(); }
        else { AudioFX.coin(); showMessage("Sold " + res.sold + " harvests for 🪙" + res.gained + "!"); }
        renderShop(game); renderHUD(game);
      });
    }
  }

  global.UI = {
    show: show, isShown: isShown, showMessage: showMessage,
    renderHUD: renderHUD, renderInventory: renderInventory, renderShop: renderShop,
  };
})(typeof window !== "undefined" ? window : globalThis);
