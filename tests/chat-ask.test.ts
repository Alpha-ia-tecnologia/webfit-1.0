import { test } from "node:test";
import assert from "node:assert/strict";
import {
  askAllergens,
  askArts,
  askDial,
  askPortion,
  askProtein,
  confirmAsk,
  dropAsk,
  editAsk,
  gaugeView,
  lastRecord,
  openAsk,
  recordRow,
  undoRecord,
  withCategory,
  type MealAsk,
} from "../src/lib/chat-ask";
import { stateSchema, type AppState } from "../src/types";
import { at, stateFixture, talk, TODAY } from "./chat-fixtures";

const clock = (time: string) => {
  let n = 0;
  return { now: at(time), uid: () => `c-${time}-${++n}` };
};
const asked = (text: string, state?: AppState) => {
  const { state: next } = talk([["12:31", text]], state ? { state } : {});
  const message = next.messages[next.messages.length - 1]!;
  return { state: next, message, ask: message.turn!.ask as MealAsk };
};
const undo = (state: AppState) => {
  const found = lastRecord(state)!;
  return undoRecord(state, found.messageId, found.index, at("13:00"));
};

test("o cartão mostra o prato: desenho, porção, proteína e o anel que muda a porção", () => {
  const { ask } = asked("comi dois ovos mexidos, arroz e uma banana");
  assert.deepEqual(askArts(ask), ["cooking", "cooked-rice", "banana"]);
  assert.deepEqual(ask.items.map(askPortion), ["2 unidades", "≈ 4 colheres de sopa", "1 unidade"]);
  assert.deepEqual(askDial(ask.items[0]!), { value: 2, min: 0.5, max: 6, step: 0.5, gramsPer: 50 });
  assert.equal(askProtein(ask, { eatingDisorder: "nao", pregnancy: "nao" }), 16);
  assert.equal(askProtein(ask, { eatingDisorder: "sim", pregnancy: "nao" }), null);
  // "nao" na anamnese não esconde; alergia declarada aparece pelo nome do alimento.
  assert.deepEqual(askAllergens(ask, "Ovo"), ["ovos mexidos"]);
  assert.deepEqual(askAllergens(ask, "Amendoim"), []);
});

test("confirmar grava uma vez só e transforma a pergunta em registro; desfazer tira de lá", () => {
  const { state, message } = asked("comi dois ovos");
  const done = confirmAsk(state, message.id, clock("15:50"));
  const saved = done.messages[done.messages.length - 1]!;
  assert.equal(saved.turn?.ask?.status, "done");
  assert.equal(saved.text, "Anotado: ovos, almoço às 12:31.");
  assert.equal(done.diary.length, 1);
  assert.equal(confirmAsk(done, message.id, clock("15:51")), done);
  const row = recordRow(done, saved.turn!.records![0]!, TODAY);
  assert.deepEqual([row.isLive, row.label, row.arts], [true, "Almoço, 12:31", ["egg"]]);
  const undone = undo(done);
  assert.equal(undone.diary.length, 0);
  assert.equal(recordRow(undone, undone.messages[undone.messages.length - 1]!.turn!.records![0]!, TODAY).isLive, false);
  assert.ok(stateSchema.safeParse(undone).success);
});

test("apagado no Diário, o registro da conversa também deixa de valer", () => {
  const { state } = talk([["09:00", "bebi 300 ml"]]);
  const record = state.messages[1]!.turn!.records![0]!;
  const edited = { ...state, diary: state.diary.map((e) => ({ ...e, amountMl: 350 })) };
  assert.equal(recordRow(edited, record, TODAY).label, "350 ml");
  assert.equal(recordRow({ ...state, diary: [] }, record, TODAY).isLive, false);
});

test("desfazer devolve o que havia: o peso de mais cedo, a lista de evitados e o combinado", () => {
  const first = talk([["08:00", "pesei 81 kg"], ["08:01", "sim"], ["18:00", "pesei 82 kg"], ["18:01", "sim"]]).state;
  assert.deepEqual(first.measurements.map((m) => m.weight), [82]);
  const back = undo(first);
  assert.deepEqual(back.measurements.map((m) => m.weight), [81]);
  assert.deepEqual(undo(back).measurements, []);

  const taste = talk([["08:00", "não gosto de jiló"], ["08:01", "só gosto"]]).state;
  assert.equal(taste.profile!.avoidedFoods, "Camarão, Jiló");
  assert.equal(undo(taste).profile!.avoidedFoods, "Camarão");

  const habit = talk([["08:00", "todo dia me lembra de alongar às 9h"]]).state;
  assert.equal(undo(habit).habits.length, 0);
});

test("corrigir no cartão mantém a pergunta aberta e o texto acompanha", () => {
  const { state, message } = asked("comi dois ovos");
  const next = editAsk(state, message.id, (ask) => withCategory(ask as MealAsk, "Café da manhã", state.profile!, message));
  const after = next.messages[next.messages.length - 1]!;
  assert.equal(after.turn?.ask?.status, "open");
  assert.equal(after.turn?.ask?.time, "08:00");
  assert.match(after.text, /^Ovos no café da manhã/);
});

test("a pergunta espera até o dia seguinte no Hoje; respondida ou antiga, sai de lá", () => {
  const { state, message } = asked("comi dois ovos");
  assert.equal(openAsk(state, TODAY)?.message.id, message.id);
  assert.equal(openAsk(state, "2026-12-14")?.message.id, message.id);
  assert.equal(openAsk(state, "2026-12-15"), null);
  assert.equal(openAsk(dropAsk(state, message.id), TODAY), null);
});

test("quanto falta: com meta e sem restrição; perfil calmo e calorias ocultas não recebem a barra", () => {
  const { state } = talk([["09:00", "bebi 500 ml"]]);
  assert.deepEqual(gaugeView(state, "water", TODAY), { percent: 25, label: "500 de 2.000 ml", left: "faltam 1.500 ml" });
  assert.equal(gaugeView(stateFixture({ fluidRestriction: "sim" }), "water", TODAY), null);
  assert.equal(gaugeView(stateFixture({ hideCalories: true }), "calories", TODAY), null);
  assert.equal(gaugeView(stateFixture({ eatingDisorder: "sim" }), "calories", TODAY), null);
});
