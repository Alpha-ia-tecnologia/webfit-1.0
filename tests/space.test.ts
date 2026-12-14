import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeDays,
  agentStatus,
  AUTO_GOALS,
  backupStatus,
  bodyNumbers,
  canAdjustGoals,
  commitManualGoals,
  fmtInterval,
  goalOrigin,
  heroFacts,
  goalRuler,
  goalSteppers,
  inventory,
  macroShares,
  memberSince,
  quietLabel,
  withProfilePatch,
} from "../src/lib/space";
import { AI_CONSENT_VERSION } from "../src/lib/consent";
import { goalsFor, localDate, shiftDate, uid, withMeasurements } from "../src/lib/domain";
import type { AppState, ToastAction } from "../src/types";
import { stateFixture } from "./fixtures";

const water = (state: AppState, date: string) =>
  ({
    id: uid(),
    userId: state.userId,
    date,
    time: "10:00",
    type: "agua",
    title: "Água",
    description: "",
    amountMl: 250,
  }) as AppState["diary"][number];

test("desde quando: a data mais antiga entre metas, medições e diário", () => {
  const state = stateFixture();
  const today = localDate();
  state.diary = [water(state, shiftDate(today, -40))];
  assert.equal(memberSince(state), shiftDate(today, -40));
  assert.equal(
    memberSince({ ...state, diary: [], measurements: [], goalHistory: [] }),
    null,
  );
});

test("dias ativos contam datas distintas com registro na janela de 30 dias", () => {
  const state = stateFixture();
  const today = localDate();
  state.diary = [
    water(state, today),
    water(state, today),
    water(state, shiftDate(today, -29)),
    water(state, shiftDate(today, -30)),
  ];
  assert.equal(activeDays(state, today), 2);
});

test("inventário lista seis tipos de dado com contagem", () => {
  const items = inventory(stateFixture());
  assert.deepEqual(
    items.map((i) => i.key),
    ["diario", "medidas", "exames", "consultas", "mensagens", "combinados"],
  );
  assert.equal(items.find((i) => i.key === "exames")?.count, 0);
});

test("divisão dos macros pela energia soma 100 e some sem alguma meta", () => {
  const shares = macroShares({ protein: 115, carbs: 175, fat: 45 });
  assert.deepEqual(
    shares?.map((s) => s.percent),
    [29, 45, 26],
  );
  assert.equal(
    shares?.reduce((sum, s) => sum + s.percent, 0),
    100,
  );
  assert.equal(macroShares({ protein: 100, carbs: null, fat: 50 }), null);
});

test("régua só aparece com basal, meta e gasto", () => {
  assert.deepEqual(
    goalRuler({ basal: 1420, calories: 1645, expenditure: 1953 }),
    { basal: 1420, target: 1645, expenditure: 1953 },
  );
  assert.equal(
    goalRuler({ basal: null, calories: 1800, expenditure: null }),
    null,
  );
});

test("situação do backup: nenhum, recente e antigo", () => {
  const today = "2026-09-24";
  assert.deepEqual(backupStatus(null, today), {
    label: "Nenhum backup exportado ainda",
    tone: "attention",
  });
  assert.equal(backupStatus("inválido", today).tone, "attention");
  assert.deepEqual(
    backupStatus(new Date("2026-09-12T15:00:00").toISOString(), today),
    { label: "Último backup: há 12 dias", tone: "ok" },
  );
  assert.equal(
    backupStatus(new Date("2026-07-01T15:00:00").toISOString(), today).tone,
    "attention",
  );
});

test("trocar medições atualiza o perfil pela mais recente e o histórico do dia", () => {
  const state = stateFixture();
  const today = localDate();
  const base = state.measurements[0];
  const older = {
    ...base,
    id: "antiga",
    date: shiftDate(today, -10),
    weight: 80,
  };
  const both = withMeasurements(state, [older, base], today);
  assert.equal(both.profile?.weight, base.weight);
  const onlyOld = withMeasurements(both, [older], today);
  assert.equal(onlyOld.profile?.weight, 80);
  assert.equal(onlyOld.profile?.measurementDate, older.date);
  assert.equal(onlyOld.goalHistory.filter((h) => h.date === today).length, 1);
  assert.equal(
    onlyOld.goalHistory.find((h) => h.date === today)?.profile.weight,
    80,
  );
});

