import { test } from "node:test";
import assert from "node:assert/strict";
import { tableDock, tableSay } from "../src/lib/table-voice";
import { profileFixture } from "./fixtures";

type Say = Parameters<typeof tableSay>[0];
type Dock = Parameters<typeof tableDock>[0];
const say = (patch: Partial<Say> = {}) =>
  tableSay({
    profile: profileFixture(),
    today: "2026-12-13",
    mode: "mesa",
    table: { note: null, question: null, questionKey: "", isGhost: false, category: "Almoço" } as unknown as Say["table"],
    isListening: false,
    aiGap: null,
    plate: { date: "2026-12-13", label: "hoje", art: null, percent: null, text: "Hoje: ainda nada." },
    weight: null,
    rim: null,
    aim: null,
    idea: null,
    point: null,
    ...patch,
  });
const dock = (patch: Partial<Dock> = {}) =>
  tableDock({
    mode: "mesa",
    table: { isOpen: false, isGhost: false, isBusy: false, category: "Almoço" },
    mic: { isSupported: true, isListening: false },
    isSending: false,
    isAimed: false,
    hasOwnGoal: false,
    hasIdeas: true,
    ...patch,
  });
const rim = { value: 1645, auto: 1645, expenditure: 2100, isFree: true, min: 1200, max: 2500, step: 50 };

test("na mesa vazia quem fala é o agente", () => assert.equal(say(), null));

test("cada forma do prato tem a sua frase e uma saída", () => {
  assert.equal(say({ mode: "semana" })?.aside?.act, "abrir-dia");
  assert.equal(say({ mode: "peso", weight: { value: "72,4", when: "hoje", isEstimate: false } })?.text, "72,4 kg, hoje.");
  assert.equal(say({ mode: "peso", weight: { value: "72,4", when: "ontem", isEstimate: true } })?.text, "Cerca de 72,4 kg, ontem.");
  assert.equal(say({ mode: "meta", rim })?.text, "Gire a borda para mudar a meta.");
  assert.equal(say({ mode: "meta", rim: { ...rim, isFree: false } })?.text, "Sua meta segue as respostas da anamnese.");
  assert.equal(say({ mode: "meta", rim, aim: 1600 })?.text, "Cerca de 0,5 kg a menos por semana.");
  assert.equal(say({ mode: "meta" })?.text, "Seu prato conta refeições, sem números.");
  assert.equal(say({ mode: "ideias" })?.aside?.act, "criar-dieta");
});

test("ouvir vem antes de tudo, e a falta de IA diz o motivo", () => {
  assert.equal(say({ isListening: true, mode: "semana" })?.text, "Estou ouvindo.");
  assert.equal(say({ aiGap: "consent" })?.aside?.act, "autorizar-ia");
  assert.equal(say({ aiGap: "server" })?.aside, undefined);
});

test("comida no prato: pergunta, deixa trocar a refeição, e a do plano não troca", () => {
  const table = { note: null, question: "Arroz no almoço?", questionKey: "q", isGhost: false, category: "Almoço" } as unknown as Say["table"];
  assert.equal(say({ table })?.aside?.act, "trocar-refeicao");
  assert.equal(say({ table: { ...table, isGhost: true } })?.aside, undefined);
});

test("a barra: uma ação no meio por forma", () => {
  assert.deepEqual([dock().main.act, dock().main.label], ["falar", "Falar"]);
  assert.equal(dock({ mic: { isSupported: false, isListening: false } }).main.act, "escrever");
  assert.equal(dock({ mic: { isSupported: true, isListening: true } }).main.label, "Terminei de falar");
  const open = { isOpen: true, isGhost: false, isBusy: false, category: "Almoço" };
  assert.equal(dock({ table: open }).main.label, "Anotar almoço");
  assert.equal(dock({ table: { ...open, isGhost: true } }).main.label, "Comi isso");
  assert.equal(dock({ mode: "semana" }).main.act, "ver-mesa");
  assert.equal(dock({ mode: "semana" }).before.find(({ isCurrent }) => isCurrent)?.act, "ver-evolucao");
  assert.equal(dock({ mode: "meta", isAimed: true }).main.act, "salvar-meta");
  assert.ok(dock({ mode: "meta", hasOwnGoal: true }).after.some(({ act }) => act === "meta-da-anamnese"));
  assert.equal(dock({ mode: "ideias" }).main.act, "por-no-prato");
  assert.equal(dock({ mode: "ideias", hasIdeas: false }).main.act, "ver-mesa");
});
