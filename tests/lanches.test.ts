/** Primeira entrega da Lia (3/7): lanche da manhã e da tarde, cada um com o seu horário. */
import test from "node:test";
import assert from "node:assert/strict";
import { applyAnswer } from "../src/lib/anamnese-flow";
import { dayPoints, dayTimelineModel, snackStart } from "../src/lib/day-timeline";
import { nextPlannedMeal, SLOT_CATEGORY, type DietPlanV2 } from "../src/lib/diet-plan";
import { planDayStatus } from "../src/lib/diet-week";
import { groupDiaryDay, mealCategoryOf, offeredMeals, pendingMealSlots } from "../src/lib/diary-day";
import { emptyDraft, notificationsFor } from "../src/lib/domain";
import { mealSchedule } from "../src/lib/meal-schedule";
import { defaultMealCategory, MEAL_CATEGORIES, MEAL_CHOICES } from "../src/lib/meals";
import { planReminders } from "../src/lib/reminder-plan";
import { mealTone } from "../src/lib/today";
import { diarySchema, profileSchema, type AppState, type DiaryEntry, type Draft, type Profile } from "../src/types";
import { profileFixture, stateFixture } from "./fixtures";

const stateWith = (changes: Partial<Profile>): AppState => {
  const state = stateFixture();
  return { ...state, profile: { ...state.profile!, ...changes } };
};
let sequence = 0;
const entry = (categoryTag: string, time: string): DiaryEntry =>
  diarySchema.parse({
    id: `e${(sequence += 1)}`,
    userId: "individual",
    date: "2026-09-25",
    time,
    type: "refeicao",
    title: categoryTag,
    description: "Banana",
    items: [{ food: { id: "banana", name: "Banana", category: "Frutas", caloriesPer100g: 98, proteinPer100g: 1.3, carbsPer100g: 26, fatPer100g: 0.1, source: "teste" }, grams: 80 }],
    categoryTag,
    createdAt: `2026-09-25T${time}:00.000Z`,
    updatedAt: `2026-09-25T${time}:00.000Z`,
  });

const off = { breakfastTime: "08:00", lunchTime: "12:00", dinnerTime: "19:00", morningSnackTime: "", afternoonSnackTime: "" };
const both = { ...off, morningSnackTime: "10:00", afternoonSnackTime: "16:00" };

test("perfil antigo, sem os campos, continua válido e com os lanches desligados", () => {
  const { morningSnackTime, afternoonSnackTime, ...old } = profileFixture();
  const parsed = profileSchema.parse(old);
  assert.equal(parsed.morningSnackTime, "");
  assert.equal(parsed.afternoonSnackTime, "");
  assert.equal(profileSchema.parse({ ...old, morningSnackTime: "10:00:00" }).morningSnackTime, "10:00");
  assert.equal(profileSchema.safeParse({ ...old, morningSnackTime: "25:00" }).success, false);
});

test("a agenda do dia tem as três principais e só os lanches ligados, em ordem", () => {
  assert.deepEqual(mealSchedule(off).map((m) => m.category), ["Café da manhã", "Almoço", "Jantar"]);
  assert.deepEqual(
    mealSchedule(both).map((m) => `${m.time} ${m.category}`),
    ["08:00 Café da manhã", "10:00 Lanche da manhã", "12:00 Almoço", "16:00 Lanche da tarde", "19:00 Jantar"],
  );
});

test("cada lanche tem o próprio grupo; o registro antigo continua só 'Lanche'", () => {
  const at = (tag: string, time = "10:00") => mealCategoryOf({ categoryTag: tag, title: tag, time });
  assert.equal(at("Lanche da manhã"), "Lanche da manhã");
  assert.equal(at("lanche da manha"), "Lanche da manhã");
  assert.equal(at("Lanche da tarde", "16:00"), "Lanche da tarde");
  assert.equal(at("Café da tarde", "16:00"), "Lanche da tarde");
  assert.equal(at("Lanche", "10:00"), "Lanche");
  assert.equal(at("Café da manhã", "08:00"), "Café da manhã");
  assert.equal(mealTone({ categoryTag: "Lanche da manhã", time: "10:00" }), "sky");
});

