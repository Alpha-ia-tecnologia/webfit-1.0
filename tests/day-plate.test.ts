import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DAY_PLATE,
  nextMetric,
  plateAngles,
  plateMetrics,
  platePoint,
  plateReadout,
  portionDial,
  withMealItems,
} from "../src/lib/day-plate";
import { mealTotals } from "../src/lib/domain";
import type { FoodItem } from "../src/types";
import { stateFixture } from "./fixtures";

const food = (name: string, category: string): FoodItem => ({
  id: name,
  name,
  category,
  caloriesPer100g: 130,
  proteinPer100g: 3,
  carbsPer100g: 28,
  fatPer100g: 1,
  source: "Teste",
});
const rice = food("Arroz, tipo 1, cozido", "Cereais e derivados");
const egg = food("Ovo, de galinha, inteiro, cozido", "Ovos e derivados");
const lunch = {
  id: "a",
  title: "Almoço",
  categoryTag: "Almoço",
  time: "12:10",
  calories: 260,
  items: [
    { food: rice, grams: 150 },
    { food: egg, grams: 50 },
  ],
};

test("nenhum alimento encosta no copo, e vizinhos não se sobrepõem, do dia vazio ao cheio", () => {
  const { cup, foodSize } = DAY_PLATE;
  for (const counts of [[1], [1, 1, 1], [3, 1, 1], [3, 3, 3], [3, 1, 3, 1, 3], [3, 2, 2, 2, 2], [2, 2, 2, 2, 2, 1], [1, 1, 1, 1, 1, 1, 1]]) {
    const angles = plateAngles(counts);
    assert.deepEqual(angles.map((a) => a.length), counts);
    const points = angles.flat().map(platePoint);
    for (const p of points) {
      assert.ok(Math.hypot(p.x - cup.x, p.y - cup.y) >= cup.radius + foodSize / 2 - 4, `${counts}`);
      assert.ok(p.x > 0 && p.x < DAY_PLATE.size && p.y > 0 && p.y < DAY_PLATE.size);
    }
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length]!;
      if (points.length > 1) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > foodSize * 0.8, `${counts} ${i}`);
    });
    const flat = angles.flat();
    assert.deepEqual([...flat].sort((a, b) => a - b), flat);
  }
});

const totals = { calories: 1210, protein: 82.4, carbs: 130, fat: 60 };
const goals = { calories: 1645, protein: 115, carbs: null, fat: 52 };
const meals = { done: 2, total: 5 };

test("miolo: hoje diz quanto falta; num dia que passou, quanto foi; passar da meta não vira cobrança", () => {
  const kcal = plateReadout({ metric: "calories", totals, goals, meals, isToday: true });
  assert.deepEqual([kcal.lead, kcal.number, kcal.caption, kcal.percent], ["faltam", 435, ["kcal", "de 1.645"], 74]);
  const protein = plateReadout({ metric: "protein", totals, goals, meals, isToday: true });
  assert.deepEqual([protein.number, protein.caption], [33, ["g de proteína", "de 115"]]);
  const past = plateReadout({ metric: "calories", totals, goals, meals, isToday: false });
  assert.deepEqual([past.lead, past.number], [null, 1210]);
  const over = plateReadout({ metric: "fat", totals, goals, meals, isToday: true });
  assert.deepEqual([over.lead, over.number, over.percent], [null, 60, 100]);
  const reached = plateReadout({ metric: "calories", totals: { ...totals, calories: 1700 }, goals, meals, isToday: true });
  assert.equal(reached.word, "Meta do dia");
  const open = plateReadout({ metric: "carbs", totals, goals, meals, isToday: true });
  assert.deepEqual([open.number, open.caption, open.percent], [130, ["g de carboidrato"], null]);
});

test("com calorias ocultas o miolo conta refeições e o ciclo não passa por kcal", () => {
  const metrics = plateMetrics(true);
  assert.deepEqual(metrics, ["meals", "protein", "carbs", "fat"]);
  assert.equal(nextMetric(metrics, "fat"), "meals");
  const read = plateReadout({ metric: "meals", totals, goals, meals, isToday: true });
  assert.deepEqual([read.number, read.caption], [2, ["refeições", "de 5"]]);
  assert.doesNotMatch(read.spoken, /kcal/);
});

test("porção: o anel alcança o dobro e os totais do registro são refeitos", () => {
  assert.deepEqual(portionDial(150), { min: 5, max: 300, step: 5 });
  assert.deepEqual(portionDial(20), { min: 1, max: 60, step: 1 });

  const state = stateFixture();
  const entry = {
    ...lunch,
    userId: state.userId,
    date: "2026-09-24",
    createdAt: "2026-09-24T12:10:00Z",
    updatedAt: "2026-09-24T12:10:00Z",
    type: "refeicao" as const,
    description: "",
    satiety: "na_medida" as const,
  };
  const items = [{ food: rice, grams: 200 }, lunch.items[1]!];
  const now = "2026-09-24T13:00:00Z";
  const next = withMealItems({ ...state, diary: [entry] }, "a", items, now).diary[0]!;
  assert.equal(next.calories, mealTotals(items).calories);
  assert.match(next.description, /200 g/);
  assert.deepEqual([next.satiety, next.time, next.updatedAt], ["na_medida", "12:10", now]);
  assert.equal(withMealItems({ ...state, diary: [entry] }, "a", [], now).diary.length, 0);
});
