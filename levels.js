/*
 * levels.js - canonical level schema (window.DUNGEON_LEVELS)
 * grid codes: 0 floor, 1 wall, 2 chest, 8 start, 9 exit
 * chest: { id, row, col, name, type: "WHOLE"|"DIVISIBLE", weight, value, desc? }
 *
 * Levels 1 & 2 preserve the exact original layout, capacities, move limits, and chests.
 * Levels 3 & 4 add mixed-knapsack and route-constrained DAA scenarios.
 */
(function (root) {
  "use strict";

  var DUNGEON_LEVELS = [
    {
      id: 1,
      name: "Level 1: Fractional Dungeon",
      playerTitle: "Level 1: The Sunless Vestibule",
      difficulty: "Apprentice",
      playerDifficulty: "Easy",
      realm: "Sunless Vestibule",
      description: "Everything here is worth scooping. Greedy by value/weight ratio is optimal when items can be split.",
      playerDesc: "A welcoming first vault! Grab the Golden Sword and scoop Magic Potion or Diamond Dust to fill your bag before reaching the exit.",
      rows: 10,
      cols: 10,
      grid: [
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 8, 0, 0, 0, 0, 0, 0, 0, 1],
        [1, 0, 2, 0, 0, 0, 0, 0, 0, 1],
        [1, 0, 0, 1, 1, 0, 0, 0, 0, 1],
        [1, 0, 0, 0, 0, 2, 0, 0, 0, 1],
        [1, 0, 0, 0, 0, 1, 0, 0, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 2, 0, 1],
        [1, 0, 0, 1, 0, 0, 0, 0, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 9, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
      ],
      start: { row: 1, col: 1 },
      exit: { row: 8, col: 8 },
      maxMoves: 40,
      maxCapacity: 10,
      chests: [
        { id: "c1", row: 2, col: 2, name: "Golden Sword", type: "WHOLE", weight: 4, value: 20, desc: "A finely balanced runic blade forged for royal tomb guardians." },
        { id: "c2", row: 4, col: 5, name: "Magic Potion", type: "DIVISIBLE", weight: 8, value: 32, desc: "Luminous alchemical draught; decant only what your satchel can carry." },
        { id: "c3", row: 6, col: 7, name: "Diamond Dust", type: "DIVISIBLE", weight: 3, value: 12, desc: "Crushed astral gems prized by enchanters and easily portioned." }
      ]
    },
    {
      id: 2,
      name: "Level 2: Greedy Trap Vault",
      playerTitle: "Level 2: The Twin-Chest Vault",
      difficulty: "Tactician",
      playerDifficulty: "Medium",
      realm: "Vault of Twin Riches",
      description: "Three whole-only chests. The best ratio is a trap: Greedy grabs it and has no room left for the better pair.",
      playerDesc: "Watch out! Taking the biggest chest first leaves no space for the two matching chests that are worth more together.",
      rows: 10,
      cols: 10,
      grid: [
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 8, 0, 0, 0, 0, 0, 0, 0, 1],
        [1, 0, 0, 1, 0, 0, 0, 2, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 1],
        [1, 0, 0, 0, 0, 0, 1, 0, 0, 1],
        [1, 0, 2, 0, 0, 0, 0, 2, 0, 1],
        [1, 0, 0, 1, 1, 0, 0, 0, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 9, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
      ],
      start: { row: 1, col: 1 },
      exit: { row: 8, col: 8 },
      maxMoves: 40,
      maxCapacity: 10,
      chests: [
        { id: "c1", row: 2, col: 7, name: "Dragon Treasure", type: "WHOLE", weight: 6, value: 30, desc: "A heavy wyrm-forged coffer with the highest single-item value density." },
        { id: "c2", row: 5, col: 2, name: "Silver Chest", type: "WHOLE", weight: 5, value: 24, desc: "Sealed lunar-silver strongbox that pairs cleanly with a matching twin." },
        { id: "c3", row: 5, col: 7, name: "Gold Chest", type: "WHOLE", weight: 5, value: 24, desc: "Sovereign bullion chest; indivisible and built for exact pack synergy." }
      ]
    },
    {
      id: 3,
      name: "Level 3: Alchemist's Citadel",
      playerTitle: "Level 3: The Alchemist's Citadel",
      difficulty: "Archmage",
      playerDifficulty: "Challenging",
      realm: "Alchemist's Sanctum",
      description: "Whole relics and divisible powders collide. Dynamic Programming pairs whole relics cleanly and fills the remainder with dust.",
      playerDesc: "Relics and potion dust mix here! Combine the two medium relics and scoop Moonstone Powder into the leftover space.",
      rows: 10,
      cols: 10,
      grid: [
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 8, 0, 0, 1, 0, 0, 0, 0, 1],
        [1, 0, 1, 0, 1, 0, 2, 0, 0, 1],
        [1, 0, 0, 2, 0, 0, 1, 1, 0, 1],
        [1, 1, 0, 1, 0, 0, 0, 0, 0, 1],
        [1, 0, 2, 0, 0, 1, 0, 1, 0, 1],
        [1, 0, 0, 1, 0, 0, 2, 0, 0, 1],
        [1, 0, 0, 0, 0, 1, 0, 0, 0, 1],
        [1, 0, 1, 0, 0, 0, 0, 0, 9, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
      ],
      start: { row: 1, col: 1 },
      exit: { row: 8, col: 8 },
      maxMoves: 38,
      maxCapacity: 14,
      chests: [
        { id: "c1", row: 2, col: 6, name: "Runed Monolith", type: "WHOLE", weight: 9, value: 45, desc: "A towering obsidian tablet whose high ratio starves room for twin relics." },
        { id: "c2", row: 5, col: 2, name: "Phoenix Chalice", type: "WHOLE", weight: 6, value: 29, desc: "An ember-wrought vessel that leaves just enough room for a partner and dust." },
        { id: "c3", row: 6, col: 6, name: "Astral Astrolabe", type: "WHOLE", weight: 6, value: 29, desc: "Brass celestial sphere tuned to the vault's hidden geometry." },
        { id: "c4", row: 3, col: 3, name: "Moonstone Powder", type: "DIVISIBLE", weight: 6, value: 15, desc: "Fine pale reagent ideal for filling leftover satchel capacity." }
      ]
    },
    {
      id: 4,
      name: "Level 4: Gauntlet of Time",
      playerTitle: "Level 4: The Race Against Time",
      difficulty: "Grandmaster",
      playerDifficulty: "Expert",
      realm: "Timebound Catacombs",
      description: "Moves are scarce. The prized northern relic steals your escape time—Held-Karp route planning reveals the richer southern passage.",
      playerDesc: "Moves are tight! Detouring north for one prized relic drains your steps — the central & lower vaults hold a richer haul along a shorter path.",
      rows: 11,
      cols: 11,
      grid: [
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1],
        [1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1],
        [1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1],
        [1, 0, 1, 0, 0, 0, 2, 0, 1, 0, 1],
        [1, 8, 0, 0, 2, 0, 0, 0, 0, 9, 1],
        [1, 0, 1, 0, 0, 0, 2, 0, 1, 0, 1],
        [1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1],
        [1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
      ],
      start: { row: 5, col: 1 },
      exit: { row: 5, col: 9 },
      maxMoves: 18,
      maxCapacity: 12,
      chests: [
        { id: "c1", row: 1, col: 5, name: "Archon Relic", type: "WHOLE", weight: 6, value: 42, desc: "High-ratio crown locked deep in the northern gallery; taking it leaves barely enough moves to flee." },
        { id: "c2", row: 5, col: 4, name: "Emerald Phial", type: "DIVISIBLE", weight: 4, value: 20, desc: "Volatile emerald nectar lying directly along the central escape corridor." },
        { id: "c3", row: 4, col: 6, name: "Bronze Grimoire", type: "WHOLE", weight: 5, value: 26, desc: "Heavy spellbook near the eastern chamber, reachable with minimal detour." },
        { id: "c4", row: 6, col: 6, name: "Sapphire Seal", type: "WHOLE", weight: 5, value: 25, desc: "Arcane signet guarding the lower vault; pairs with the Grimoire inside 18 moves." }
      ]
    }
  ];

  root.DUNGEON_LEVELS = DUNGEON_LEVELS;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = DUNGEON_LEVELS;
  }
})(typeof window !== "undefined" ? window : globalThis);
