import assert from "node:assert/strict";
import { test } from "node:test";
import {
  barAt,
  barStage,
  cellAt,
  cellStage,
  dishDate,
  firstGoal,
  goalRange,
  goalWindow,
  STAGE_PAD,
  stageAverage,
  stageCells,
  stageDishes,
  stageMetrics,
  stageReadout,
  stageScale,
  stageSlots,
  stageValues,
  stageWhen,
  weightAt,
  weightDateAt,
  weightDays,
  weightReadout,
  weightStage,
  withTape,
  withTargetWeight,
} from "../src/lib/evolution-stage";
import { weightTrend } from "../src/lib/evolution";
import { shiftDate } from "../src/lib/domain";
import type { AppState, DiaryEntry, Profile } from "../src/types";
import { stateFixture } from "./fixtures";

const TODAY = "2026-09-24";
const entry = (change: Partial<DiaryEntry>): DiaryEntry =>
  ({
    id: `${change.type}-${change.date}-${change.time}-${change.amountMl ?? change.calories ?? ""}`,
    userId: "u",
    date: TODAY,
    time: "12:00",
    createdAt: `${change.date ?? TODAY}T12:00:00.000Z`,
    updatedAt: `${change.date ?? TODAY}T12:00:00.000Z`,
    type: "refeicao",
    title: "Almoço",
    description: "",
    ...change,
  }) as DiaryEntry;
function build(diary: DiaryEntry[], profile: Partial<Profile> = {}): AppState {
  const state = stateFixture();
  const full = { ...state.profile!, ...profile };
  return { ...state, diary, profile: full, goalHistory: [{ date: "2026-01-01", profile: full }] };
}
const points = weightTrend(
  [76.4, 75.8, 75, 74.2, 73.1, 72.4].map((weight, i) => ({ id: String(i), date: shiftDate(TODAY, -7 * (5 - i)), weight })),
);

test("os assuntos seguem a privacidade do perfil", () => {
  const { profile } = build([]);
  assert.deepEqual(stageMetrics(profile!, TODAY), ["weight", "calories", "water", "protein", "sleep"]);
  assert.deepEqual(stageMetrics({ ...profile!, hideCalories: true }, TODAY), ["weight", "meals", "water", "protein", "sleep"]);
  assert.deepEqual(stageMetrics({ ...profile!, eatingDisorder: "sim" }, TODAY), ["weight", "calories", "water", "sleep"]);
  assert.equal(stageScale(build([], { eatingDisorder: "sim" }), "calories", TODAY, TODAY).goal, null);
  assert.equal(stageScale(build([], { fluidRestriction: "sim" }), "water", TODAY, TODAY).goal, null);
  assert.equal(stageScale(build([], { hideBodyNumbers: true }), "protein", TODAY, TODAY).band, null);
});

test("uma barra por dia até 56 dias, por semana até um ano e por 4 semanas depois", () => {
  const value = (days: number) => new Map([[shiftDate(TODAY, -(days - 1)), 2], [TODAY, 4]]);
  assert.equal(stageSlots(value(3), "7d", TODAY).length, 7);
  assert.equal(stageSlots(value(3), "28d", TODAY).length, 28);
  assert.equal(stageSlots(value(3), "tudo", TODAY).length, 7, "o começo mostra ao menos uma semana");
  assert.equal(stageSlots(value(56), "tudo", TODAY).length, 56);
  const weeks = stageSlots(value(70), "tudo", TODAY);
  assert.equal(weeks.length, 10);
  assert.deepEqual(weeks.at(-1), { from: shiftDate(TODAY, -6), to: TODAY, value: 4 });
  assert.equal(weeks[0]!.value, 2);
  assert.equal(weeks[3]!.value, null);
  assert.equal(stageSlots(value(800), "tudo", TODAY).length, Math.ceil(800 / 28));
  assert.equal(stageAverage(weeks), 3, "semana sem registro não entra na média");
});

test("água em litros, sono do último registro e dia sem registro fora", () => {
  const diary = [
    entry({ type: "agua", amountMl: 250, time: "08:00" }),
    entry({ type: "agua", amountMl: 1500, time: "10:00" }),
    entry({ type: "bem_estar", sleepHours: 7.5, rating: 4, date: shiftDate(TODAY, -1) }),
  ];
  const state = build(diary);
  assert.deepEqual([...stageValues(state, "water")], [[TODAY, 1.75]]);
  assert.deepEqual([...stageValues(state, "sleep")], [[shiftDate(TODAY, -1), 7.5]]);
  assert.equal(stageValues(state, "weight").size, 0);
  const slots = stageSlots(stageValues(state, "sleep"), "7d", TODAY);
  const night = stageReadout({ state, metric: "sleep", slot: slots[5]!, today: TODAY });
  assert.equal(night.value, "7,5");
  assert.equal(night.when, "ontem");
  assert.equal(night.mood, 4);
  const none = stageReadout({ state, metric: "sleep", slot: slots[6]!, today: TODAY });
  assert.deepEqual([none.value, none.note?.text, none.spoken], ["—", "sem registro", "hoje: sem registro"]);
});

