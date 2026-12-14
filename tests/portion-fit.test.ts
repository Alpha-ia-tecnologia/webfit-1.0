import assert from "node:assert/strict";
import { test } from "node:test";
import type { DietItem, DietPlanV2 } from "../src/lib/diet-plan";
import { caloriePlan, macroPlan } from "../src/lib/goal-rules";
import { equivalentPortion, fitPortions, planTotals } from "../src/lib/portion-fit";
import { portionTargets } from "../server/graph/prepare";
import { profileFixture } from "./fixtures";

const item = (alimento: string, medidaCaseira: string, gramas: number | null): DietItem => ({
  alimento,
  medidaCaseira,
  gramas,
  trocas: [],
});
const plan: DietPlanV2 = {
  resumo: { destaques: ["Dia simples."] },
  dicas: [],
  perguntas: [],
  refeicoes: [
    {
      slot: "cafe_da_manha",
      horario: "07:00",
      itens: [item("ovos mexidos", "2 unidades", 100), item("pão francês", "1 unidade", 50), item("mamão papaia", "½ unidade", 150)],
    },
    {
      slot: "almoco",
      horario: "12:00",
      itens: [
        item("arroz branco cozido", "4 colheres", 100),
        item("feijão carioca cozido", "1 concha", 100),
        item("peito de frango grelhado", "1 filé", 100),
        item("alface", "3 folhas", 30),
      ],
    },
    { slot: "lanche_da_tarde", horario: "16:00", itens: [item("iogurte natural", "1 pote", 170), item("banana prata", "1 unidade", 70)] },
    {
      slot: "jantar",
      horario: "19:30",
      itens: [item("batata doce cozida", "3 colheres", 90), item("tilápia grelhada", "1 filé", 100), item("brócolis cozido", "3 colheres", 75)],
    },
  ],
};
const gramsOf = (p: DietPlanV2, name: string) =>
  p.refeicoes.flatMap((m) => m.itens).find((i) => i.alimento === name)!.gramas!;

test("porções: o dia fecha perto da meta de calorias e de proteína, e o plano original não muda", () => {
  const copy = structuredClone(plan);
  for (const targets of [
    { calories: 1645, protein: 126 },
    { calories: 1780, protein: 115 },
    { calories: 1250, protein: 95 },
  ]) {
    const totals = planTotals(fitPortions(plan, targets))!;
    assert.ok(Math.abs(totals.calories - targets.calories) <= targets.calories * 0.05, JSON.stringify(totals));
    assert.ok(totals.protein >= targets.protein * 0.92, JSON.stringify(totals));
  }
  assert.deepEqual(plan, copy);
});

test("porções: verduras e frutas ficam; a medida caseira acompanha as gramas; ovo só inteiro", () => {
  const fitted = fitPortions(plan, { calories: 1645, protein: 126 });
  assert.equal(gramsOf(fitted, "alface"), 30);
  assert.equal(gramsOf(fitted, "banana prata"), 70);
  const rice = fitted.refeicoes[1].itens[0];
  assert.equal(rice.medidaCaseira, `${rice.gramas! / 25} colheres de sopa`);
  assert.equal(gramsOf(fitted, "ovos mexidos") % 50, 0);
  assert.ok(gramsOf(fitted, "ovos mexidos") <= 150);
});

test("caneta: mesma pessoa, menos calorias e mais proteína na meta e no prato", () => {
  const base = { ...profileFixture(), goal: "perder" as const, weight: 92, height: 170, manualCalories: null, manualProtein: null, manualCarbs: null, manualFat: null };
  const dayFor = (weightLossPen: "sim" | "nao") => {
    const profile = { ...base, weightLossPen };
    const { calories } = caloriePlan(profile, 2500);
    const { protein } = macroPlan(profile, calories);
    return { targets: { calories: calories!, protein: protein! }, totals: planTotals(fitPortions(plan, { calories: calories!, protein: protein! }))! };
  };
  const pen = dayFor("sim");
  const none = dayFor("nao");
  assert.ok(pen.targets.calories < none.targets.calories);
  assert.ok(pen.targets.protein > none.targets.protein);
  assert.ok(pen.totals.calories < none.totals.calories);
  assert.ok(pen.totals.protein >= none.totals.protein);
});

test("porções: sem metas, sem gramas ou com poucos alimentos na tabela, o mesmo plano", () => {
  assert.equal(fitPortions(plan, null), plan);
  const bare = { ...plan, refeicoes: plan.refeicoes.map((m) => ({ ...m, itens: m.itens.map((i) => ({ ...i, gramas: null })) })) };
  assert.equal(fitPortions(bare, { calories: 1800, protein: 120 }), bare);
  assert.equal(planTotals(bare), null);
  const unknown = { ...plan, refeicoes: [{ ...plan.refeicoes[0], itens: [item("xyzabc", "1", 100), item("qwerty", "1", 100)] }] };
  assert.equal(fitPortions(unknown, { calories: 1800, protein: 120 }), unknown);
});

test("troca do dia vale o mesmo: calorias entre cereais, proteína entre carnes e ovos", () => {
  const rice = item("arroz branco cozido", "4 colheres de sopa", 100);
  assert.deepEqual(equivalentPortion(rice, "batata doce cozida"), { gramas: 180, medidaCaseira: "6 colheres de sopa" });
  assert.deepEqual(equivalentPortion(item("peito de frango grelhado", "1 filé", 100), "ovo cozido"), { gramas: 150, medidaCaseira: "3 unidades" });
  assert.equal(equivalentPortion({ ...rice, gramas: null }, "batata doce cozida"), null);
  assert.equal(equivalentPortion(rice, "alface"), null);
});

test("metas para a dieta: sem o ajuste que vale só hoje; null quando o app não deu metas", () => {
  assert.deepEqual(portionTargets({ goals: { calories: 1500, protein: 130, adjustment: -150, proteinBoost: 10 } }), {
    calories: 1650,
    protein: 120,
  });
  assert.equal(portionTargets({ goals: { calories: null, protein: null } }), null);
  assert.equal(portionTargets({}), null);
});
