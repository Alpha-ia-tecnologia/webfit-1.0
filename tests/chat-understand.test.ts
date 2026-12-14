import { test } from "node:test";
import assert from "node:assert/strict";
import { withAiReply } from "../src/lib/chat-understand";
import { chatSchema, stateSchema, type ChatMessage } from "../src/types";
import { PROFILE_ANALYSIS_REQUEST } from "../src/lib/agent-presentation";
import { chatReminders, isMealTold } from "../src/lib/chat-reminders";
import { notificationsFor } from "../src/lib/domain";
import { planReminders } from "../src/lib/reminder-plan";
import { reminderCenter } from "../src/lib/reminder-center";
import { at, stateFixture, talk, TODAY } from "./chat-fixtures";

const mealOf = (message: ChatMessage | undefined) => {
  const ask = message?.turn?.ask;
  assert.ok(ask?.kind === "refeicao", "esperava a pergunta de uma refeição");
  return ask;
};
const texts = (replies: readonly ChatMessage[]) => replies.map((m) => m.text);

test("o exemplo aprovado: água anotada na hora, refeição esperando, e o registro com a hora em que foi contado", () => {
  const { state, turns } = talk([
    ["12:31", "Comi dois ovos mexidos e bebi 400 ml."],
    ["15:50", "Pode anotar"],
  ]);
  const [first, second] = turns;
  assert.equal(first!.needsAi, false);
  assert.deepEqual(texts(first!.replies), ["Anotei 400 ml de água.", "Ovos mexidos no almoço?"]);
  assert.equal(first!.replies[0]!.turn?.records?.[0]?.label, "400 ml");
  assert.deepEqual(first!.state.diary.map((e) => [e.type, e.amountMl, e.time]), [["agua", 400, "12:31"]]);
  assert.equal(mealOf(first!.replies[1]).status, "open");

  assert.deepEqual(texts(second!.replies), ["Anotado."]);
  const meal = state.diary.find((e) => e.type === "refeicao")!;
  assert.deepEqual([meal.categoryTag, meal.date, meal.time, meal.items?.[0]?.grams], ["Almoço", TODAY, "12:31", 100]);
  assert.ok(stateSchema.safeParse(state).success);
});

test("pergunta de verdade vai para o agente; sem ele, o texto volta para a pessoa e nada muda", () => {
  const online = talk([["15:53", "O que eu janto hoje?"]]);
  assert.deepEqual([online.last.isLocal, online.last.needsAi, online.last.replies.length], [false, true, 0]);
  assert.equal(online.state.messages.length, 1);

  const offline = talk([["15:53", "O que eu janto hoje?"]], { canAskAi: false });
  assert.equal(offline.last.isLocal, false);
  assert.equal(offline.state.messages.length, 0);

  const both = talk([["14:00", "Comi dois ovos. O que eu janto?"]], { canAskAi: false });
  assert.deepEqual(texts(both.last.replies), ["Ovos no lanche da tarde?", "O resto eu respondo quando o agente estiver disponível."]);
});

test("os pedidos prontos do app e textos longos seguem inteiros para o agente", () => {
  for (const text of [PROFILE_ANALYSIS_REQUEST, `Comi dois ovos. ${"Conte mais sobre isso. ".repeat(30)}`]) {
    const { last } = talk([["10:00", text]]);
    assert.deepEqual([last.isLocal, last.needsAi], [false, true]);
  }
});

test("correções por escrito: a pergunta antiga fecha e a corrigida espera", () => {
  const { turns } = talk([
    ["12:00", "comi pão"],
    ["12:01", "foram 2 pães"],
    ["12:02", "e um café"],
    ["12:03", "sem o café"],
    ["12:04", "foi no café da manhã"],
  ]);
  const grams = turns.map(({ replies }) => mealOf(replies[0]).items.map((i) => `${i.food.id} ${i.grams}`));
  assert.deepEqual(grams, [["taco-53 50"], ["taco-53 100"], ["taco-53 100", "taco-471 50"], ["taco-53 100"], ["taco-53 100"]]);
  assert.deepEqual([mealOf(turns[4]!.replies[0]).category, mealOf(turns[4]!.replies[0]).time], ["Café da manhã", "08:00"]);
  const open = turns[4]!.state.messages.filter((m) => m.turn?.ask?.status === "open");
  assert.equal(open.length, 1);
  assert.equal(turns[4]!.state.diary.length, 0);

  const swap = talk([["12:38", "comi 3 ovos e arroz"], ["12:39", "não comi ovos, era frango"]]);
  assert.deepEqual(mealOf(swap.last.replies[0]).items.map((i) => i.food.id), ["taco-3", "taco-408"]);
});

