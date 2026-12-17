"use strict";

const assert = require("assert");
const path = require("path");

const rootDir = path.resolve(__dirname, "..");
const levels = require(path.join(rootDir, "levels.js"));
const { solveGreedy } = require(path.join(rootDir, "greedy.js"));
const { solveDP, buildRoutePlan, knapsack } = require(path.join(rootDir, "dp.js"));

global.window = global;
global.DUNGEON_LEVELS = levels;
require(path.join(rootDir, "grid.js"));
const Engine = global.DungeonEngine;

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("  PASS:", name);
  } catch (err) {
    failed++;
    console.error("  FAIL:", name, "\n   ", err.stack || err.message);
  }
}

console.log("\n=== 1. Level Validation & Preserved Canonical Levels ===");

test("All levels pass DungeonEngine.validateLevel", () => {
  assert.ok(Array.isArray(levels) && levels.length >= 4);
  levels.forEach((lv) => {
    const prob = Engine.validateLevel(lv);
    assert.strictEqual(prob, null, "Level " + lv.id + " invalid: " + prob);
  });
});

test("Level 1 preserves original schema & Greedy == DP == 44", () => {
  const lv = levels[0];
  assert.strictEqual(lv.maxMoves, 40);
  assert.strictEqual(lv.maxCapacity, 10);
  assert.strictEqual(lv.chests.length, 3);
  const plan = buildRoutePlan(lv);
  assert.strictEqual(plan.exact, true);
  assert.strictEqual(plan.allReachableFeasible, true);
  const g = solveGreedy(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible });
  const d = solveDP(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible, routePlan: plan });
  assert.strictEqual(g.score, 44);
  assert.strictEqual(d.maxScore, 44);
  assert.strictEqual(g.totalWeight, 10);
  assert.strictEqual(d.totalWeight, 10);
});

test("Level 2 preserves original schema & DP (48) beats Greedy (30)", () => {
  const lv = levels[1];
  assert.strictEqual(lv.maxMoves, 40);
  assert.strictEqual(lv.maxCapacity, 10);
  assert.strictEqual(lv.chests.length, 3);
  const plan = buildRoutePlan(lv);
  const g = solveGreedy(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible });
  const d = solveDP(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible, routePlan: plan });
  assert.strictEqual(g.score, 30);
  assert.strictEqual(d.maxScore, 48);
});

test("Level 3 (Mixed Knapsack Trap): DP (63) beats Greedy (57.5)", () => {
  const lv = levels[2];
  const plan = buildRoutePlan(lv);
  assert.strictEqual(plan.escapable, true);
  assert.strictEqual(plan.allReachableFeasible, true);
  const g = solveGreedy(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible });
  const d = solveDP(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible, routePlan: plan });
  assert.strictEqual(g.score, 57.5);
  assert.strictEqual(d.maxScore, 63);
  assert.strictEqual(d.totalWeight, 14);
});

test("Level 4 (Route-Constrained Held-Karp): Route-aware DP (61) beats Greedy (42) and stays <= 18 moves", () => {
  const lv = levels[3];
  const plan = buildRoutePlan(lv);
  assert.strictEqual(plan.escapable, true);
  assert.strictEqual(plan.allReachableFeasible, false); // cannot visit all 4 chests in 18 moves
  const uncDP = solveDP(lv.chests, lv.maxCapacity); // unconstrained ignores moves -> picks c1+c3+1/4 c2 = 73
  assert.strictEqual(uncDP.maxScore, 73);
  assert.strictEqual(plan.isFeasible(uncDP.selectedItems), false);

  const g = solveGreedy(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible });
  const d = solveDP(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible });
  assert.strictEqual(g.score, 42);
  assert.strictEqual(d.maxScore, 61);
  assert.strictEqual(plan.isFeasible(d.selectedItems), true);
  assert.ok(d.routeMoves <= lv.maxMoves, "DP routeMoves=" + d.routeMoves + " > " + lv.maxMoves);
});

console.log("\n=== 2. Algorithm Correctness, Edge Cases & Complexity ===");

test("Greedy handles 0-weight/0-value items without Infinity ratio bug", () => {
  const items = [
    { id: "z", name: "Worthless Pebble", type: "WHOLE", weight: 0, value: 0 },
    { id: "f", name: "Weightless Gem", type: "WHOLE", weight: 0, value: 15 },
    { id: "a", name: "Ruby", type: "WHOLE", weight: 5, value: 25 }
  ];
  const g = solveGreedy(items, 5);
  assert.strictEqual(g.score, 40);
  assert.strictEqual(g.pickedItems.length, 2);
  assert.strictEqual(g.sortedOrder[0].id, "f");
  assert.strictEqual(g.sortedOrder[2].ratio, 0);
  assert.strictEqual(g.spaceComplexity, "O(n)");
});

