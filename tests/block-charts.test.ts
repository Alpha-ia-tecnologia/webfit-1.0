import { test } from "node:test";
import assert from "node:assert/strict";
import { weekRange, weightBlock } from "../src/lib/block-charts";
import { shiftDate } from "../src/lib/domain";
import type { AppState, Measurement } from "../src/types";
import { stateFixture } from "./fixtures";

const TODAY = "2026-09-24";

const baseState = (): AppState => ({ ...stateFixture(), measurements: [] });
const weighing = (date: string, weight: number): Measurement => ({
  id: date,
  date,
  weight,
  height: 165,
  waist: null,
  hip: null,
  bodyFat: null,
  method: "Balança",
});

test("peso: tendência sobre todas as pesagens, janela de 8 semanas", () => {
  const recent = [weighing(shiftDate(TODAY, -20), 74), weighing(TODAY, 72)];
  const withOld = { ...baseState(), measurements: [weighing(shiftDate(TODAY, -90), 80), ...recent] };
  const chart = weightBlock(withOld, TODAY);
  assert.ok(chart);
  assert.equal(chart.start, shiftDate(TODAY, -55));
  assert.equal(chart.end, TODAY);
  assert.equal(chart.hasData, true);
  assert.equal(chart.points.length, 3);
  const onlyRecent = weightBlock({ ...baseState(), measurements: recent }, TODAY);
  assert.ok(onlyRecent);
  const firstInWindow = (points: { date: string; trend: number }[]) =>
    points.find((p) => p.date >= chart.start)!.trend;
  assert.notEqual(firstInWindow(chart.points), firstInWindow(onlyRecent.points));
  const oldOnly = weightBlock({ ...baseState(), measurements: [weighing(shiftDate(TODAY, -90), 80)] }, TODAY);
  assert.equal(oldOnly?.hasData, false);
});

test("peso: perfil sensível não recebe gráfico e sem pesagens não há dados", () => {
  const state = baseState();
  const sensitive = { ...state, profile: { ...state.profile!, eatingDisorder: "sim" as const } };
  assert.equal(weightBlock(sensitive, TODAY), null);
  const empty = weightBlock(state, TODAY);
  assert.ok(empty);
  assert.equal(empty.hasData, false);
  assert.deepEqual(empty.points, []);
});

test("peso: só com os números do corpo completos (nem ocultos, nem menor de idade)", () => {
  const state = { ...baseState(), measurements: [weighing(TODAY, 72)] };
  const hidden = { ...state, profile: { ...state.profile!, hideBodyNumbers: true } };
  assert.equal(weightBlock(hidden, TODAY), null);
  const minor = { ...state, profile: { ...state.profile!, birthDate: "2012-01-01" } };
  assert.equal(weightBlock(minor, TODAY), null);
  assert.ok(weightBlock(state, TODAY)?.hasData);
});

test("intervalo por extenso: no mesmo mês e entre meses", () => {
  assert.equal(weekRange("2026-09-17", "2026-09-23"), "17 a 23 de setembro");
  assert.equal(weekRange("2026-08-28", "2026-09-03"), "28 de agosto a 3 de setembro");
});