test("na escolha do tipo aparecem os dois lanches; 'Lanche' só segue aceito nos registros antigos", () => {
  assert.deepEqual(MEAL_CHOICES, ["Café da manhã", "Lanche da manhã", "Almoço", "Lanche da tarde", "Jantar", "Ceia"]);
  assert.ok(MEAL_CATEGORIES.includes("Lanche"));
});

test("tipo sugerido pelo horário: entre as principais, o lanche daquele período", () => {
  assert.equal(defaultMealCategory("10:00", off), "Lanche da manhã");
  assert.equal(defaultMealCategory("16:00", off), "Lanche da tarde");
  assert.equal(defaultMealCategory("09:10", both), "Lanche da manhã");
  assert.equal(defaultMealCategory("08:20", both), "Café da manhã");
  assert.equal(defaultMealCategory("23:30", both), "Ceia");
});

test("Hoje oferece a próxima refeição principal e os lanches ligados que ainda cabem no dia", () => {
  const slots = (now: string, logged: string[] = [], times = both) =>
    pendingMealSlots(logged.map((categoryTag) => ({ categoryTag, title: categoryTag, time: "08:00" })), times, now).map((s) => `${s.time} ${s.category}`);
  // O almoço entre um lanche e outro não é pulado; o jantar só aparece quando é a próxima.
  assert.deepEqual(slots("07:00"), ["08:00 Café da manhã", "10:00 Lanche da manhã", "12:00 Almoço", "16:00 Lanche da tarde"]);
  assert.deepEqual(slots("09:00", ["Café da manhã"]), ["10:00 Lanche da manhã", "12:00 Almoço", "16:00 Lanche da tarde"]);
  // Um lanche que não aconteceu sai da lista sem cobrança.
  assert.deepEqual(slots("12:10", ["Café da manhã"]), ["12:00 Almoço", "16:00 Lanche da tarde"]);
  assert.deepEqual(slots("20:00", ["Jantar"]), []);
  assert.deepEqual(slots("07:00", [], off), ["08:00 Café da manhã"]);
});

test("Diário: oferece os lanches ligados ou, sem nenhum, os dois", () => {
  assert.deepEqual(offeredMeals({ ...off, morningSnackTime: "10:00" }), ["Café da manhã", "Lanche da manhã", "Almoço", "Jantar"]);
  assert.deepEqual(offeredMeals(off), ["Café da manhã", "Lanche da manhã", "Almoço", "Lanche da tarde", "Jantar"]);
  const day = groupDiaryDay({
    diary: [entry("Lanche da manhã", "10:00"), entry("Lanche", "16:00")],
    injections: [],
    date: "2026-09-25",
    offered: offeredMeals(both),
  });
  assert.deepEqual(day.meals.map((m) => m.category), ["Lanche da manhã", "Lanche"]);
  assert.deepEqual(day.pending, ["Café da manhã", "Almoço", "Lanche da tarde", "Jantar"]);
});

test("lembretes e avisos dos lanches só existem quando o lanche está ligado", () => {
  const now = new Date("2026-09-25T07:00:00");
  const titles = (times: typeof off) =>
    planReminders(stateWith({ ...times, remindersEnabled: true, manualWater: null }), now)
      .filter((r) => r.date === "2026-09-25" && r.type === "refeicao")
      .map((r) => `${r.time} ${r.title}`);
  assert.deepEqual(titles(off), ["08:30 Registrar café da manhã", "12:30 Registrar almoço", "19:30 Registrar jantar"]);
  assert.deepEqual(titles(both), [
    "08:30 Registrar café da manhã",
    "10:30 Registrar lanche da manhã",
    "12:30 Registrar almoço",
    "16:30 Registrar lanche da tarde",
    "19:30 Registrar jantar",
  ]);
  const notices = notificationsFor(stateWith({ ...both, remindersEnabled: true }), new Date("2026-09-25T10:30:00")).map((n) => n.title);
  assert.ok(notices.includes("Registrar lanche da manhã"));
  assert.ok(!notices.includes("Registrar lanche da tarde"));
});

