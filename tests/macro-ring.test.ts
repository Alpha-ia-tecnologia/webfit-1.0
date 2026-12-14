import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calorieGoals,
  dragRing,
  moveRing,
  RING,
  ringHandleText,
  ringKnobs,
  ringSlices,
  splitGoals,
  type MacroRing,
} from "../src/lib/macro-ring";

const ring: MacroRing = { split: { protein: 30, carbs: 40, fat: 30 }, start: 0 };
const at = (turns: number) => [Math.sin(turns * 2 * Math.PI) * 100, -Math.cos(turns * 2 * Math.PI) * 100] as const;

test("cada alça passa energia só entre as duas fatias vizinhas", () => {
  assert.deepEqual(moveRing(ring, 0, 5).split, { protein: 35, carbs: 35, fat: 30 });
  assert.deepEqual(moveRing(ring, 1, -5).split, { protein: 30, carbs: 35, fat: 35 });
  assert.deepEqual(moveRing(ring, 2, 5).split, { protein: 25, carbs: 40, fat: 35 });
});

test("nenhuma fatia fica com menos de 10%, e a soma é sempre 100", () => {
  assert.deepEqual(moveRing(ring, 0, 100).split, { protein: 60, carbs: 10, fat: 30 });
  assert.deepEqual(moveRing(ring, 0, -100).split, { protein: 10, carbs: 60, fat: 30 });
  assert.deepEqual(moveRing(ring, 2, 100).split, { protein: 10, carbs: 40, fat: 50 });
  for (const handle of [0, 1, 2] as const)
    for (const delta of [-100, -7, 3, 100]) {
      const { protein, carbs, fat } = moveRing(ring, handle, delta).split;
      assert.equal(protein + carbs + fat, 100);
    }
});

test("só a alça entre gorduras e proteína gira o começo do anel: as outras duas ficam onde estavam", () => {
  const moved = moveRing(ring, 2, 5);
  assert.equal(moved.start, 5);
  assert.deepEqual(ringKnobs(moved).slice(0, 2), ringKnobs(ring).slice(0, 2));
  assert.equal(moveRing(ring, 0, 5).start, 0);
});

test("a alça vai para debaixo do dedo, pelo caminho mais curto", () => {
  assert.deepEqual(dragRing(ring, 0, ...at(0.36)).split, { protein: 36, carbs: 34, fat: 30 });
  // A alça 2 fica no alto: passar um pouco para o outro lado não dá a volta inteira.
  assert.deepEqual(dragRing(ring, 2, ...at(0.04)).split, { protein: 26, carbs: 40, fat: 34 });
  assert.deepEqual(dragRing(ring, 2, ...at(0.97)).split, { protein: 33, carbs: 40, fat: 27 });
});

test("fatias e alças ficam no raio do anel", () => {
  assert.deepEqual(ringSlices(ring).map((s) => s.key), ["protein", "carbs", "fat"]);
  for (const { d } of ringSlices(ring)) assert.match(d, /^M[\d.]+ [\d.]+A132 132 0 [01] 1 [\d.]+ [\d.]+$/);
  for (const { x, y } of ringKnobs(ring))
    assert.ok(Math.abs(Math.hypot(x - RING.center, y - RING.center) - RING.radius) < 0.02);
});

test("a alça fala os dois lados: porcentagens ou, com calorias ocultas, gramas", () => {
  const grams = { protein: 135, carbs: 180, fat: 60 };
  assert.deepEqual(ringHandleText(ring, 0, grams, false), {
    label: "Entre proteína e carboidratos",
    text: "proteína 30%, carboidratos 40%",
  });
  assert.equal(ringHandleText(ring, 2, grams, true).text, "gorduras 60 gramas, proteína 135 gramas");
});

test("metas em gramas pela divisão e nova energia na mesma proporção", () => {
  assert.deepEqual(splitGoals(1800, ring.split), { manualProtein: 135, manualCarbs: 180, manualFat: 60 });
  const own = { manualProtein: 135, manualCarbs: 180, manualFat: 60 };
  assert.deepEqual(calorieGoals(own, 2000), { manualCalories: 2000, manualProtein: 150, manualCarbs: 200, manualFat: 67 });
  // Macros pela estimativa (em branco) continuam em branco.
  assert.deepEqual(calorieGoals({ ...own, manualFat: null }, 2000), { manualCalories: 2000 });
  assert.deepEqual(calorieGoals({ manualProtein: 0, manualCarbs: 0, manualFat: 0 }, 2000), { manualCalories: 2000 });
});
