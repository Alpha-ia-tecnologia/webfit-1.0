import { test } from "node:test";
import assert from "node:assert/strict";
import { shiftDate } from "../src/lib/domain";
import { appointmentFace, cupsToMl, spaceFacts, waterCups } from "../src/lib/space-face";
import type { AppState, Appointment, Profile } from "../src/types";
import { stateFixture } from "./fixtures";

const TODAY = "2026-09-24";
const state = (change: Partial<Profile> = {}): AppState => {
  const base = stateFixture();
  return { ...base, injections: [], profile: { ...base.profile!, ...change } };
};
const facts = (change: Partial<Profile>) => spaceFacts(state(change), TODAY);

test("água em copos de 250 ml: 16 à vista, mais quando a meta é maior, e a mínima de 500 ml", () => {
  const cups = waterCups(state({ manualWater: 2500 }).profile!)!;
  assert.deepEqual(cups, { count: 16, filled: 10, text: "2,5 L", speech: "2,5 L, 10 copos", canSlide: true });
  assert.equal(waterCups(state({ manualWater: 5000 }).profile!)!.count, 20);
  assert.equal(waterCups(state({ manualWater: null }).profile!)!.text, "—");
  assert.deepEqual([cupsToMl(0, 16), cupsToMl(10, 16), cupsToMl(99, 16)], [500, 2500, 4000]);
});

test("água: com restrição de líquidos ou perfil sensível a meta não desliza; restrição sem meta some", () => {
  assert.equal(waterCups(state({ manualWater: 1500, fluidRestriction: "sim" }).profile!)!.canSlide, false);
  assert.equal(waterCups(state({ manualWater: 1500, eatingDisorder: "sim" }).profile!)!.canSlide, false);
  assert.equal(waterCups(state({ manualWater: null, fluidRestriction: "sim" }).profile!), null);
});

test("alergias primeiro, com o desenho do alimento e a marca de proibido; depois o que evita", () => {
  const list = facts({ allergies: "sim", allergyDetails: "Amendoim, Corante azul", avoidedFoods: "Camarão" });
  assert.deepEqual(
    list.slice(0, 3).map((f) => [f.spoken, f.art, f.isBanned, f.target]),
    [
      ["Alergia: Amendoim", "peanuts", true, "essential"],
      ["Alergia: Corante azul", null, true, "essential"],
      ["Evita: Camarão", "shrimp", true, "avoided"],
    ],
  );
});

test("sem alergia e alergias a confirmar também aparecem", () => {
  assert.equal(facts({ allergies: "nao", allergyDetails: "" })[0]!.label, "Sem alergia");
  assert.equal(facts({ allergies: "nao_sei", allergyDetails: "" })[0]!.spoken, "Alergias: a confirmar");
});

test("muitos alimentos evitados viram quatro e a contagem do resto", () => {
  const list = facts({ allergies: "nao", avoidedFoods: "Camarão, Ovo, Leite, Pão, Banana, Uva" }).filter((f) => f.target === "avoided");
  assert.deepEqual(list.map((f) => f.label), ["Camarão", "Ovo", "Leite", "Pão", "+2"]);
});

test("condições e nomes de remédios nunca aparecem na face; a caneta leva o nome", () => {
  const list = facts({
    conditionTags: ["hipertensao"],
    conditions: "Hipertensão",
    medications: "Losartana 50 mg",
    weightLossPen: "sim",
    weightLossPenName: "Mounjaro (tirzepatida)",
    manualCalories: null,
  });
  const text = list.map((f) => `${f.label} ${f.spoken}`).join(" ");
  assert.doesNotMatch(text, /hipertens|press|losartana/i);
  assert.ok(list.some((f) => f.key === "caneta" && f.label === "Mounjaro"));
  assert.ok(list.some((f) => f.key === "remedios" && f.label === "1 remédio"));
  assert.ok(list.some((f) => f.key === "cuidados"));
});

test("o ícone da consulta mostra a data da próxima; passada ou nenhuma, convida a registrar", () => {
  const next: Appointment = {
    id: "c1",
    professional: "Dra. Ana",
    registration: "",
    date: shiftDate(TODAY, 5),
    time: "15:00",
    url: "https://consulta.example.com/sala",
    notes: "",
  };
  assert.deepEqual(appointmentFace([next], TODAY, "08:00"), {
    label: "29 set",
    spoken: "Próxima consulta: terça-feira, 29 de setembro de 2026, às 15:00",
    hasNext: true,
  });
  assert.equal(appointmentFace([{ ...next, date: shiftDate(TODAY, -2) }], TODAY, "08:00").label, "Consulta");
});
