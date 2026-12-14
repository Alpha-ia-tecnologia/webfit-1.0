import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dayBars,
  fmtDayMonth,
  nextWeighIn,
  pacePerWeek,
  proteinBand,
  startChecklist,
  weightChartModel,
  weightTrend,
  evolutionSubtitle,
  MIN_TICK_SPACING_PX,
} from "../src/lib/evolution";
import { shiftDate, uid } from "../src/lib/domain";
import { planReminders } from "../src/lib/reminder-plan";
import type { AppState, Measurement } from "../src/types";
import { stateFixture } from "./fixtures";

const TODAY = "2026-09-24";
const measure = (date: string, weight: number, extra: Partial<Measurement> = {}): Measurement => ({
  id: uid(),
  date,
  weight,
  height: 165,
  waist: null,
  hip: null,
  bodyFat: null,
  method: "Balança em casa",
  ...extra,
});
/** Oito pesagens semanais de 76,4 a 72,4 kg, terminando hoje. */
const weekly = () =>
  Array.from({ length: 8 }, (_, i) =>
    measure(shiftDate(TODAY, -7 * (7 - i)), Number((76.4 - (4 / 7) * i).toFixed(1)), {
      waist: 88 - i * 0.7,
      hip: 102 - i * 0.4,
    }),
  );
const withMeasurements = (measurements: Measurement[], change: Partial<NonNullable<AppState["profile"]>> = {}) => {
  const state = stateFixture();
  state.measurements = measurements;
  state.profile = { ...state.profile!, targetWeight: 66, ...change };
  return state;
};

test("tendência suaviza as pesagens, segue a direção e começa na primeira pesagem", () => {
  const points = weightTrend(weekly());
  assert.equal(points.length, 8);
  assert.equal(points[0]!.trend, 76.4);
  // A tendência acompanha a queda, mas fica acima da última pesagem (suavizada).
  assert.ok(points.at(-1)!.trend < 74 && points.at(-1)!.trend > 72.4);
  for (let i = 1; i < points.length; i++) assert.ok(points[i]!.trend <= points[i - 1]!.trend);
  // Ordem por data mesmo com entrada fora de ordem.
  const shuffled = weightTrend([...weekly()].reverse());
  assert.deepEqual(shuffled.map((p) => p.date), points.map((p) => p.date));
  assert.deepEqual(weightTrend([]), []);
});

test("ritmo semanal: regressão das últimas 4 semanas, nulo com pouco histórico", () => {
  const pace = pacePerWeek(weightTrend(weekly()), TODAY);
  assert.ok(pace !== null && pace < 0 && pace > -1, String(pace));
  assert.equal(pacePerWeek(weightTrend([measure(TODAY, 70)]), TODAY), null);
  // Duas pesagens com menos de 7 dias entre elas não dão ritmo.
  assert.equal(
    pacePerWeek(weightTrend([measure(shiftDate(TODAY, -3), 71), measure(TODAY, 70)]), TODAY),
    null,
  );
});

test("gráfico de peso em pixels reais: pontos na área, meta opcional, 3 valores no eixo e datas", () => {
  const points = weightTrend(weekly());
  const model = weightChartModel({
    points,
    start: points[0]!.date,
    end: TODAY,
    target: 66,
    width: 340,
    height: 200,
  });
  assert.equal(model.dots.length, 8);
  for (const dot of model.dots) {
    assert.ok(dot.x >= model.plot.left && dot.x <= model.plot.right, `x ${dot.x}`);
    assert.ok(dot.y >= model.plot.top && dot.y <= model.plot.bottom, `y ${dot.y}`);
  }
  assert.ok(model.trendPath.startsWith("M"));
  assert.ok(model.targetY !== null && model.targetY > model.dots.at(-1)!.y);
  // Três marcas em passo redondo (70, 75, 80), todas dentro da área.
  assert.deepEqual(model.yTicks.map((t) => t.label), ["70", "75", "80"]);
  for (const tick of model.yTicks) assert.ok(tick.y >= model.plot.top && tick.y <= model.plot.bottom);
  assert.equal(model.xTicks.at(-1)!.label, "hoje");
  // Sem meta (ou perfil sensível), a escala não se estica até ela.
  const noTarget = weightChartModel({ points, start: points[0]!.date, end: TODAY, target: null, width: 340, height: 200 });
  assert.equal(noTarget.targetY, null);
  // Pesagens fora do período não viram pontos.
  const month = weightChartModel({ points, start: shiftDate(TODAY, -29), end: TODAY, target: null, width: 340, height: 200 });
  assert.ok(month.dots.length < 8);
});

