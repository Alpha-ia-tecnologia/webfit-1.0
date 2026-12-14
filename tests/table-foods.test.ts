import { test } from "node:test";
import assert from "node:assert/strict";
import { starterFoods, tableSupply } from "../src/lib/table-foods";
import { DIET_PLAN_V2 } from "./structured-fixtures";

const NONE = { allergyDetails: "", avoidedFoods: "", diet: "Onívora" };
const names = (category: string, tastes = NONE) => starterFoods(category, tastes).map(({ food }) => food.name.toLowerCase());

test("quem está começando vê comida comum da refeição, com a porção", () => {
  const lunch = starterFoods("Almoço", NONE);
  assert.ok(lunch.length >= 8 && lunch.every(({ grams }) => grams > 0));
  assert.ok(names("Almoço").some((name) => name.includes("feijão")));
  assert.ok(names("Café da manhã").some((name) => name.includes("café")));
  assert.ok(names("Lanche da tarde").some((name) => name.includes("banana")));
});

test("alergia, comida evitada e dieta sem carne ficam fora da mesa", () => {
  const has = (list: string[], word: string) => list.some((name) => name.includes(word));
  assert.ok(has(names("Café da manhã"), "ovo"));
  assert.ok(!has(names("Café da manhã", { ...NONE, allergyDetails: "ovo" }), "ovo"));
  assert.ok(!has(names("Almoço", { ...NONE, avoidedFoods: "feijão, tomate" }), "feijão"));
  const vegetarian = names("Almoço", { ...NONE, diet: "Vegetariana" });
  assert.ok(!has(vegetarian, "frango") && !has(vegetarian, "carne") && has(vegetarian, "ovo"));
  const vegan = names("Café da manhã", { ...NONE, diet: "Vegana" });
  assert.ok(!has(vegan, "ovo") && !has(vegan, "queijo") && !has(vegan, "iogurte") && has(vegan, "banana"));
});

test("sem plano a mesa oferece só os de costume; com plano, a refeição de agora", () => {
  const common = { category: "Almoço", createdAt: "2026-12-10T12:00:00.000Z", today: "2026-12-13", tastes: NONE };
  const empty = tableSupply({ ...common, planCategory: null, plan: null, todayPlan: null });
  assert.equal(empty.offer, null);
  assert.deepEqual(empty.ideas, []);
  assert.ok(empty.starters.length);
  const plan = DIET_PLAN_V2;
  const supply = tableSupply({ ...common, planCategory: "Almoço", plan, todayPlan: plan });
  assert.equal(supply.offer?.category, "Almoço");
  assert.ok(supply.offer.foods.length > 0);
});