test("Greedy & DP skip invalid inputs safely", () => {
  const bad = [
    null,
    { id: "bad1", type: "MAGIC", weight: 2, value: 10 },
    { id: "bad2", type: "WHOLE", weight: -3, value: 10 },
    { id: "bad3", type: "DIVISIBLE", weight: NaN, value: 10 },
    { id: "ok", name: "Valid Coin", type: "WHOLE", weight: 3, value: 18 }
  ];
  const g = solveGreedy(bad, 5);
  const d = solveDP(bad, 5);
  assert.strictEqual(g.score, 18);
  assert.strictEqual(d.maxScore, 18);
  assert.strictEqual(solveGreedy(bad, 0).score, 0);
  assert.strictEqual(solveDP(bad, -5).maxScore, 0);
});

test("DP handles floating-point weights and values without backtracking error", () => {
  const items = [
    { id: "a", name: "A", type: "WHOLE", weight: 0.1, value: 0.1 },
    { id: "b", name: "B", type: "WHOLE", weight: 0.2, value: 0.2 },
    { id: "c", name: "C", type: "WHOLE", weight: 0.3, value: 0.35 }
  ];
  const d = solveDP(items, 0.3);
  assert.strictEqual(d.maxScore, 0.35);
  assert.strictEqual(d.selectedItems.length, 1);
  assert.strictEqual(d.selectedItems[0].id, "c");
});

test("DP divisible-only fast path handles large decimal capacity without O(W) bloat", () => {
  const items = [
    { id: "d1", name: "Dust1", type: "DIVISIBLE", weight: 500, value: 1000 },
    { id: "d2", name: "Dust2", type: "DIVISIBLE", weight: 600, value: 600 }
  ];
  const d = solveDP(items, 1000.123456);
  assert.strictEqual(d.dpTable.length, 1);
  assert.strictEqual(d.maxScore, 1500.12);
});

test("DP trace captures authentic cell transitions and fractional sweeps", () => {
  const lv = levels[2];
  const d = solveDP(lv.chests, lv.maxCapacity, { trace: true });
  assert.ok(d.trace);
  assert.strictEqual(d.trace.wholeItems.length, 3);
  assert.strictEqual(d.trace.divisibleItems.length, 1);
  assert.strictEqual(d.trace.cellSteps.length, 3 * (14 + 1));
  assert.ok(d.trace.fractionalSweeps.length > 0);
  assert.strictEqual(d.trace.bestW, 12);
});

console.log("\n=== 3. Scalable >14 Chest Route Feasibility & Honest Unsupported Reporting ===");

function makeGridLevel(rows, cols, chests, maxMoves, maxCapacity) {
  const grid = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) =>
      (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) ? 1 : 0
    )
  );
  grid[1][1] = 8;
  grid[rows - 2][cols - 2] = 9;
  chests.forEach((ch) => { grid[ch.row][ch.col] = 2; });
  return {
    id: 99,
    name: "Scale Test",
    rows,
    cols,
    grid,
    start: { row: 1, col: 1 },
    exit: { row: rows - 2, col: cols - 2 },
    maxMoves,
    maxCapacity,
    chests
  };
}

test("16 chests (exceeding old >14 cap): Held-Karp solves exactly with route constraint", () => {
  const chests = [];
  for (let i = 0; i < 16; i++) {
    const r = 1 + Math.floor(i / 4) * 2;
    const c = 2 + (i % 4) * 2;
    chests.push({ id: "x" + i, row: r, col: c, name: "X" + i, type: "WHOLE", weight: 2, value: 10 + i });
  }
  // Tight move limit so NOT all 16 fit, forcing route-constrained selection!
  const lv = makeGridLevel(12, 12, chests, 18, 20);
  const plan = buildRoutePlan(lv);
  assert.strictEqual(plan.exact, true);
  assert.strictEqual(plan.k, 16);
  const d = solveDP(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible });
  assert.strictEqual(d.exact, true);
  assert.strictEqual(d.status, "OPTIMAL");
  assert.strictEqual(plan.isFeasible(d.selectedItems), true);
  assert.ok(d.routeMoves <= 18);
});

