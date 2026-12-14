import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clockSaid,
  DENIED_RE,
  isBareVolume,
  plain,
  reminderWhen,
  singularWords,
  slotSaid,
  splitClauses,
  splitSlots,
  waterVolume,
  weightSaid,
  withAccents,
} from "../src/lib/chat-words";
import { urgentSaid, DRUG_CHANGE_RE, GOAL_CHANGE_RE, ALLERGY_RE, APPLIED_RE } from "../src/lib/chat-safety";

test("a fala sem vírgula ainda separa os assuntos, e o verbo negado ou perguntado fica na própria frase", () => {
  const cases: [string, string[]][] = [
    ["Comi dois ovos mexidos e bebi 400 ml.", ["comi dois ovos mexidos", "bebi 400 ml"]],
    ["comi dois ovos mexidos bebi 400 ml", ["comi dois ovos mexidos", "bebi 400 ml"]],
    ["Não almocei", ["nao almocei"]],
    ["Quanto já bebi de água?", ["quanto ja bebi de agua?"]],
    ["Hoje eu já comi pão com manteiga", ["hoje eu ja comi pao com manteiga"]],
    ["Pesei 81,4. Não gosto de atum!", ["pesei 81,4", "nao gosto de atum"]],
  ];
  for (const [text, clauses] of cases) assert.deepEqual(splitClauses(text), clauses, text);
});

test("duas refeições na mesma frase viram duas", () => {
  assert.deepEqual(splitSlots("almocei arroz e no jantar sopa"), ["almocei arroz", "no jantar sopa"]);
  assert.deepEqual(splitSlots("no almoco comi arroz"), ["no almoco comi arroz"]);
});

test("volume de água: em ml, em copos, em garrafas, por extenso e somado", () => {
  const cases: [string, number | null][] = [
    ["bebi 400 ml", 400],
    ["bebi um litro e meio", 1500],
    ["bebi 1,5 l de agua", 1500],
    ["dois copos de 300 ml", 600],
    ["2 copos de agua", 500],
    ["meia garrafa de agua", 250],
    ["uma garrafa de agua e mais 200 ml", 700],
    ["bebi agua", null],
    ["bebi agua as 17h", null],
  ];
  for (const [text, ml] of cases) assert.equal(waterVolume(text), ml, text);
  assert.equal(isBareVolume("300 ml"), true);
  assert.equal(isBareVolume("mais um copo"), true);
  assert.equal(isBareVolume("300 ml de suco"), false);
  assert.equal(plain("Um copo d'água"), "um copo de agua");
});

test("peso dito; meta e diferença não são pesagem", () => {
  assert.equal(weightSaid("pesei 81,4 kg hoje"), 81.4);
  assert.equal(weightSaid("estou com 81 quilos"), 81);
  for (const text of ["perdi 2 kg", "minha meta e 70 kg", "quero pesar 70", "comi 200 g de carne"]) assert.equal(weightSaid(text), null, text);
});

test("hora dita e quando o lembrete toca", () => {
  const at = (text: string) => {
    const said = clockSaid(text);
    return said && [said.hour, said.minute];
  };
  assert.deepEqual(at("as 17h"), [17, 0]);
  assert.deepEqual(at("as 5 e meia da tarde"), [17, 30]);
  assert.deepEqual(at("ao meio-dia"), [12, 0]);
  assert.equal(at("2 ovos"), null);

  const now = { date: "2026-12-13", time: "14:10" };
  const when = (text: string) => {
    const found = reminderWhen(text, now);
    return found && `${found.date} ${found.time}`;
  };
  assert.equal(when("me lembra da agua as 17h"), "2026-12-13 17:00");
  // Sem período, a hora que já passou vale para mais tarde no mesmo dia; com período, para amanhã.
  assert.equal(when("me lembra as 5"), "2026-12-13 17:00");
  assert.equal(when("me lembra as 8 da manha"), "2026-12-14 08:00");
  assert.equal(when("me lembra amanha as 9"), "2026-12-14 09:00");
  assert.equal(when("me avisa daqui a 30 minutos"), "2026-12-13 14:40");
  assert.equal(when("me lembra de beber agua"), null);
});

test("refeição, plural, acentos e negação", () => {
  assert.equal(slotSaid("no cafe da manha"), "Café da manhã");
  assert.equal(slotSaid("lanchei uma fruta"), "Lanche");
  assert.equal(slotSaid("comi um pao"), null);
  assert.equal(singularWords("paes de queijo"), "pao de queijo");
  assert.equal(withAccents("pao e jilo", "Comi PÃO e jiló"), "pão e jiló");
  assert.match("ainda nao almocei", DENIED_RE);
});

test("sintoma urgente aponta o SAMU; negado, não; pensamento de morte aponta o CVV", () => {
  for (const text of ["estou com dor no peito", "nao consigo respirar", "minha garganta ta fechando", "acabei de vomitar com sangue, vomito com sangue"])
    assert.equal(urgentSaid(text), "samu", text);
  for (const text of ["nao tenho dor no peito", "comi peito de frango", "sem falta de ar", "quero morrer de rir", "estou morrendo de fome"])
    assert.equal(urgentSaid(text), null, text);
  for (const text of ["nao quero mais viver", "penso em me machucar"]) assert.equal(urgentSaid(text), "cvv", text);
});

test("dose, meta, alergia e aplicação têm dono: a conversa reconhece e não faz", () => {
  for (const text of ["muda a dose do meu remedio", "posso parar de tomar o remedio?", "qual a dose certa do ozempic?", "quero aumentar a caneta"])
    assert.match(text, DRUG_CHANGE_RE, text);
  for (const text of ["tomei meu remedio", "quero mudar o almoco", "aumenta a salada"]) assert.doesNotMatch(text, DRUG_CHANGE_RE, text);
  assert.match("muda minha meta de agua", GOAL_CHANGE_RE);
  assert.doesNotMatch("quanto falta pra minha meta", GOAL_CHANGE_RE);
  assert.match("sou alergica a camarao", ALLERGY_RE);
  assert.match("apliquei a caneta", APPLIED_RE);
});