test("duas refeições, duas perguntas; corrigir uma não perde a outra, e um sim vale para as duas", () => {
  const { state, turns } = talk([
    ["21:10", "almocei arroz, feijão e frango e jantei sopa"],
    ["21:11", "tira o feijão"],
    ["21:12", "foram 3 conchas"],
    ["21:13", "isso"],
  ]);
  assert.deepEqual(turns[0]!.replies.map((m) => mealOf(m).category), ["Almoço", "Jantar"]);
  assert.deepEqual(state.diary.map((e) => [e.categoryTag, e.time, e.items?.length, e.items?.[0]?.grams]), [
    ["Jantar", "19:00", 1, 390],
    ["Almoço", "12:00", 2, 100],
  ].sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
});

test("não é isso: nada entra no Diário; um relato novo depois da pergunta não vira correção", () => {
  const no = talk([["12:00", "almocei arroz"], ["12:01", "não"]]);
  assert.equal(no.state.diary.length, 0);
  assert.equal(no.state.messages[1]!.turn?.ask?.status, "dropped");

  const more = talk([["12:00", "almocei arroz"], ["16:00", "comi uma banana"]]);
  assert.equal(more.state.messages.filter((m) => m.turn?.ask?.status === "open").length, 2);
});

test("um 'sim' depois de o agente falar de outra coisa é com o agente", () => {
  const { state, uid } = talk([["12:00", "almocei arroz"], ["12:05", "o que eu janto?"]]);
  const asked = state.messages[state.messages.length - 1]!;
  const answered = withAiReply(state, asked.id, { id: "ia", sender: "ai", text: "Que tal uma sopa?", timestamp: at("12:06").toISOString() });
  const next = talk([["12:07", "sim"]], { state: answered });
  assert.deepEqual([next.last.isLocal, next.last.needsAi], [false, true]);
  assert.equal(next.state.diary.length, 0);
  assert.ok(uid());
});

test("a resposta do agente entra depois do que o app já respondeu àquela mensagem", () => {
  const { state } = talk([["14:00", "Comi dois ovos. O que eu janto?"], ["14:01", "bebi 200 ml"]]);
  const next = withAiReply(state, state.messages[0]!.id, { id: "ia", sender: "ai", text: "Sopa.", timestamp: at("14:02").toISOString() });
  assert.deepEqual(next.messages.map((m) => m.text), ["Comi dois ovos. O que eu janto?", "Ovos no lanche da tarde?", "Sopa.", "bebi 200 ml", "Anotei 200 ml de água."]);
});

test("água: sem volume pergunta, volume fora do comum confere, ontem fica em ontem", () => {
  const asked = talk([["09:00", "bebi água"], ["09:01", "300 ml"]]);
  assert.deepEqual(asked.turns[0]!.replies[0]!.turn?.replies, ["200 ml", "300 ml", "500 ml"]);
  assert.equal(asked.state.diary[0]!.amountMl, 300);

  const big = talk([["09:00", "bebi 5 litros de água"], ["09:01", "foram 500 ml"]]);
  assert.equal(big.turns[0]!.state.diary.length, 0);
  assert.deepEqual(big.state.diary.map((e) => e.amountMl), [500]);

  assert.equal(talk([["09:00", "ontem bebi 2 litros"]]).state.diary[0]!.date, "2026-12-12");
  // Na refeição sem volume, o app não inventa: pergunta junto.
  const meal = talk([["12:30", "almoço: arroz e água"], ["12:31", "250"]]);
  assert.deepEqual(texts(meal.turns[0]!.replies), ["Arroz no almoço?", "E a água, quantos ml?"]);
  assert.equal(meal.state.diary[0]!.amountMl, 250);
});

test("restrição de líquidos: anota o que a pessoa contou, sem dizer quanto falta nem criar lembrete de água", () => {
  const state = stateFixture({ fluidRestriction: "sim" });
  const { turns } = talk([["09:00", "bebi 300 ml"], ["09:01", "quanto falta de água?"], ["09:02", "me lembra da água às 17h"]], { state });
  assert.equal(turns[0]!.replies[0]!.turn?.gauge, undefined);
  assert.deepEqual(texts(turns[1]!.replies), ["Hoje você registrou 300 ml de água."]);
  assert.equal(turns[2]!.replies[0]!.turn?.records, undefined);
});

test("peso e gosto esperam o sim; 'sim' não responde se é gosto ou alergia", () => {
  const weight = talk([["09:00", "pesei 81,4 kg"], ["09:01", "foi 81,2"], ["09:02", "pode anotar"]]);
  assert.equal(weight.turns[0]!.state.measurements.length, 0);
  assert.deepEqual(weight.state.measurements.map((m) => m.weight), [81.2]);

  const taste = talk([["09:00", "Não gosto de atum"], ["09:01", "sim"], ["09:02", "é só gosto"]]);
  assert.deepEqual(taste.turns[1]!.replies[0]!.turn?.replies, ["É só gosto", "É alergia"]);
  assert.match(taste.state.profile!.avoidedFoods, /Atum/);

  const allergy = talk([["09:00", "Não gosto de atum"], ["09:01", "é alergia"]]);
  assert.equal(allergy.last.replies[0]!.turn?.go, "alergias");
  assert.doesNotMatch(allergy.state.profile!.avoidedFoods, /Atum/);
  // Comida que a tabela não conhece ou assunto que não é comida fica com o agente.
  assert.equal(talk([["09:00", "não gosto de academia"]]).last.needsAi, true);
});

test("o que a conversa não faz: urgência, dose, metas e alergia apontam o caminho e não gastam IA", () => {
  const go = (text: string) => {
    const { last } = talk([["10:00", text]]);
    assert.equal(last.needsAi, false, text);
    return last.replies[0]!.turn?.go;
  };
  assert.equal(go("estou com dor no peito"), "samu");
  assert.equal(go("não quero mais viver"), "cvv");
  assert.equal(go("Muda a dose do meu remédio"), undefined);
  assert.equal(go("quero mudar minha meta de água"), "metas");
  assert.equal(go("sou alérgica a camarão"), "alergias");
  assert.equal(go("apliquei a caneta"), "aplicacao");
});

test("lembrete: de uma vez por padrão, combinado quando é todo dia, hora perguntada e silêncio respeitado", () => {
  const once = talk([["14:00", "Me lembra da água às 17h"]]);
  const record = once.last.replies[0]!.turn!.records![0]!;
  assert.deepEqual([record.kind, record.label, record.date, record.time], ["lembrete", "Água", TODAY, "17:00"]);

  const daily = talk([["14:00", "todo dia me lembra de alongar às 7h"]]);
  assert.deepEqual(daily.state.habits.map((h) => [h.title, h.timeOfDay]), [["Alongar", "07:00"]]);

  const asked = talk([["14:00", "me lembra de beber água"], ["14:01", "Às 17h"]]);
  assert.deepEqual(asked.turns[0]!.replies[0]!.turn?.replies, ["Às 15h", "Às 17h", "Às 20h"]);
  assert.equal(asked.last.replies[0]!.turn?.records?.[0]?.time, "17:00");

  const quiet = talk([["14:00", "me lembra de beber água às 23h"]]);
  assert.equal(quiet.last.replies[0]!.turn?.records, undefined);
  assert.equal(quiet.last.replies[0]!.turn?.expects?.kind, "lembrete");

  for (const text of ["me lembra de tomar o remédio às 8h", "me lembra de fazer jejum às 8h"])
    assert.equal(talk([["07:30", text]]).last.replies[0]!.turn?.records, undefined, text);
  const off = talk([["14:00", "Me lembra da água às 17h"]], { state: stateFixture({ remindersEnabled: false }) });
  assert.equal(off.last.replies[0]!.turn?.go, "lembretes");
});

test("perfil em cuidado não recebe convite a se pesar nem números de proteína", () => {
  const state = stateFixture({ eatingDisorder: "sim" });
  assert.equal(talk([["07:30", "me lembra de me pesar às 8h"]], { state }).last.replies[0]!.turn?.records, undefined);
  assert.equal(talk([["07:30", "quanto falta de proteína?"]], { state }).last.needsAi, true);
});

test("repetir: o prato vem do Diário e espera o sim", () => {
  const yesterday = talk([["12:30", "almocei arroz e frango"], ["12:31", "sim"]], { date: "2026-12-12" });
  const { state, last } = talk([["12:30", "o mesmo almoço de ontem"]], { state: yesterday.state });
  assert.deepEqual(mealOf(last.replies[0]).items.map((i) => i.food.id), ["taco-3", "taco-408"]);
  assert.equal(mealOf(last.replies[0]).date, TODAY);
  assert.equal(state.diary.length, 1);
  assert.equal(talk([["12:30", "o mesmo almoço de ontem"]]).last.replies[0]!.turn?.expects?.kind, "refeicao");
});

test("'desfaz' tira o último registro da conversa, uma vez só", () => {
  const { state, turns } = talk([["09:00", "bebi 300 ml"], ["09:01", "bebi 200 ml"], ["09:02", "desfaz"], ["09:03", "desfaz"], ["09:04", "desfaz"]]);
  assert.deepEqual(turns[2]!.state.diary.map((e) => e.amountMl), [300]);
  assert.equal(state.diary.length, 0);
  assert.match(turns[4]!.replies[0]!.text, /nada da conversa para desfazer/);
});

test("lembretes da conversa entram na agenda; a pergunta parada avisa uma vez e cala o lembrete da refeição", () => {
  const { state } = talk([["12:10", "almocei arroz e feijão"], ["12:11", "me lembra da água às 17h"]]);
  const plan = planReminders(state, at("12:12"));
  const ofChat = plan.filter((r) => r.type === "conversa");
  assert.deepEqual(ofChat.map((r) => [r.title, r.date, r.time]), [["Falta o seu sim", TODAY, "15:10"], ["Água", TODAY, "17:00"]]);
  assert.doesNotMatch(`${ofChat[0]!.title} ${ofChat[0]!.body}`, /arroz|feijão|almoço/i);
  assert.ok(isMealTold(state, "Almoço", TODAY));
  assert.ok(!plan.some((r) => r.id === `${TODAY}:refeicao:Almoço`));
  assert.ok(plan.some((r) => r.id === "2026-12-14:refeicao:Almoço"));

  const due = notificationsFor(state, at("17:01")).filter((n) => n.type === "conversa");
  assert.deepEqual(due.map((n) => n.title).sort(), ["Falta o seu sim", "Água"]);
  const center = reminderCenter(state, at("17:01"));
  assert.equal(center.sections[0].items.filter((c) => c.type === "conversa").length, 2);

  const done = talk([["12:20", "sim"]], { state });
  assert.deepEqual(chatReminders(done.state, TODAY).map((r) => r.title), ["Água"]);
});

test("a mensagem sobrevive a um turno inválido: fica o texto", () => {
  const base = { id: "a", sender: "ai" as const, text: "Arroz no almoço?", timestamp: at("12:00").toISOString() };
  assert.equal(chatSchema.parse({ ...base, turn: { ask: { kind: "outra" } } }).turn, undefined);
  assert.equal(chatSchema.parse(base).turn, undefined);
  assert.deepEqual(chatSchema.parse({ ...base, turn: { go: "samu" } }).turn, { go: "samu" });
});