test("18 chests where all fit in generous move budget: TSP proves all fit & DP is 100% exact", () => {
  const chests = [];
  for (let i = 0; i < 18; i++) {
    const r = 2 + Math.floor(i / 6) * 2;
    const c = 2 + (i % 6) * 2;
    chests.push({ id: "y" + i, row: r, col: c, name: "Y" + i, type: "WHOLE", weight: 3, value: 15 });
  }
  const lv = makeGridLevel(12, 16, chests, 200, 15);
  const plan = buildRoutePlan(lv);
  assert.strictEqual(plan.k, 18);
  assert.strictEqual(plan.allReachableFeasible, true);
  const d = solveDP(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible });
  assert.strictEqual(d.exact, true);
  assert.strictEqual(d.status, "OPTIMAL");
  assert.strictEqual(d.maxScore, 75);
});

test("18 chests individual reachability trap: individual checks pass, combined tour fails!", () => {
  // Place 9 chests in top-right (2,14) cluster and 9 chests in bottom-left (14,2) cluster.
  // Start (1,1), Exit (15,15). Each individual chest takes 28 moves (<= 34),
  // but visiting both clusters takes > 44 moves (> 34)!
  const chests = [];
  for (let i = 0; i < 9; i++) {
    chests.push({ id: "tr" + i, row: 1 + (i % 3), col: 12 + Math.floor(i / 3), name: "TR" + i, type: "WHOLE", weight: 1, value: 20 });
  }
  for (let i = 0; i < 9; i++) {
    chests.push({ id: "bl" + i, row: 12 + Math.floor(i / 3), col: 1 + (i % 3), name: "BL" + i, type: "WHOLE", weight: 1, value: 20 });
  }
  const lv = makeGridLevel(17, 17, chests, 34, 18);
  const plan = buildRoutePlan(lv);
  // Old buggy fallback would say all 18 are jointly feasible! New planner MUST reject visiting both clusters.
  const combinedCheck = plan.checkFeasibility(chests);
  assert.strictEqual(combinedCheck.feasible, false, "Visiting both opposite corners must be infeasible in 34 moves");
  // Greedy with plan.isFeasible must NOT pick chests from both corners!
  const g = solveGreedy(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible });
  assert.strictEqual(plan.isFeasible(g.pickedItems), true);
  assert.ok(g.score <= 180, "Greedy can only loot one corner (<= 9 chests * 20 = 180), got " + g.score);
});

test("Custom >14 item isFeasible callback without routePlan reports UNSUPPORTED_SCALE instead of silent bypass", () => {
  const items = Array.from({ length: 16 }, (_, i) => ({
    id: "i" + i, name: "Item " + i, type: "WHOLE", weight: 2, value: 10
  }));
  const d = solveDP(items, 10, { isFeasible: () => true });
  assert.strictEqual(d.status, "UNSUPPORTED_SCALE");
  assert.strictEqual(d.exact, false);
  assert.strictEqual(d.maxScore, null);
  assert.strictEqual(d.routeSupported, false);
});

test("17 chests under tight move budget solves exact Route+Knapsack B&B without silent bypass", () => {
  // 17 chests placed cleanly: 5 near start corridor (high value), 12 far away beyond move budget
  const chests = [
    { id: "n1", row: 1, col: 2, name: "Near1", type: "WHOLE", weight: 3, value: 30 },
    { id: "n2", row: 1, col: 3, name: "Near2", type: "WHOLE", weight: 3, value: 30 },
    { id: "n3", row: 1, col: 4, name: "Near3", type: "WHOLE", weight: 3, value: 30 }
  ];
  for (let i = 0; i < 14; i++) {
    const r = 3 + Math.floor(i / 4) * 2;
    const c = 2 + (i % 4) * 2;
    chests.push({ id: "f" + i, row: r, col: c, name: "Far" + i, type: "WHOLE", weight: 5, value: 10 });
  }
  const lv = makeGridLevel(12, 12, chests, 20, 9);
  const plan = buildRoutePlan(lv);
  assert.strictEqual(plan.k, 17);
  assert.strictEqual(plan.exact, false); // > 16 uses B&B
  assert.strictEqual(plan.allReachableFeasible, false);
  const d = solveDP(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible });
  assert.strictEqual(d.status, "OPTIMAL");
  assert.strictEqual(d.exact, true);
  assert.strictEqual(d.maxScore, 90);
  assert.strictEqual(plan.isFeasible(d.selectedItems), true);
});