test("a água comemora a meta; passar das calorias fica neutro", () => {
  const state = build([entry({ type: "agua", amountMl: 9000 }), entry({ calories: 9000 })]);
  const read = (metric: "water" | "calories") =>
    stageReadout({ state, metric, slot: stageSlots(stageValues(state, metric), "7d", TODAY).at(-1)!, today: TODAY });
  assert.equal(read("water").note?.icon, "check");
  assert.match(read("water").spoken, /meta alcançada/);
  assert.equal(read("calories").note?.icon, null);
  assert.match(read("calories").note!.text, /^de /);
});

test("rótulo do dia e da semana", () => {
  assert.equal(stageWhen({ from: TODAY, to: TODAY }, TODAY), "hoje");
  assert.equal(stageWhen({ from: "2026-09-09", to: "2026-09-09" }, TODAY), "qua, 9 set");
  assert.equal(stageWhen({ from: "2026-08-03", to: "2026-08-09" }, TODAY), "3 a 9 ago");
  assert.equal(stageWhen({ from: "2026-08-30", to: "2026-09-05" }, TODAY), "30 ago a 5 set");
});

test("o dedo acha a barra, e a barra vazia continua no lugar dela", () => {
  const slots = stageSlots(new Map([[TODAY, 10]]), "7d", TODAY);
  const stage = barStage({ slots, scale: { goal: 8, band: null }, width: 390, height: 260, selected: 6 });
  assert.equal(stage.marks.length, 7);
  stage.centers.forEach((x, i) => assert.equal(barAt(x, 390, 7), i));
  assert.equal(barAt(-50, 390, 7), 0);
  assert.equal(barAt(900, 390, 7), 6);
  assert.equal(stage.marks[0]!.height, 3);
  assert.equal(stage.marks[6]!.opacity, 1);
  assert.ok(stage.goalY! > stage.marks[6]!.y, "o dia passou da meta: a barra sobe acima da linha");
});

test("calendário: 4 semanas, dia que não chegou fora do alcance do dedo", () => {
  const state = build([entry({ calories: 500 })]);
  const cells = stageCells(state, stageValues(state, "calories"), TODAY);
  assert.equal(cells.length, 28);
  const last = cells.findIndex((c) => c.date === TODAY);
  assert.equal(cellAt(389, 265, 390, 266, cells), last);
  const marks = cellStage({ cells, scale: { goal: 1000, band: null }, width: 390, height: 266 });
  marks.forEach((mark, i) => {
    if (i <= last) assert.equal(cellAt(mark.x + 2, mark.y + 2, 390, 266, cells), i);
  });
  assert.ok(marks[last]!.opacity > 0.5 && marks[last]!.opacity < 0.7, "metade da meta, meia cor");
  assert.ok(marks.at(-1)!.opacity === 0 || cells.at(-1)!.date === TODAY);
});

test("peso: pesado, entre pesagens e depois da última", () => {
  assert.deepEqual(weightAt(points, TODAY), { weight: 72.4, kind: "weighed", from: TODAY });
  const between = weightAt(points, shiftDate(TODAY, -3))!;
  assert.equal(between.kind, "between");
  assert.ok(between.weight < points.at(-2)!.trend && between.weight > points.at(-1)!.trend);
  assert.equal(weightAt(points, shiftDate(TODAY, -60)), null);
  const later = weightReadout({ points, date: shiftDate(TODAY, 2), today: shiftDate(TODAY, 2), calm: false })!;
  assert.equal(later.value, "72,4");
  assert.equal(later.when, "pesado qui, 24 set");
  const now = weightReadout({ points, date: TODAY, today: TODAY, calm: false, doseAt: () => null })!;
  assert.deepEqual(now.note, { icon: "trendDown", text: "4,0" });
  assert.match(now.spoken, /4,0 quilos a menos desde 20 ago/);
  const dose = weightReadout({ points, date: TODAY, today: TODAY, calm: false, doseAt: () => "2,5 mg" })!;
  assert.deepEqual(dose.note, { icon: "syringe", text: "2,5 mg" });
});

test("perfil calmo vê só o número pesado", () => {
  const calm = weightReadout({ points, date: TODAY, today: TODAY, calm: true, doseAt: () => "2,5 mg" })!;
  assert.equal(calm.note, null);
  assert.equal(calm.spoken, "hoje: 72,4 quilos");
});

