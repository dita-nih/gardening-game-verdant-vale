// crops.js — Crop definitions, growth stages, watering, weeds, seasons.
// Five crops. Each has a seed price, a sell price, a growth time (seconds of
// watered growth), a favourite season (grows twice as fast there) and the
// stages it is drawn in: seed -> sprout -> growing -> mature -> harvestable.
(function (global) {
  "use strict";

  var CROPS = {
    carrot: {
      id: "carrot", name: "Carrot", emoji: "🥕", seedPrice: 3, sellPrice: 7,
      growTime: 26, stages: 3, season: "spring",
      color: "#e67e22", leaf: "#27ae60", desc: "Fast and hardy. Loves spring.",
    },
    lettuce: {
      id: "lettuce", name: "Lettuce", emoji: "🥬", seedPrice: 4, sellPrice: 9,
      growTime: 34, stages: 3, season: "spring",
      color: "#7ed957", leaf: "#2ecc71", desc: "Leafy and quick. Loves spring.",
    },
    tomato: {
      id: "tomato", name: "Tomato", emoji: "🍅", seedPrice: 6, sellPrice: 15,
      growTime: 48, stages: 4, season: "summer",
      color: "#e74c3c", leaf: "#1e8449", desc: "Juicy summer favourite. Loves summer.",
    },
    pumpkin: {
      id: "pumpkin", name: "Pumpkin", emoji: "🎃", seedPrice: 9, sellPrice: 24,
      growTime: 64, stages: 4, season: "autumn",
      color: "#f39c12", leaf: "#229954", desc: "Slow but worth a fortune. Loves autumn.",
    },
    sunflower: {
      id: "sunflower", name: "Sunflower", emoji: "🌻", seedPrice: 5, sellPrice: 12,
      growTime: 40, stages: 4, season: "summer",
      color: "#f1c40f", leaf: "#27ae60", desc: "Tall and sunny. Loves summer.",
    },
  };
  var CROP_LIST = ["carrot", "lettuce", "tomato", "pumpkin", "sunflower"];

  // Seasons: 4 days each, a day is DAY_SECONDS long. Winter freezes growth.
  var SEASONS = [
    { id: "spring", name: "Spring", emoji: "🌸", sky: "#bfe8ff", ground: "#7ec850", leaf: "#5cb85c" },
    { id: "summer", name: "Summer", emoji: "☀️", sky: "#a8dcff", ground: "#6ab04c", leaf: "#2f9e44" },
    { id: "autumn", name: "Autumn", emoji: "🍂", sky: "#ffd9a0", ground: "#a98a4f", leaf: "#d35400" },
    { id: "winter", name: "Winter", emoji: "❄️", sky: "#dfe9f5", ground: "#cfe0d8", leaf: "#7f8c8d" },
  ];
  var DAYS_PER_SEASON = 4;
  var DAY_SECONDS = 60;

  function seasonForDay(day) {
    // day is 1-based; day 1-4 spring, 5-8 summer, 9-12 autumn, 13-16 winter.
    var idx = Math.floor((day - 1) / DAYS_PER_SEASON) % 4;
    return SEASONS[idx];
  }

  function growthRate(crop, seasonId) {
    if (seasonId === "winter") return 0; // nothing grows in the frost
    if (crop.season === seasonId) return 2; // favourite season: double speed
    return 1;
  }

  // Advance one bed by dt seconds. Returns an event string or null.
  function tickBed(bed, dt, seasonId, rand) {
    if (!bed.tilled || !bed.crop) return null;
    // Moisture dries out over time.
    bed.moisture = Math.max(0, bed.moisture - dt * 1.6);
    var crop = CROPS[bed.crop];
    var rate = growthRate(crop, seasonId);
    if (bed.moisture > 20 && rate > 0) {
      bed.growth += (dt / crop.growTime) * rate;
      var newStage = Math.min(crop.stages, Math.floor(bed.growth * (crop.stages + 1)));
      if (newStage > bed.stage) {
        bed.stage = newStage;
        if (bed.stage >= crop.stages) return "mature:" + bed.crop;
      }
    }
    if (bed.moisture <= 0 && bed.stage < crop.stages && Math.random() < 0) return null;
    // A dry crop slowly withers: growth stalls, and after a long dry spell
    // the plant dies back to a sprout. (Weeds are spawned by main.js.)
    return null;
  }

  function plantCrop(bed, cropId) {
    bed.crop = cropId;
    bed.stage = 0;
    bed.growth = 0;
    bed.moisture = 55; // freshly planted soil holds some water
  }

  function harvestBed(bed) {
    var cropId = bed.crop;
    bed.crop = null; bed.stage = 0; bed.growth = 0; bed.moisture = 30;
    bed.tilled = true; // stays tilled, ready for the next seed
    return cropId;
  }

  // Stage label for the HUD / screenshots.
  function stageName(bed) {
    if (!bed.crop) return bed.tilled ? "tilled" : "untilled";
    var crop = CROPS[bed.crop];
    if (bed.stage <= 0) return "seed";
    if (bed.stage === 1) return "sprout";
    if (bed.stage < crop.stages) return "growing";
    return "ready";
  }

  global.Crops = {
    CROPS: CROPS, CROP_LIST: CROP_LIST, SEASONS: SEASONS,
    DAYS_PER_SEASON: DAYS_PER_SEASON, DAY_SECONDS: DAY_SECONDS,
    seasonForDay: seasonForDay, growthRate: growthRate,
    tickBed: tickBed, plantCrop: plantCrop, harvestBed: harvestBed,
    stageName: stageName,
  };
})(typeof window !== "undefined" ? window : globalThis);
