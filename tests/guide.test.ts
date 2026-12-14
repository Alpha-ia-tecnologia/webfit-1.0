import assert from "node:assert/strict";
import { test } from "node:test";
import { guideTalk, letterDelay, menuText, peekTalk, reactionTo, TALK_TIMING, todayInsight } from "../src/lib/guide";
import { localDate, shiftDate } from "../src/lib/domain";
import { defaultMealCategory } from "../src/lib/meals";
import { penEffect, penEffectText } from "../src/lib/pen-effect";
import { partLabel, partLine, planEnergy } from "../src/lib/plan-energy";
import type { AppState, DiaryEntry } from "../src/types";
import { profileFixture, stateFixture } from "./fixtures";
import { DIET_PLAN_V2 } from "./structured-fixtures";

const DAY = localDate();
const at = (time: string) => new Date(`${DAY}T${time}:00`);
const entry = (patch: Partial<DiaryEntry>): DiaryEntry =>
  ({
    id: "e1",
    userId: "u1",
    date: DAY,
    time: "12:40",
    type: "refeicao",
    title: "Almoço",
    categoryTag: "Almoço",
    description: "",
    createdAt: `${DAY}T12:40:00Z`,
    updatedAt: `${DAY}T12:40:00Z`,
    ...patch,
  }) as DiaryEntry;
function state(profile: Record<string, unknown> = {}, diary: DiaryEntry[] = []): AppState {
  const base = stateFixture();
  const full = { ...base.profile!, manualWater: 2000, manualCalories: 1800, manualProtein: 110, ...profile };
  return { ...base, habits: [], diary, goalHistory: [{ date: DAY, profile: full }], profile: full };
}
const talk = (s: AppState, time: string, menu: { category: string; foods: string[] } | null = null) =>
  guideTalk({
    insight: todayInsight(s, at(time)),
    profile: s.profile!,
    time,
    isBlank: !s.diary.some((e) => e.date === DAY),
    firstName: "Ana",
    mealCategory: defaultMealCategory(time, s.profile!),
    menu,
  });
const LUNCH = { category: "Almoço", foods: ["Arroz branco cozido", "Feijão carioca", "Peito de frango grelhado"] };

test("cardápio falado: nomes curtos, sem repetir, e o que passa de quatro vira conta", () => {
  assert.equal(menuText(["Ovo mexido"]), "ovo");
  assert.equal(menuText(LUNCH.foods), "arroz branco, feijão e peito de frango");
  assert.equal(menuText(["Pão", "Ovo", "Café", "Mamão", "Aveia"]), "pão, ovo, café e mais 2");
});

test("dia em branco: o cumprimento já traz a refeição do plano e anota num toque", () => {
  const morning = talk(state(), "07:10", { category: "Café da manhã", foods: ["Pão francês", "Ovo cozido"] });
  assert.equal(morning.text, "Bom dia, Ana. Café da manhã: pão e ovo.");
  assert.deepEqual(morning.replies.map((r) => r.kind), ["eat"]);
  // Sem plano, só o cumprimento e o registro da refeição da hora.
  const plain = talk(state(), "07:10");
  assert.equal(plain.text, "Bom dia, Ana.");
  assert.equal(plain.replies[0]!.label, "Registrar café da manhã");
});

test("refeição na hora: pergunta com o cardápio; outra refeição do plano não entra na frase", () => {
  const s = state({}, [entry({ type: "agua", time: "12:00", amountMl: 1500, title: "Água", categoryTag: undefined })]);
  const lunch = talk(s, "12:50", LUNCH);
  assert.equal(lunch.text, "Como foi o seu almoço? No plano: arroz branco, feijão e peito de frango.");
  assert.deepEqual(lunch.replies.map((r) => r.label), ["Comi isso", "Outra coisa"]);
  assert.equal(talk(s, "12:50", { ...LUNCH, category: "Jantar" }).text, "Como foi o seu almoço?");
});

test("a fala muda de chave com o assunto, não com o minuto", () => {
  const s = state({}, [entry({ type: "agua", time: "12:00", amountMl: 1500, title: "Água", categoryTag: undefined })]);
  assert.equal(talk(s, "12:50", LUNCH).key, talk(s, "13:20", LUNCH).key);
  assert.notEqual(talk(s, "12:50", LUNCH).key, talk(s, "20:00").key);
});

