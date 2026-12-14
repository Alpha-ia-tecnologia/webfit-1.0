import { test } from "node:test";
import assert from "node:assert/strict";
import { shiftDate } from "../src/lib/dates";
import { mealTotals } from "../src/lib/domain";
import { CATALOG_FOODS } from "../src/lib/food-catalog";
import {
  dayThread,
  dialShare,
  dialValue,
  foodGrow,
  foodSpots,
  goalEffect,
  goalFoods,
  goalRim,
  leadSentence,
  ORB_LIMIT,
  plateUnit,
  rimPoint,
  rimReach,
  rimShareAt,
  TABLE_PLATE,
  tableIdeas,
  tableOrbs,
  WEEK_SPOTS,
  weekPlateAt,
  weekPlates,
} from "../src/lib/one-table";
import { goalsFor } from "../src/lib/domain";
import type { DiaryEntry, MealItem } from "../src/types";
import { profileFixture, stateFixture } from "./fixtures";

const TODAY = "2026-12-13";
const byId = (id: string) => CATALOG_FOODS.find((food) => food.id === id)!;
const rice = byId("taco-3");
const beans = byId("taco-561");
const egg = byId("taco-488");

let count = 0;
const entry = (patch: Partial<DiaryEntry>): DiaryEntry => ({
  id: `e${++count}`,
  userId: "u1",
  type: "agua",
  title: "Água",
  description: "",
  date: TODAY,
  time: "08:00",
  createdAt: `${TODAY}T11:00:00.000Z`,
  updatedAt: `${TODAY}T11:00:00.000Z`,
  ...patch,
});
const meal = (items: MealItem[], patch: Partial<DiaryEntry> = {}) =>
  entry({ type: "refeicao", title: "Almoço", categoryTag: "Almoço", time: "12:10", items, ...mealTotals(items), ...patch });
const plateOf = (...foods: (typeof rice)[]): MealItem[] => foods.map((food) => ({ food, grams: 100 }));

test("fio do dia: em ordem, e goles seguidos viram um ponto só", () => {
  const thread = dayThread(
    [
      meal(plateOf(rice, beans)),
      entry({ amountMl: 250, time: "09:00" }),
      entry({ amountMl: 250, time: "10:00" }),
      entry({ amountMl: 200, time: "15:00" }),
      entry({ type: "bem_estar", title: "Bem-estar", rating: 4, time: "07:00" }),
      entry({ amountMl: 900, date: shiftDate(TODAY, -1) }),
    ],
    TODAY,
  );
  assert.deepEqual(
    thread.map(({ kind }) => kind),
    ["bem_estar", "agua", "refeicao", "agua"],
  );
  assert.equal(thread[1]!.ids.length, 2);
  assert.equal(thread[1]!.text, "500 ml de água.");
  assert.equal(thread[3]!.text, "200 ml de água, 15:00.");
  assert.match(thread[2]!.text, /^Almoço, 12:10: arroz.* e feijão.*\.$/);
  assert.ok(thread[2]!.art);
});

test("em volta do prato: primeiro o costume, nunca dois desenhos iguais, no máximo cinco", () => {
  const diary = [1, 2, 3].map((days) => meal(plateOf(egg), { date: shiftDate(TODAY, -days) }));
  const starters = CATALOG_FOODS.slice(0, 80).map((food) => ({ food, grams: 100 }));
  const orbs = tableOrbs(diary, "Almoço", TODAY, starters);
  assert.equal(orbs[0]!.food.id, egg.id);
  assert.equal(orbs[0]!.grams, 100);
  assert.equal(orbs.length, ORB_LIMIT);
  assert.equal(new Set(orbs.map(({ art }) => art)).size, orbs.length);
  assert.deepEqual(tableOrbs([], "Almoço", TODAY), []);
});

test("a borda: o ponto sob o dedo volta à mesma porção e não salta ao cruzar o começo", () => {
  for (const share of [0.05, 0.3, 0.62, 1]) {
    const { x, y } = rimPoint(share);
    assert.ok(Math.abs(rimShareAt(x - TABLE_PLATE.center, y - TABLE_PLATE.center, share) - share) < 1e-6);
  }
  assert.equal(rimShareAt(-5, -130, 0.02), 0.02);
  assert.equal(rimShareAt(5, -130, 0.98), 0.98);
  assert.ok(rimReach(1) < 1, "a ponta não fecha a volta");
  const spoons = { min: 0.5, max: 8, step: 0.5 };
  assert.equal(dialValue(0, spoons), 0.5);
  assert.equal(dialValue(1, spoons), 8);
  assert.equal(dialValue(dialShare(3, spoons), spoons), 3);
});

test("o prato: alimentos dentro da borda, menores quando são muitos, e a medida curta quando divide o miolo", () => {
  for (const count of [1, 2, 3, 6, 10])
    for (const { x, y } of foodSpots(count)) assert.ok(Math.hypot(x - 142, y - 142) + TABLE_PLATE.food / 2 < TABLE_PLATE.rim);
  assert.ok(foodGrow(1, 2) > foodGrow(0, 2));
  assert.ok(foodGrow(1, 9) < foodGrow(1, 3));
  assert.equal(plateUnit("colheres de sopa", 1), "colheres de sopa");
  assert.equal(plateUnit("colheres de sopa", 3), "colheres");
});

