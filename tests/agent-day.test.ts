import { test } from "node:test";
import assert from "node:assert/strict";
import { dayRings, weekMetrics, weekOpening, weekView } from "../src/lib/agent-day";
import type { AppState, DiaryEntry, Profile } from "../src/types";
import { stateFixture } from "./fixtures";

const TODAY = "2026-09-24";

const entry = (id: string, date: string, changes: Partial<DiaryEntry>): DiaryEntry =>
  ({
    id,
    userId: "u",
    type: "agua",
    title: "Água",
    description: "",
    date,
    time: "08:00",
    createdAt: `${date}T08:00:00.000Z`,
    updatedAt: `${date}T08:00:00.000Z`,
    ...changes,
  }) as DiaryEntry;
const meal = (id: string, date: string, calories: number, protein: number) =>
  entry(id, date, {
    type: "refeicao",
    title: "Almoço",
    categoryTag: "Almoço",
    calories,
    macros: { protein, carbs: 40, fat: 10 },
  } as Partial<DiaryEntry>);
const water = (id: string, date: string, amountMl: number) => entry(id, date, { amountMl } as Partial<DiaryEntry>);

function state(diary: DiaryEntry[], profile: Partial<Profile> = {}): AppState {
  const base = stateFixture();
  const person = { ...base.profile!, hideCalories: false, ...profile };
  return { ...base, diary, profile: person, goalHistory: [{ date: "2026-09-01", profile: person }] };
}
const DIARY = [
  meal("m1", TODAY, 600, 40),
  water("a1", TODAY, 1000),
  water("a2", "2026-09-22", 500),
  meal("m2", "2026-09-21", 500, 30),
];

test("anéis do dia: energia, água e proteína contra a meta, com o número no nome", () => {
  // Metas do perfil de teste: 1.800 kcal e 2 L.
  const rings = dayRings(state(DIARY), TODAY);
  assert.deepEqual(rings.map((r) => r.metric), ["calories", "water", "protein"]);
  assert.deepEqual([rings[0]!.percent, rings[0]!.label], [33, "Calorias: 600 de 1.800 kcal"]);
  assert.deepEqual([rings[1]!.percent, rings[1]!.label], [50, "Água: 1 de 2 L"]);
});

test("anéis: calorias ocultas contam refeições, perfil calmo não vê proteína e restrição de líquidos não tem meta", () => {
  const hidden = dayRings(state(DIARY, { hideCalories: true }), TODAY);
  assert.deepEqual(hidden.map((r) => r.metric), ["meals", "water", "protein"]);
  assert.match(hidden[0]!.label, /^Refeições: 1 de \d$/);
  const calm = dayRings(state(DIARY, { eatingDisorder: "sim" }), TODAY);
  assert.deepEqual(calm.map((r) => r.metric), ["meals", "water"]);
  for (const ring of [...hidden, ...calm]) assert.doesNotMatch(ring.label, /kcal/);
  const restricted = dayRings(state(DIARY, { fluidRestriction: "sim" }), TODAY)[1]!;
  assert.deepEqual([restricted.percent, restricted.label], [null, "Água: 1 L"]);
});

test("semana: só os assuntos com registro, e abre no que o agente citou", () => {
  assert.deepEqual(weekMetrics(state(DIARY), TODAY), ["calories", "water", "protein"]);
  assert.deepEqual(weekMetrics(state(DIARY, { eatingDisorder: "sim" }), TODAY), ["meals", "water"]);
  assert.deepEqual(weekMetrics(state([]), TODAY), ["calories"]);
  const metrics = weekMetrics(state(DIARY), TODAY);
  assert.equal(weekOpening("Só faltou água na quinta.", metrics), "water");
  assert.equal(weekOpening("Boa semana!", metrics), "calories");
  // O assunto citado sem registro não abre.
  assert.equal(weekOpening("Durma melhor", metrics), "calories");
});

test("semana: sete barras até a data da mensagem, média dos dias com registro e o dia por extenso", () => {
  const view = weekView(state(DIARY), "water", TODAY, TODAY);
  assert.equal(view.range, "18 a 24 de setembro");
  assert.equal(view.bars.length, 7);
  assert.equal(view.bars.at(-1)!.date, TODAY);
  assert.equal(view.bars[0]!.percent, 0);
  assert.ok(view.bars.at(-1)!.percent > view.bars[4]!.percent);
  assert.equal(view.average!.value, "0,75");
  assert.equal(view.average!.when, "em média");
  assert.match(view.bars[4]!.readout.spoken, /^ter, 22 set: 0,5 litros/);
  // Sem meta (restrição de líquidos), a barra mais alta é a medida das outras.
  const restricted = weekView(state(DIARY, { fluidRestriction: "sim" }), "water", TODAY, TODAY);
  assert.deepEqual([restricted.bars.at(-1)!.percent, restricted.bars[4]!.percent], [100, 50]);
  assert.equal(weekView(state([]), "water", TODAY, TODAY).average, null);
});
