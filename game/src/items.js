// items.js — Inventory (seeds + harvests), coins, and the seed shop.
// The player starts with a little cash and a few seeds. Harvests are sold
// at the shed shop; seeds are bought there too. Coins are the score.
(function (global) {
  "use strict";

  function makeInventory() {
    return {
      coins: 20,
      seeds: { carrot: 3, lettuce: 2, tomato: 0, pumpkin: 0, sunflower: 0 },
      harvest: { carrot: 0, lettuce: 0, tomato: 0, pumpkin: 0, sunflower: 0 },
      earned: 0,      // total coins ever earned (the score)
      harvested: 0,   // total crops harvested
      planted: 0,
      watered: 0,
    };
  }

  function seedCount(inv, cropId) { return inv.seeds[cropId] || 0; }
  function harvestCount(inv, cropId) { return inv.harvest[cropId] || 0; }

  function buySeed(inv, cropId) {
    var crop = Crops.CROPS[cropId];
    if (!crop) return "no such crop";
    if (inv.coins < crop.seedPrice) return "not enough coins";
    inv.coins -= crop.seedPrice;
    inv.seeds[cropId] = (inv.seeds[cropId] || 0) + 1;
    return null;
  }

  function sellOne(inv, cropId) {
    if ((inv.harvest[cropId] || 0) <= 0) return "nothing to sell";
    var crop = Crops.CROPS[cropId];
    inv.harvest[cropId]--;
    inv.coins += crop.sellPrice;
    inv.earned += crop.sellPrice;
    return null;
  }

  function sellAll(inv) {
    var gained = 0, sold = 0;
    for (var i = 0; i < Crops.CROP_LIST.length; i++) {
      var id = Crops.CROP_LIST[i];
      var n = inv.harvest[id] || 0;
      if (n > 0) {
        gained += n * Crops.CROPS[id].sellPrice;
        sold += n;
        inv.harvest[id] = 0;
      }
    }
    inv.coins += gained;
    inv.earned += gained;
    return { gained: gained, sold: sold };
  }

  function totalSeeds(inv) {
    var n = 0;
    for (var i = 0; i < Crops.CROP_LIST.length; i++) n += inv.seeds[Crops.CROP_LIST[i]] || 0;
    return n;
  }
  function totalHarvest(inv) {
    var n = 0;
    for (var i = 0; i < Crops.CROP_LIST.length; i++) n += inv.harvest[Crops.CROP_LIST[i]] || 0;
    return n;
  }

  global.Items = {
    makeInventory: makeInventory, seedCount: seedCount, harvestCount: harvestCount,
    buySeed: buySeed, sellOne: sellOne, sellAll: sellAll,
    totalSeeds: totalSeeds, totalHarvest: totalHarvest,
  };
})(typeof window !== "undefined" ? window : globalThis);