test("régua aceita meta acima do gasto (ganho) e abaixo do basal (meta manual)", () => {
  assert.deepEqual(
    goalRuler({ basal: 1500, calories: 2400, expenditure: 2100 }),
    { basal: 1500, target: 2400, expenditure: 2100 },
  );
  assert.deepEqual(
    goalRuler({ basal: 1500, calories: 1300, expenditure: 2000 }),
    { basal: 1500, target: 1300, expenditure: 2000 },
  );
});

test("selo das metas: definida por você, automática ou sem contas", () => {
  const profile = stateFixture().profile!;
  assert.equal(goalOrigin(profile, goalsFor(profile)).label, "Definida por você");
  const auto = { ...profile, ...AUTO_GOALS };
  assert.equal(goalOrigin(auto, goalsFor(auto)).label, "Automática");
  // Só a água informada não torna as metas de energia e macros manuais.
  assert.equal(auto.manualWater, 2000);
  const kidney = { ...auto, conditionTags: ["doenca_renal" as const] };
  assert.equal(goalOrigin(kidney, goalsFor(kidney)).label, "Automática");
  const careful = { ...auto, eatingDisorder: "sim" as const };
  assert.equal(goalOrigin(careful, goalsFor(careful)).label, "Automática");
  assert.equal(goalOrigin(auto, { reason: "Falta a data." }).key, "off");
  assert.equal(canAdjustGoals(profile), true);
  assert.equal(canAdjustGoals({ ...profile, eatingDisorder: "sim" }), false);
  assert.equal(canAdjustGoals({ ...profile, pregnancy: "nao_informado" }), false);
});

test("folha de metas: sem energia com calorias ocultas e o + parte da estimativa", () => {
  const profile = { ...stateFixture().profile!, ...AUTO_GOALS };
  const steppers = goalSteppers(profile);
  assert.deepEqual(
    steppers.map((s) => s.field),
    ["manualCalories", "manualWater", "manualProtein", "manualCarbs", "manualFat"],
  );
  const goals = goalsFor(profile);
  const calories = steppers[0]!;
  assert.equal(calories.auto, goals.calories);
  assert.equal(calories.config.initial % calories.config.step, 0);
  assert.ok(Math.abs(calories.config.initial - goals.calories!) <= calories.config.step / 2);
  assert.equal(steppers[1]!.auto, null);
  assert.equal(steppers[2]!.auto, goals.protein);
  const hidden = goalSteppers({ ...profile, hideCalories: true });
  assert.ok(!hidden.some((s) => s.field === "manualCalories" || s.config.unit === "kcal"));
  // Valor salvo abaixo da faixa da folha: o − não salta para o mínimo.
  const low = goalSteppers({ ...profile, manualCalories: 600 })[0]!;
  assert.equal(low.config.min, 600);
});

test("salvar metas oferece Desfazer, que devolve perfil e histórico de antes", async () => {
  let state = stateFixture();
  const original = state;
  const toasts: { message?: string; action?: ToastAction }[] = [];
  const commit = async (update: (s: AppState) => AppState, message?: string, action?: ToastAction) => {
    state = update(state);
    toasts.push({ message, action });
    return true;
  };
  assert.equal(await commitManualGoals(commit, { manualProtein: 120 }, "Metas atualizadas."), true);
  assert.equal(state.profile!.manualProtein, 120);
  assert.equal(state.goalHistory.at(-1)!.profile.manualProtein, 120);
  assert.equal(toasts[0]!.message, "Metas atualizadas.");
  assert.equal(toasts[0]!.action?.label, "Desfazer");
  toasts[0]!.action!.onAction();
  await Promise.resolve();
  assert.deepEqual(state.profile, original.profile);
  assert.deepEqual(state.goalHistory, original.goalHistory);
  assert.doesNotMatch(toasts.map((t) => t.message).join(" "), /kcal|caloria/i);
});

