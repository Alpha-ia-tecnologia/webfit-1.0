import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCKING_CONDITION_TAGS } from "../src/lib/conditions";
import { GOAL_RULES, goalBlockers, goalsFor, needsIndividualCare } from "../src/lib/domain";
import { goalReasonAction } from "../src/lib/goal-reason";
import { profileFixture } from "./fixtures";
import type { Profile } from "../src/types";

const TODAY = "2026-12-12";
/** Sem metas digitadas: vale o que o app calcula pela anamnese. */
const profile = (patch: Partial<Profile> = {}): Profile => ({
  ...profileFixture(),
  goal: "perder",
  manualCalories: null,
  manualProtein: null,
  manualCarbs: null,
  manualFat: null,
  ...patch,
});
const goals = (patch: Partial<Profile> = {}) => goalsFor(profile(patch), TODAY);

test("a meta sai sempre da anamnese, seja qual for a resposta, menos com transtorno alimentar declarado", () => {
  const options = {
    sex: ["feminino", "masculino", "nao_informado"],
    pregnancy: ["nao", "gestacao", "amamentacao", "nao_informado"],
    eatingDisorder: ["nao", "nao_informado"],
    birthDate: ["1990-01-01", "2012-01-01"],
    conditionTags: [["nenhuma"], [], ...BLOCKING_CONDITION_TAGS.map((tag) => [tag])],
    weightLossPen: ["nao", "sim"],
    goal: ["perder", "manter", "ganhar", "organizar"],
  };
  for (const sex of options.sex)
    for (const pregnancy of options.pregnancy)
      for (const eatingDisorder of options.eatingDisorder)
        for (const birthDate of options.birthDate)
          for (const conditionTags of options.conditionTags)
            for (const weightLossPen of options.weightLossPen)
              for (const goal of options.goal) {
                const patch = { sex, pregnancy, eatingDisorder, birthDate, conditionTags, weightLossPen, goal } as Partial<Profile>;
                const result = goals({ ...patch, conditions: "" });
                const where = JSON.stringify(patch);
                for (const key of ["calories", "protein", "carbs", "fat"] as const)
                  assert.ok(Number.isFinite(result[key]) && result[key]! > 0, `${key} ${where}`);
                assert.equal(result.reason, null, where);
                const isUncut = pregnancy === "gestacao" || pregnancy === "amamentacao" || eatingDisorder !== "nao" || birthDate !== "1990-01-01" || conditionTags.includes("cancer_tratamento");
                if (isUncut) assert.ok(result.calories! >= result.expenditure!, where);
                const deficit = result.expenditure! - result.calories!;
                if (needsIndividualCare(profile(patch), TODAY) && conditionTags[0] !== "nenhuma" && !isUncut)
                  assert.ok(deficit <= GOAL_RULES.gentle.penMax, where);
              }
});

test("condição que pede acompanhamento: corte leve; com caneta, um pouco maior, mas sempre menor que o comum", () => {
  const common = goals();
  const gentle = goals({ conditionTags: ["insuficiencia_cardiaca"] });
  const pen = goals({ conditionTags: ["insuficiencia_cardiaca"], weightLossPen: "sim" });
  assert.ok(gentle.calories! < gentle.expenditure!);
  assert.ok(gentle.calories! > common.calories!);
  assert.ok(pen.calories! < gentle.calories!);
  assert.ok(pen.protein! > gentle.protein!);
  assert.match(gentle.note!, /mais leve por causa das suas respostas de saúde/);
});

test("doença renal, marcada ou escrita: a proteína cai mesmo com caneta", () => {
  for (const patch of [
    { conditionTags: ["doenca_renal"] },
    { conditionTags: ["outra"], conditions: "Problema nos rins" },
    { conditionTags: [], conditions: "insuficiência renal" },
  ] as Partial<Profile>[]) {
    const result = goals({ ...patch, weightLossPen: "sim" });
    assert.equal(result.protein, Math.round(GOAL_RULES.proteinPerKg.rins * profile().weight), JSON.stringify(patch));
  }
});