test("barras dos dias: altura relativa, média só dos dias com registro, hoje e meta", () => {
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => shiftDate(TODAY, i - 6));
  const bars = dayBars(
    days.map((date, i) => ({ date, label: String(i), value: i === 2 ? 0 : 1500 + i * 50, goal: 1645 })),
    TODAY,
  );
  assert.equal(bars.bars.length, 7);
  assert.equal(bars.bars[2]!.hasRecord, false);
  assert.equal(bars.bars[6]!.isToday, true);
  // A meta entra na escala: com dias baixos, nenhuma barra encosta no topo.
  const low = dayBars([{ date: TODAY, label: "", value: 500, goal: 1000 }], TODAY);
  assert.ok(low.bars[0]!.heightPct < 50);
  for (const bar of bars.bars) assert.ok(bar.heightPct >= 0 && bar.heightPct <= 100);
  assert.equal(bars.average, Math.round((1500 + 1550 + 1650 + 1700 + 1750 + 1800) / 6));
  const empty = dayBars(days.map((date) => ({ date, label: "", value: 0, goal: null })), TODAY);
  assert.equal(empty.average, null);
});

test("proteína de referência: 1,2 a 1,6 g por kg", () => {
  assert.deepEqual(proteinBand(72.4), { min: 87, max: 116 });
});

test("linha de partida: checklist de primeiros registros, sem pesagem para perfil sensível", () => {
  const state = withMeasurements([measure(TODAY, 72)]);
  state.diary = [];
  const items = startChecklist(state, TODAY);
  assert.deepEqual(
    items.map((i) => i.key),
    ["pesagem", "refeicoes", "agua"],
  );
  assert.equal(items[0]!.done, 1);
  assert.equal(items[0]!.total, 2);
  const sensitive = withMeasurements([measure(TODAY, 72)], { eatingDisorder: "sim" });
  assert.ok(!startChecklist(sensitive, TODAY).some((i) => i.key === "pesagem"));
});

/** Meio da manhã de hoje, antes do horário do lembrete de medidas (09:00). */
const MORNING = new Date(`${TODAY}T08:00:00`);

test("próxima pesagem: 7 dias depois da última, hoje quando vence e sugerida hoje quando passou", () => {
  const next = nextWeighIn(withMeasurements([measure(shiftDate(TODAY, -10), 73), measure(TODAY, 72)]), TODAY, MORNING)!;
  assert.deepEqual(next, {
    date: shiftDate(TODAY, 7),
    status: "future",
    label: "Próxima pesagem: qui, 1 out",
  });
  const due = nextWeighIn(withMeasurements([measure(shiftDate(TODAY, -7), 72)]), TODAY, MORNING)!;
  assert.deepEqual([due.date, due.status, due.label], [TODAY, "today", "Próxima pesagem hoje"]);
  const late = nextWeighIn(withMeasurements([measure(shiftDate(TODAY, -12), 72)]), TODAY, MORNING)!;
  assert.deepEqual([late.date, late.status, late.label], [TODAY, "overdue", "Pesagem sugerida hoje"]);
});