test("preferências: estado do agente, intervalo da água e horário de silêncio", () => {
  assert.deepEqual(agentStatus(true, false, { anthropic: false, deepseek: true, openai: true }), {
    label: "Desativado nas suas escolhas",
    tone: "neutral",
  });
  assert.deepEqual(agentStatus(true, true, { anthropic: false, deepseek: true, openai: true }), {
    label: "Pronto · DeepSeek e OpenAI",
    tone: "ok",
  });
  assert.equal(agentStatus(true, true, { anthropic: false, deepseek: true, openai: false }).label, "Pronto · DeepSeek");
  assert.equal(agentStatus(true, true, { anthropic: false, deepseek: false, openai: true }).label, "Pronto · OpenAI");
  assert.equal(agentStatus(true, true, { anthropic: true, deepseek: false, openai: false }).label, "Pronto · Claude");
  assert.equal(agentStatus(true, true, null).label, "Pronto");
  assert.deepEqual(agentStatus(false, true, null), {
    label: "Sem conexão com o servidor do agente",
    tone: "attention",
  });
  assert.equal(fmtInterval(120), "A cada 2 h");
  assert.equal(fmtInterval(135), "A cada 2 h 15 min");
  assert.equal(fmtInterval(45), "A cada 45 min");
  assert.equal(fmtInterval(60), "A cada 1 h");
  assert.equal(fmtInterval(480), "A cada 8 h");
  assert.equal(quietLabel({ quietStart: "22:00", quietEnd: "07:00" }), "22:00 às 07:00");
});

test("withProfilePatch: versão do consentimento, rascunho junto e histórico de metas intacto", () => {
  const state = { ...stateFixture(), draft: { name: "Rascunho", hideCalories: false } };
  const before = JSON.stringify(state);
  const consent = withProfilePatch(
    { ...state, profile: { ...state.profile!, aiConsentVersion: 0 } },
    { consentAi: true },
  );
  assert.equal(consent.profile!.consentAi, true);
  assert.equal(consent.profile!.aiConsentVersion, AI_CONSENT_VERSION);
  assert.equal(consent.draft!.aiConsentVersion, AI_CONSENT_VERSION);
  assert.equal(consent.goalHistory, state.goalHistory);
  const hidden = withProfilePatch(state, { hideCalories: true });
  assert.equal(hidden.profile!.hideCalories, true);
  assert.deepEqual(hidden.draft, { name: "Rascunho", hideCalories: true });
  const quiet = withProfilePatch(state, { quietStart: "23:00", hydrationInterval: 135 });
  assert.deepEqual(
    [quiet.profile!.quietStart, quiet.profile!.quietEnd, quiet.profile!.hydrationInterval],
    ["23:00", "07:00", 135],
  );
  assert.equal(withProfilePatch({ ...state, draft: null }, { remindersEnabled: true }).draft, null);
  assert.equal(JSON.stringify(state), before);
  assert.throws(() => withProfilePatch(state, { quietStart: "25:00" }));
  assert.throws(() => withProfilePatch({ ...state, profile: null }, { hideCalories: true }), /anamnese/);
});

test("bodyNumbers: oculto vence calmo; calmo por perfil sensível ou idade; completo no resto", () => {
  const T = "2026-09-28";
  const profile = stateFixture().profile!;
  const cases: [Partial<typeof profile>, string][] = [
    [{}, "full"],
    [{ eatingDisorder: "sim" }, "calm"],
    [{ birthDate: "2012-01-01" }, "calm"],
    [{ hideBodyNumbers: true }, "hidden"],
    [{ hideBodyNumbers: true, pregnancy: "gestacao" }, "hidden"],
  ];
  for (const [over, level] of cases) assert.equal(bodyNumbers({ ...profile, ...over }, T), level, JSON.stringify(over));
});

test("withProfilePatch: ocultar números do corpo vai ao perfil e ao rascunho, sem mexer nas metas", () => {
  const state = { ...stateFixture(), draft: { name: "Rascunho" } };
  const hidden = withProfilePatch(state, { hideBodyNumbers: true });
  assert.equal(hidden.profile!.hideBodyNumbers, true);
  assert.equal(hidden.draft!.hideBodyNumbers, true);
  assert.equal(hidden.goalHistory, state.goalHistory);
  assert.equal(withProfilePatch(hidden, { hideBodyNumbers: false }).profile!.hideBodyNumbers, false);
});

test("heroFacts: idade e altura; com números do corpo ocultos, só a idade", () => {
  const profile = stateFixture().profile!;
  const T = "2026-09-24";
  assert.equal(heroFacts(profile, T), "34 anos · 165 cm");
  assert.equal(heroFacts({ ...profile, hideBodyNumbers: true }, T), "34 anos");
});
