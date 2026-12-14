import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activityCard,
  averageReading,
  parseActiveKcal,
  readingFor,
  removeReading,
  saveReading,
  showsActivity,
} from "../src/lib/activity";
import { dailyTargets, totalsFor } from "../src/lib/domain";
import { GLASS_ML, glassLevel, POUR_STEP_ML, pourNext, waterPreview } from "../src/lib/water-entry";
import { diarySchema, stateSchema, type AppState } from "../src/types";
import { profileFixture, stateFixture } from "./fixtures";

const TODAY = "2026-12-12";
const NOW = "2026-12-12T15:00:00.000Z";
const water = (id: string, amountMl: number, date = TODAY) =>
  diarySchema.parse({
    id,
    userId: "u",
    date,
    time: "09:00",
    createdAt: NOW,
    updatedAt: NOW,
    type: "agua",
    title: "Água",
    description: "",
    amountMl,
  });

test("água: o novo total aparece antes de salvar, com a meta", () => {
  const diary = [water("a", 250), water("b", 600), water("ontem", 900, "2026-12-11")];
  const base = { diary, date: TODAY, today: TODAY, goalMl: 2000 };
  assert.equal(waterPreview({ ...base, amountMl: 300 }), "Ao salvar, o total de hoje fica em 1.150 de 2.000 ml.");
  // Sem meta (ou com restrição sem meta): só os volumes.
  assert.equal(waterPreview({ ...base, goalMl: null, amountMl: 300 }), "Ao salvar, o total de hoje fica em 1.150 ml.");
  // Outro dia soma os registros daquele dia.
  const yesterday = waterPreview({ ...base, date: "2026-12-11", amountMl: 100 })!;
  assert.match(yesterday, /água desse dia fica em 1\.000/);
});

test("água: editar troca o volume antigo em vez de somar", () => {
  const diary = [water("a", 250), water("b", 600)];
  const preview = waterPreview({ diary, date: TODAY, today: TODAY, amountMl: 400, entryId: "b", goalMl: null });
  assert.equal(preview, "Ao salvar, o total de hoje fica em 650 ml.");
});

test("água: volume vazio, zero ou quebrado não mostra conta", () => {
  for (const amountMl of [0, -50, Number.NaN, 12.5])
    assert.equal(waterPreview({ diary: [], date: TODAY, today: TODAY, amountMl, goalMl: 2000 }), null);
});

test("copo da folha: enche na proporção do volume e nunca passa da borda", () => {
  assert.equal(glassLevel(0), 0);
  assert.equal(glassLevel(375), 0.5);
  assert.equal(glassLevel(GLASS_ML), 1);
  assert.equal(glassLevel(5000), 1);
  assert.equal(glassLevel(-50), 0);
  assert.equal(glassLevel(Number("")), 0);
  assert.equal(glassLevel(Number.NaN), 0);
});

test("segure para encher: sobe um passo por vez e para no copo cheio", () => {
  assert.equal(pourNext(0), POUR_STEP_ML);
  assert.equal(pourNext(GLASS_ML - 1), GLASS_ML);
  assert.equal(pourNext(GLASS_ML), GLASS_ML);
  let ml = 0;
  let steps = 0;
  while (ml < GLASS_ML && steps < 1000) {
    ml = pourNext(ml);
    steps++;
  }
  assert.equal(steps, GLASS_ML / POUR_STEP_ML);
});

test("relógio: uma leitura por dia, trocada na edição e nunca somada", () => {
  let state: AppState = stateFixture();
  assert.deepEqual(state.activityReadings, []);
  state = saveReading(state, TODAY, 370, NOW);
  state = saveReading(state, "2026-12-11", 280, NOW);
  state = saveReading(state, TODAY, 410, NOW);
  assert.deepEqual(state.activityReadings.map((r) => [r.date, r.activeKcal]), [["2026-12-11", 280], [TODAY, 410]]);
  assert.equal(readingFor(state.activityReadings, TODAY)!.activeKcal, 410);
  state = removeReading(state, TODAY);
  assert.equal(readingFor(state.activityReadings, TODAY), null);
  assert.equal(state.activityReadings.length, 1);
});

test("relógio: a leitura não muda a meta, o consumo nem o restante", () => {
  const before = stateFixture();
  const after = saveReading(before, TODAY, 900, NOW);
  assert.deepEqual(dailyTargets(after, TODAY), dailyTargets(before, TODAY));
  assert.deepEqual(totalsFor(after.diary, TODAY), totalsFor(before.diary, TODAY));
});

test("relógio: só aceita número inteiro plausível", () => {
  assert.deepEqual(
    ["370", " 370 ", "1.250", "5000", "1"].map(parseActiveKcal),
    [370, 370, 1250, 5000, 1],
  );
  for (const text of ["", "0", "-20", "12,5", "5001", "99999", "abc", "370 kcal"])
    assert.equal(parseActiveKcal(text), null, text);
});

test("relógio: a linha diz o que o toque faz, o número do dia e a média só com três dias", () => {
  let state: AppState = stateFixture();
  const label = () => activityCard(state.activityReadings, TODAY).label;
  assert.equal(label(), "Registrar a leitura do relógio");
  state = saveReading(state, TODAY, 370, NOW);
  assert.equal(label(), "Editar a leitura do relógio: 370 kcal ativas hoje");
  state = saveReading(state, "2026-12-10", 300, NOW);
  assert.equal(averageReading(state.activityReadings, TODAY), null);
  state = saveReading(state, "2026-12-06", 200, NOW);
  state = saveReading(state, "2026-12-05", 5000, NOW);
  assert.equal(averageReading(state.activityReadings, TODAY), 290);
  assert.equal(label(), "Editar a leitura do relógio: 370 kcal ativas hoje · média de 290 em 7 dias");
});

test("relógio: some com calorias ocultas e nos perfis calmos", () => {
  const p = profileFixture();
  assert.equal(showsActivity(p, TODAY), true);
  assert.equal(showsActivity({ ...p, hideCalories: true }, TODAY), false);
  assert.equal(showsActivity({ ...p, eatingDisorder: "sim" }, TODAY), false);
  assert.equal(showsActivity({ ...p, pregnancy: "gestacao" }, TODAY), false);
  assert.equal(showsActivity({ ...p, birthDate: "2012-01-01" }, TODAY), false);
});

test("relógio: estados e backups antigos carregam sem leituras; valores absurdos são recusados", () => {
  const { activityReadings: _omit, ...legacy } = stateFixture();
  assert.deepEqual(stateSchema.parse(legacy).activityReadings, []);
  const wrong = { ...stateFixture(), activityReadings: [{ date: TODAY, activeKcal: 90000, updatedAt: NOW }] };
  assert.equal(stateSchema.safeParse(wrong).success, false);
});