test("próxima pesagem segue o lembrete de medidas quando ele está ativo", () => {
  const state = withMeasurements([measure(shiftDate(TODAY, -3), 72)], { remindersEnabled: true });
  const planned = planReminders(state, MORNING).find((r) => r.type === "medicao");
  assert.ok(planned);
  const next = nextWeighIn(state, TODAY, MORNING)!;
  assert.equal(next.date, planned.date);
  assert.equal(next.date, shiftDate(TODAY, 4));
  assert.equal(next.label, "Próxima pesagem: seg, 28 set");
});

test("próxima pesagem não aparece para perfil sensível nem sem pesagens", () => {
  for (const change of [{ eatingDisorder: "sim" }, { pregnancy: "amamentacao" }] as const)
    assert.equal(nextWeighIn(withMeasurements([measure(TODAY, 72)], change), TODAY, MORNING), null);
  assert.equal(nextWeighIn(withMeasurements([]), TODAY, MORNING), null);
});

test("menor de idade é perfil calmo: sem próxima pesagem nem 'segunda pesagem' na linha de partida", () => {
  const minor = { birthDate: "2010-05-01" } as const;
  const late = withMeasurements([measure(shiftDate(TODAY, -12), 73), measure(shiftDate(TODAY, -10), 72)], minor);
  assert.equal(nextWeighIn(late, TODAY, MORNING), null);
  const ahead = withMeasurements([measure(shiftDate(TODAY, -3), 72)], { ...minor, remindersEnabled: true });
  assert.equal(nextWeighIn(ahead, TODAY, MORNING), null);
  assert.ok(!startChecklist(withMeasurements([measure(TODAY, 72)], minor), TODAY).some((i) => i.key === "pesagem"));
  // 18 anos no próprio dia: volta a ser adulto.
  const adult = withMeasurements([measure(shiftDate(TODAY, -12), 72)], { birthDate: "2008-09-24" });
  assert.equal(nextWeighIn(adult, TODAY, MORNING)?.status, "overdue");
});

test("evolutionSubtitle: data curta e semanas desde o primeiro registro, sem sequência", () => {
  const today = "2026-09-24";
  const base = stateFixture();
  const withSince = (date: string): AppState => ({
    ...base,
    goalHistory: [],
    diary: [],
    measurements: [{ ...(base.measurements[0] ?? {}), id: uid(), date } as Measurement],
  });
  assert.equal(evolutionSubtitle(withSince("2026-08-06"), today), "Qui, 24 set · 7 semanas de registros");
  assert.equal(evolutionSubtitle(withSince("2026-09-15"), today), "Qui, 24 set · 1 semana de registros");
  assert.equal(evolutionSubtitle(withSince("2026-09-20"), today), "Qui, 24 set · primeira semana de registros");
  assert.equal(
    evolutionSubtitle({ ...base, goalHistory: [], diary: [], measurements: [] }, today),
    "Qui, 24 set",
  );
});

test("dia e mês curtos, sem ponto de abreviação", () => {
  assert.equal(fmtDayMonth("2026-08-06"), "6 ago");
});

test("eixo x estreito (320 px): as datas ficam a pelo menos MIN_TICK_SPACING_PX umas das outras", () => {
  const points = weightTrend(weekly());
  const narrow = weightChartModel({ points, start: "2026-08-06", end: TODAY, today: TODAY, target: null, width: 254, height: 244 });
  const regular = narrow.xTicks.filter((t) => t.label !== "hoje");
  const where = narrow.xTicks.map((t) => `${t.label}@${t.x}`).join(" ");
  for (let i = 1; i < regular.length; i++) assert.ok(regular[i]!.x - regular[i - 1]!.x >= MIN_TICK_SPACING_PX, where);
  assert.equal(narrow.xTicks.at(-1)!.label, "hoje");
  // Na largura do conceito (350 px) são 4 datas.
  const wide = weightChartModel({ points, start: "2026-08-06", end: TODAY, today: TODAY, target: null, width: 350, height: 244 });
  assert.equal(wide.xTicks.length, 4, wide.xTicks.map((t) => t.label).join());
});