test("comentário do registro: o que entrou e quanto falta; antigo ou de outro dia, nada", () => {
  const water = entry({ type: "agua", amountMl: 250 });
  assert.equal(reactionTo(state({}, [water]), water, at("12:41"))!.text, "Mais 250 ml. Faltam 1.750 ml.");
  const full = entry({ type: "agua", amountMl: 2000 });
  assert.match(reactionTo(state({}, [full]), full, at("12:41"))!.text, /completa/);
  assert.equal(reactionTo(state({}, [water]), water, at("15:00")), null);
  const old = entry({ type: "agua", amountMl: 250, date: shiftDate(DAY, -1) });
  assert.equal(reactionTo(state({}, [old]), old, at("12:41")), null);
});

test("gestação, transtorno alimentar e restrição de líquidos não ouvem números", () => {
  const water = entry({ type: "agua", amountMl: 250 });
  const meal = entry({ protein: 30 } as Partial<DiaryEntry>);
  for (const profile of [{ pregnancy: "gestacao" }, { eatingDisorder: "sim" }]) {
    assert.doesNotMatch(reactionTo(state(profile, [water]), water, at("12:41"))!.text, /\d/);
    assert.doesNotMatch(reactionTo(state(profile, [meal]), meal, at("12:41"))!.text, /\d/);
  }
  assert.equal(reactionTo(state({ fluidRestriction: "sim" }, [water]), water, at("12:41"))!.text, "Água anotada.");
});

test("fora do Hoje, o balão só sai com um passo na hora", () => {
  const s = state({}, [entry({ type: "agua", time: "12:00", amountMl: 1900, title: "Água", categoryTag: undefined })]);
  assert.equal(peekTalk(s, at("12:50"))?.text, "Como foi o seu almoço?");
  const fed = { ...s, diary: [...s.diary, entry({ id: "e2" })] };
  assert.equal(peekTalk(fed, at("12:50")), null);
});

test("digitar uma frase longa não passa do teto", () => {
  assert.ok(letterDelay(300) * 300 <= TALK_TIMING.maxTypingMs + 0.001);
  assert.equal(letterDelay(10), TALK_TIMING.letterMs);
});

test("barra do dia: cada refeição com sua parte, a meta e o gasto só quando é maior", () => {
  const plan = { ...DIET_PLAN_V2, refeicoes: DIET_PLAN_V2.refeicoes.filter((meal) => planEnergy({ ...DIET_PLAN_V2, refeicoes: [meal] }, { calories: 1650, expenditure: null })) };
  assert.ok(plan.refeicoes.length >= 2);
  const energy = planEnergy(plan, { calories: 1650, expenditure: 2100 })!;
  assert.equal(energy.parts.length, plan.refeicoes.length);
  assert.equal(energy.total, energy.parts.reduce((sum, part) => sum + part.calories, 0));
  assert.equal(energy.scale, 2100);
  assert.match(partLabel(energy.parts[0]!), /: \d+ kcal, \d+ g de proteína$/);
  assert.doesNotMatch(partLine(energy.parts[0]!), /kcal/);
  assert.equal(planEnergy(plan, { calories: 2400, expenditure: 2100 })!.spent, null);
  assert.equal(planEnergy(plan, { calories: null, expenditure: 2100 }), null);
  // Uma refeição sem conta confiável esconde a barra inteira.
  const unknown = { ...plan, refeicoes: plan.refeicoes.map((m, i) => (i ? m : { ...m, itens: [{ ...m.itens[0]!, alimento: "Xyz desconhecido" }] })) };
  assert.equal(planEnergy(unknown, { calories: 1650, expenditure: 2100 }), null);
});

test("caneta: menos calorias e mais proteína; sem caneta ou com meta manual, nada", () => {
  const profile = {
    ...profileFixture(),
    goal: "perder" as const,
    weight: 92,
    height: 170,
    manualCalories: null,
    manualProtein: null,
    manualCarbs: null,
    manualFat: null,
    weightLossPen: "sim" as const,
  };
  const effect = penEffect(profile, DAY)!;
  assert.ok(effect.calories < 0 && effect.protein > 0, JSON.stringify(effect));
  assert.match(penEffectText(effect, false)!, /^Com a caneta: menos \d+ kcal e mais \d+ g de proteína$/);
  assert.doesNotMatch(penEffectText(effect, true)!, /kcal/);
  assert.equal(penEffect({ ...profile, weightLossPen: "nao" }, DAY), null);
  assert.equal(penEffect({ ...profile, manualCalories: 1500, manualProtein: 100 }, DAY), null);
});