test("a semana em pratos: sete dias, hoje por último, e dia sem registro não leva culpa", () => {
  const state = {
    ...stateFixture(),
    diary: [meal(plateOf(rice, beans)), entry({ amountMl: 400, date: shiftDate(TODAY, -2) })],
  };
  const plates = weekPlates(state, TODAY);
  assert.equal(plates.length, WEEK_SPOTS.length);
  assert.equal(plates[6]!.label, "hoje");
  assert.match(plates[6]!.text, /^Hoje: \d+ kcal e \d+ g de proteína\.$/);
  assert.match(plates[4]!.text, /só água, 400 ml\.$/);
  assert.match(plates[5]!.text, /: sem registro\.$/);
  assert.equal(plates[5]!.percent, null);
  const calm = weekPlates({ ...state, profile: { ...state.profile!, eatingDisorder: "sim" } }, TODAY);
  assert.equal(calm[6]!.text, "Hoje: 1 refeição.");
  assert.ok(calm.every(({ text }) => !/kcal|proteína/.test(text)));
});

test("o prato sob o dedo: o mais perto, e nenhum no vazio", () => {
  WEEK_SPOTS.forEach(({ x, y }, i) => assert.equal(weekPlateAt(x * 3.9, y * 5, 390, 500), i));
  assert.equal(weekPlateAt(0, 499, 390, 500), null);
});

test("a meta na borda: sai da anamnese, vai do piso até acima do gasto e some sem números", () => {
  const profile = { ...profileFixture(), manualCalories: null, manualProtein: null, manualCarbs: null, manualFat: null };
  const rim = goalRim(profile, TODAY)!;
  assert.equal(rim.value, goalsFor(profile, TODAY).calories);
  assert.equal(rim.auto, rim.value);
  assert.ok(rim.min < rim.value && rim.max > rim.expenditure!);
  assert.ok(rim.isFree);
  const own = goalRim({ ...profile, manualCalories: 1900 }, TODAY)!;
  assert.equal(own.value, 1900);
  assert.equal(own.auto, rim.value);
  // Transtorno alimentar declarado: a meta aparece, sem corte, e a borda não gira.
  const careful = goalRim({ ...profile, goal: "perder", eatingDisorder: "sim" }, TODAY)!;
  assert.deepEqual([careful.value, careful.isFree], [careful.expenditure, false]);
  assert.equal(goalRim({ ...profile, hideCalories: true }, TODAY), null);
  assert.equal(goalRim({ ...profile, pregnancy: "gestacao" }, TODAY)?.isFree ?? false, false);
});

test("o efeito da meta: ritmo por semana, e só a energia quando o corpo está oculto", () => {
  const profile = profileFixture();
  assert.equal(goalEffect(profile, 1500, 2050, TODAY), "Cerca de 0,5 kg a menos por semana.");
  assert.equal(goalEffect(profile, 2600, 2050, TODAY), "Cerca de 0,5 kg a mais por semana.");
  assert.equal(goalEffect(profile, 2040, 2050, TODAY), "Mantém o peso.");
  assert.equal(goalEffect({ ...profile, hideBodyNumbers: true }, 1500, 2050, TODAY), "1.500 kcal por dia.");
  const foods = goalFoods(profile, 1800, TODAY);
  assert.deepEqual(
    foods.map(({ name }) => name),
    ["proteína", "carboidrato", "gordura"],
  );
});

test("ideias: as do plano primeiro e nenhum prato repetido", () => {
  const diary = [meal(plateOf(rice, beans), { date: shiftDate(TODAY, -1) }), meal(plateOf(beans, rice), { date: shiftDate(TODAY, -2) })];
  const planned = { key: "plano-0", name: "Arroz e feijão", category: "Almoço", arts: [], items: plateOf(rice, beans), kcal: 1, protein: 1 };
  const ideas = tableIdeas({ savedMeals: [], diary }, "Almoço", TODAY, [planned]);
  assert.deepEqual(
    ideas.map(({ key }) => key),
    ["plano-0"],
  );
  assert.equal(tableIdeas({ savedMeals: [], diary }, "Almoço", TODAY).length, 1);
});

test("resposta comprida: o balão leva a primeira frase e avisa que há mais", () => {
  assert.deepEqual(leadSentence("**Pode sim.** Prefira o integral."), { lead: "Pode sim.", hasMore: true });
  assert.deepEqual(leadSentence("São 1.500 kcal hoje."), { lead: "São 1.500 kcal hoje.", hasMore: false });
  const long = leadSentence(`${"palavra ".repeat(30)}fim.`);
  assert.ok(long.hasMore && long.lead.endsWith("…") && long.lead.length < 100);
});