test("Unescapable level (exit blocked by wall) reports escapable=false and status=UNESCAPABLE", () => {
  const lv = makeGridLevel(6, 6, [{ id: "c1", row: 1, col: 2, name: "Gold", type: "WHOLE", weight: 2, value: 10 }], 20, 10);
  lv.grid[3][4] = 1;
  lv.grid[4][3] = 1; // exit at (4,4) completely walled off
  const plan = buildRoutePlan(lv);
  assert.strictEqual(plan.escapable, false);
  const d = solveDP(lv.chests, lv.maxCapacity, { isFeasible: plan.isFeasible });
  assert.strictEqual(d.status, "UNESCAPABLE");
  assert.strictEqual(d.escapable, false);
});

console.log("\n=== 4. DungeonEngine Gameplay State Machine ===");

test("Engine movement, wall collision, whole & divisible collection, skip, win & lose", () => {
  let st = Engine.loadLevel(0);
  assert.strictEqual(st.status, "PLAYING");
  assert.strictEqual(st.movesLeft, 40);

  // Move into border wall -> blocked, movesLeft unchanged
  st = Engine.move("UP");
  assert.strictEqual(st.lastEvent.type, "BLOCKED_WALL");
  assert.strictEqual(st.movesLeft, 40);
  assert.deepStrictEqual(st.player, { row: 1, col: 1 });

  // Move to Golden Sword at (2,2): RIGHT -> (1,2), DOWN -> (2,2)
  Engine.move("RIGHT");
  st = Engine.move("DOWN");
  assert.strictEqual(st.pendingChest.id, "c1");
  // Cannot move while chest pending
  st = Engine.move("RIGHT");
  assert.strictEqual(st.lastEvent.type, "CHEST_PENDING");

  // Take full Golden Sword
  st = Engine.resolveChest("TAKE_FULL");
  assert.strictEqual(st.playerScore, 20);
  assert.strictEqual(st.currentWeight, 4);
  assert.strictEqual(st.remainingCapacity, 6);

  // Move to Magic Potion at (4,5): (2,2) -> (2,5) [RIGHT x3] -> (4,5) [DOWN x2]
  Engine.move("RIGHT"); Engine.move("RIGHT"); Engine.move("RIGHT");
  Engine.move("DOWN"); st = Engine.move("DOWN");
  assert.strictEqual(st.pendingChest.id, "c2");

  // Reject over-capacity scoop
  st = Engine.resolveChest("SCOOP", 7);
  assert.strictEqual(st.lastEvent.type, "INVALID_SCOOP");
  assert.ok(st.pendingChest);

  // Partial scoop 2 kg, then step away and skip, then scoop remaining 4 kg
  st = Engine.resolveChest("SCOOP", 2);
  assert.strictEqual(st.playerScore, 28);
  assert.strictEqual(st.currentWeight, 6);
  assert.strictEqual(st.chests.find((c) => c.id === "c2").weight, 6);

  // Step onto (4,5) again via RIGHT then LEFT
  Engine.move("RIGHT");
  st = Engine.move("LEFT");
  assert.strictEqual(st.pendingChest.id, "c2");
  st = Engine.resolveChest("SCOOP", 4);
  assert.strictEqual(st.playerScore, 44);
  assert.strictEqual(st.currentWeight, 10);

  // Walk to exit (8,8): (4,5)->(4,8) RIGHTx3, -> (8,8) DOWNx4
  Engine.move("RIGHT"); Engine.move("RIGHT"); Engine.move("RIGHT");
  Engine.move("DOWN"); Engine.move("DOWN"); Engine.move("DOWN");
  st = Engine.move("DOWN");
  assert.strictEqual(st.status, "WON");
  assert.strictEqual(st.playerScore, 44);
});

test("Engine loses cleanly when moves run out", () => {
  const mini = makeGridLevel(5, 5, [], 2, 10);
  let st = Engine.loadLevel(mini);
  st = Engine.move("RIGHT");
  assert.strictEqual(st.status, "PLAYING");
  st = Engine.move("RIGHT");
  assert.strictEqual(st.status, "LOST");
});

test("Engine rejects malformed level configurations", () => {
  const badDupChest = makeGridLevel(5, 5, [
    { id: "a", row: 2, col: 2, name: "A", type: "WHOLE", weight: 1, value: 1 },
    { id: "b", row: 2, col: 2, name: "B", type: "WHOLE", weight: 1, value: 1 }
  ], 10, 10);
  assert.ok(Engine.validateLevel(badDupChest));

  const badStartExit = makeGridLevel(5, 5, [], 10, 10);
  badStartExit.exit = { row: 1, col: 1 };
  assert.ok(Engine.validateLevel(badStartExit));
});

console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