test("curva do peso: o dedo e o ponto concordam, com e sem meta", () => {
  for (const goal of [null, 66, 40]) {
    const { start, days } = weightDays(points, "28d", TODAY);
    const stage = weightStage({ points, start, days, date: shiftDate(TODAY, -5), goal, eta: null, width: 390, height: 266 });
    assert.equal(weightDateAt(stage.knob.x, 390, start, days, goal !== null), shiftDate(TODAY, -5));
    assert.equal(stage.marks.length, 4);
    assert.ok(stage.line.startsWith(`M${STAGE_PAD} `), "a curva entra pela borda mesmo sem pesagem no primeiro dia");
    stage.marks.forEach((m) => assert.ok(m.y >= 0 && m.y + m.height <= 266, `${goal}: ponto fora do gráfico`));
    if (goal !== null) assert.ok(stage.goalY! > stage.end.y && stage.goalY! <= 266 - 26);
  }
  const gain = weightStage({ points, ...weightDays(points, "tudo", TODAY), date: TODAY, goal: 80, eta: null, width: 390, height: 266 });
  assert.ok(gain.goalY! < gain.end.y, "meta de ganho fica acima da curva");
});

test("meta: do lado do objetivo e nunca abaixo da faixa da altura", () => {
  const profile = { ...build([]).profile!, weight: 72.4, height: 168, goal: "perder" as const, targetWeight: 66 };
  const range = goalRange(profile, TODAY)!;
  assert.deepEqual(range, { min: 52.3, max: 71.9 });
  assert.equal(firstGoal(profile, range), 70.4);
  assert.equal(goalRange({ ...profile, goal: "manter" }, TODAY), null);
  assert.equal(goalRange({ ...profile, eatingDisorder: "sim" }, TODAY), null);
  assert.equal(goalRange({ ...profile, hideBodyNumbers: true }, TODAY), null);
  assert.equal(goalRange({ ...profile, birthDate: "2012-01-01" }, TODAY), null);
  assert.equal(goalRange({ ...profile, goal: "ganhar" }, TODAY)!.min, 72.9);
});

test("caminho até a meta em meses, nunca numa data", () => {
  const profile = { ...build([]).profile!, weight: 72.4, height: 168, goal: "perder" as const };
  const eta = goalWindow(profile, 66, TODAY)!;
  assert.equal(eta.label, "dez – mar");
  assert.deepEqual([Math.round(eta.weeks.fast), Math.round(eta.weeks.slow)], [13, 26]);
  assert.equal(goalWindow({ ...profile, weight: 120 }, 66, TODAY)!.label, "mais de 2 anos");
  assert.equal(goalWindow({ ...profile, eatingDisorder: "sim" }, 66, TODAY), null);
  const stage = weightStage({ points, ...weightDays(points, "tudo", TODAY), date: TODAY, goal: 66, eta, width: 390, height: 266 });
  assert.match(stage.cone!, /^M.*Z$/);
  assert.ok(stage.coneX > stage.end.x && stage.coneX < 390 - STAGE_PAD);
});

test("trocar a meta mexe só no peso desejado e no perfil do dia", () => {
  const state = build([]);
  const next = withTargetWeight(state, 69.1, TODAY);
  assert.equal(next.profile!.targetWeight, 69.1);
  assert.equal(next.goalHistory.find((h) => h.date === TODAY)!.profile.targetWeight, 69.1);
  assert.deepEqual(next.measurements, state.measurements);
});

test("fita métrica: completa a medição de hoje ou cria uma com o peso conferido", () => {
  const state = { ...build([]), measurements: [{ ...stateFixture().measurements[0]!, id: "a", date: shiftDate(TODAY, -7), weight: 73, waist: 84, hip: 100 }] };
  const first = withTape(state, { waist: 83.1, weight: 72.4 }, { id: "b", today: TODAY });
  assert.deepEqual(first.measurements.map((m) => [m.id, m.weight, m.waist, m.hip]), [["a", 73, 84, 100], ["b", 72.4, 83.1, null]]);
  const second = withTape(first, { hip: 99.2, weight: 72.4 }, { id: "c", today: TODAY });
  assert.deepEqual(second.measurements.at(-1)!.id, "b");
  assert.deepEqual([second.profile!.waist, second.profile!.hip], [83.1, 99.2]);
});

test("pratos do dia: três principais, lanche só com registro e refeição só em palavras", () => {
  const snack = entry({ time: "16:00", title: "Lanche da tarde", categoryTag: "Lanche da tarde", calories: 120 });
  const lunch = entry({ time: "12:10", title: "Almoço", categoryTag: "Almoço", calories: 610 });
  const state = build([snack, lunch]);
  const dishes = stageDishes(state, TODAY);
  assert.deepEqual(dishes.map((d) => [d.category, d.isEmpty]), [
    ["Café da manhã", true],
    ["Almoço", false],
    ["Lanche da tarde", false],
    ["Jantar", true],
  ]);
  assert.equal(dishes[1]!.arts.length, 1);
  assert.equal(dishes[1]!.spoken, "Almoço, 610 kcal");
  assert.equal(stageDishes(state, TODAY, { hideCalories: true })[1]!.spoken, "Almoço, 1 registro");
  assert.equal(stageDishes(state, shiftDate(TODAY, -1)).length, 3);
  assert.equal(dishDate(state, { from: shiftDate(TODAY, -3), to: shiftDate(TODAY, 3) }), TODAY);
});