test("gestação e amamentação somam energia ao gasto; sem resposta, só não há corte", () => {
  assert.equal(goals({ pregnancy: "gestacao" }).calories! - goals().expenditure!, GOAL_RULES.extraKcal.gestacao);
  assert.equal(goals({ pregnancy: "amamentacao" }).calories! - goals().expenditure!, GOAL_RULES.extraKcal.amamentacao);
  assert.equal(goals({ pregnancy: "nao_informado", sex: "feminino" }).calories, goals({ sex: "feminino" }).expenditure);
  // A pergunta não muda nada para o sexo masculino.
  assert.equal(
    goals({ pregnancy: "nao_informado", sex: "masculino" }).calories,
    goals({ sex: "masculino" }).calories,
  );
});

test("resposta que falta entra só na explicação da meta, com o nome da pergunta", () => {
  const result = goals({ sex: "nao_informado" });
  assert.match(result.note!, /Para uma conta mais exata, responda “Sexo biológico”\.$/);
  const average = (goals({ sex: "feminino" }).basal! + goals({ sex: "masculino" }).basal!) / 2;
  assert.ok(Math.abs(result.basal! - average) <= 1);
  assert.equal(goals().note!.includes("responda"), false);
});

test("transtorno alimentar declarado: meta que cobre o gasto, nunca com corte, e um cuidado sem o nome da resposta", () => {
  for (const patch of [{ goal: "perder" }, { goal: "manter" }, { goal: "perder", weightLossPen: "sim", weightLossPenDose: "5 mg" }] as const) {
    const result = goals({ eatingDisorder: "sim", ...patch });
    assert.equal(result.calories, result.expenditure, JSON.stringify(patch));
    assert.equal(result.strategy, "manutencao");
    assert.ok(result.protein && result.carbs && result.fat);
    assert.equal(result.reason, null);
    assert.match(result.careNotes[0]!, /^Sem corte: a meta cobre todo o seu gasto/);
    assert.doesNotMatch([...result.careNotes, result.note].join(" "), /transtorno|alimentar|déficit/i);
  }
  // Quem quer ganhar peso recebe energia a mais, nunca a menos.
  const gain = goals({ eatingDisorder: "sim", goal: "ganhar" });
  assert.equal(gain.calories, gain.expenditure! + 300);
});

test("transtorno alimentar declarado: meta digitada abaixo do piso não vale; a de um profissional, sim", () => {
  const auto = goals({ eatingDisorder: "sim" });
  const low = goals({ eatingDisorder: "sim", manualCalories: 800 });
  assert.equal(low.calories, auto.calories);
  assert.equal(low.strategy, "manutencao");
  assert.match(low.note!, /abaixo do mínimo seguro/);
  const followed = goals({ eatingDisorder: "sim", manualCalories: 2400 });
  assert.deepEqual([followed.calories, followed.strategy], [2400, "manual"]);
  // Sem essa resposta, a meta digitada continua valendo.
  assert.equal(goals({ manualCalories: 1000 }).calories, 1000);
});

test("rascunho sem data de nascimento espera por ela", () => {
  const result = goals({ birthDate: "" });
  assert.equal(result.calories, null);
  assert.match(result.reason!, /data de nascimento/);
  assert.equal(goalReasonAction(result), "Ver minhas respostas");
  assert.equal(goalReasonAction(goals()), null);
});

test("meta informada pela pessoa prevalece e não cobra resposta", () => {
  const result = goals({ sex: "nao_informado", manualCalories: 1800 });
  assert.equal(result.calories, 1800);
  assert.equal(result.note, null);
});

test("as respostas que pedem cautela continuam marcadas", () => {
  assert.deepEqual(goalBlockers(profile(), TODAY), []);
  assert.deepEqual(goalBlockers(profile({ conditionTags: ["doenca_renal"], sex: "nao_informado" }), TODAY), [
    { key: "sex", kind: "missing" },
    { key: "conditions", kind: "care" },
  ]);
});
