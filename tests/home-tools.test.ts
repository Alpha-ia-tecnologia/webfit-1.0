import { test } from "node:test";
import assert from "node:assert/strict";
import { habitIcon } from "../src/lib/habit-icon";
import { HOME_SECTIONS, parseHomeLayout } from "../src/lib/home-layout";
import { homeTools, isHomeRow } from "../src/lib/home-tools";
import { injectionCardModel } from "../src/lib/treatment";
import { stateFixture } from "./fixtures";

const visible = (layout = "") =>
  parseHomeLayout(layout)
    .filter((section) => !section.isHidden)
    .map((section) => section.key);
const base = { sections: visible(), activity: null, injection: null, soon: 0, diet: "none", week: null } as const;

test("a mesa já mostra refeições e água: elas ficam fora da lista de Editar Hoje", () => {
  assert.deepEqual(
    HOME_SECTIONS.map((section) => section.key).filter((key) => !isHomeRow(key)),
    ["meals", "water"],
  );
});

test("cada atalho diz só a novidade do dia, na ordem da pessoa, e some com a seção oculta", () => {
  const labels = (input: Partial<Parameters<typeof homeTools>[0]>) => homeTools({ ...base, ...input }).map((tool) => tool.label);
  assert.deepEqual(labels({}), ["Criar dieta", "Despensa"]);
  assert.deepEqual(labels({ diet: "ready", soon: 2, activity: { kcal: 1250, spoken: "" } }), ["1.250 kcal", "Dieta", "2 vencem"]);
  assert.deepEqual(labels({ soon: 1, activity: { kcal: null, spoken: "" } }), ["Relógio", "Criar dieta", "1 vence"]);
  assert.deepEqual(labels({ sections: visible("pantry,mood,-diet"), diet: "stale" }), ["Despensa", "Humor"]);
});

test("às segundas, a semana que passou vem primeiro", () => {
  const [first] = homeTools({ ...base, week: "15–21 set" });
  assert.equal(first!.key, "week");
  assert.equal(first!.spoken, "Ver sua semana, 15–21 set");
});

test("a caneta mostra o caminho até a próxima dose; no dia estimado passa à frente", () => {
  const state = stateFixture();
  const profile = { ...state.profile!, weightLossPen: "sim" as const };
  const dose = {
    id: "i1",
    userId: state.userId,
    date: "2026-09-15",
    time: "08:30",
    createdAt: "2026-09-15T08:30:00.000Z",
    updatedAt: "2026-09-15T08:30:00.000Z",
    method: "frasco" as const,
    medication: "Tirzepatida",
    concentrationMgPerMl: 5,
    syringeUnits: 100 as const,
    units: 50,
    volumeMl: 0.5,
    doseMg: 2.5,
    site: "coxa" as const,
    side: "esquerdo" as const,
    notes: "",
  };
  const doses = [{ ...dose, id: "i0", date: "2026-09-08" }, dose];
  const penOn = (today: string) =>
    homeTools({ ...base, injection: injectionCardModel({ ...profile, weightLossPenPerMonth: 4 }, doses, today), week: "15–21 set" });
  const before = penOn("2026-09-20").find((tool) => tool.key === "injection")!;
  assert.equal(before.label, "2 dias");
  assert.equal(before.isNow, false);
  assert.ok(before.ring! > 60 && before.ring! < 80);
  const due = penOn("2026-09-22")[0]!;
  assert.deepEqual([due.key, due.label, due.isNow], ["injection", "hoje", true]);
});

test("sem aplicação registrada, a caneta é só o nome", () => {
  const state = stateFixture();
  const model = injectionCardModel({ ...state.profile!, weightLossPen: "sim" }, [], "2026-09-22");
  const pen = homeTools({ ...base, injection: model }).find((tool) => tool.key === "injection")!;
  assert.deepEqual([pen.label, pen.ring, pen.isNow], ["Caneta", null, false]);
});

test("o ícone do combinado vem do assunto dele", () => {
  assert.equal(habitIcon("Caminhada leve"), "personSimpleWalk");
  assert.equal(habitIcon("Registrar como me senti hoje"), "smiley");
  assert.equal(habitIcon("Fazer uma pausa sem telas"), "bookOpen");
  assert.equal(habitIcon("Planejar a próxima refeição"), "forkKnife");
  assert.equal(habitIcon("Regar as plantas"), "repeat");
});