test("anamnese: ligar um lanche põe o ponto na linha do dia e acerta as refeições por dia", () => {
  const draft: Draft = { ...emptyDraft(), ...off, wakeTime: "07:00", sleepTime: "23:00", mealsPerDay: "3" };
  assert.equal(dayPoints(draft).length, 5);
  assert.equal(snackStart(draft, "morningSnackTime"), "10:00");
  const morning = applyAnswer(draft, "morningSnackTime", "10:00");
  assert.equal(morning.mealsPerDay, "4");
  assert.deepEqual(dayPoints(morning).map((p) => p.key), ["wakeTime", "breakfastTime", "morningSnackTime", "lunchTime", "dinnerTime", "sleepTime"]);
  const model = dayTimelineModel(morning);
  assert.equal(model.isLinear, true);
  assert.equal(model.points[2].label, "Lanche da manhã");
  const two = applyAnswer(morning, "afternoonSnackTime", "16:00");
  assert.equal(two.mealsPerDay, "5");
  // Mudar o horário não mexe na contagem; desligar devolve.
  assert.equal(applyAnswer(two, "afternoonSnackTime", "17:00").mealsPerDay, "5");
  assert.equal(applyAnswer(two, "afternoonSnackTime", "").mealsPerDay, "4");
  // Quem já tinha contado os lanches ou a ceia não ganha refeição a mais.
  assert.equal(applyAnswer({ ...draft, mealsPerDay: "5" }, "morningSnackTime", "10:00").mealsPerDay, "5");
  assert.equal(applyAnswer({ ...two, mealsPerDay: "6" }, "afternoonSnackTime", "").mealsPerDay, "6");
});

test("o lanche começa num horário livre entre as refeições vizinhas", () => {
  const draft: Draft = { ...emptyDraft(), ...off, wakeTime: "07:00", sleepTime: "23:00", breakfastTime: "10:00", lunchTime: "13:00" };
  assert.equal(snackStart(draft, "morningSnackTime"), "11:30");
  assert.equal(snackStart(draft, "afternoonSnackTime"), "16:00");
});

const plan: DietPlanV2 = {
  resumo: { destaques: ["x"] },
  refeicoes: (["cafe_da_manha", "lanche_da_manha", "lanche_da_tarde"] as const).map((slot, i) => ({
    slot,
    horario: ["08:00", "10:00", "16:00"][i],
    itens: [{ alimento: "Banana", medidaCaseira: "1 unidade", gramas: null, trocas: [] }],
  })),
  dicas: [],
  perguntas: [],
};

test("plano alimentar: cada lanche no seu tipo, e o 'Lanche' antigo ainda cumpre o primeiro em aberto", () => {
  assert.equal(SLOT_CATEGORY.lanche_da_manha, "Lanche da manhã");
  assert.equal(SLOT_CATEGORY.lanche_da_tarde, "Lanche da tarde");
  assert.equal(nextPlannedMeal(plan, "09:40", ["Café da manhã"])?.category, "Lanche da manhã");
  assert.equal(nextPlannedMeal(plan, "09:40", ["Café da manhã", "Lanche"])?.category, "Lanche da tarde");
  assert.equal(nextPlannedMeal(plan, "09:40", ["Café da manhã", "Lanche da tarde"])?.category, "Lanche da manhã");
  const status = (diary: DiaryEntry[]) => planDayStatus(plan, diary, "2026-09-25").registeredAt;
  assert.deepEqual(status([entry("Lanche", "10:15")]), [null, "10:15", null]);
  assert.deepEqual(status([entry("Lanche", "15:00"), entry("Lanche da manhã", "10:15")]), [null, "10:15", "15:00"]);
});
