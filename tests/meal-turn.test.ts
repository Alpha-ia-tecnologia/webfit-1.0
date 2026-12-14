import { test } from "node:test";
import assert from "node:assert/strict";
import {
  portionItems,
  portionLabel,
  turnAllergens,
  turnArts,
  turnFacts,
  turnLeft,
  turnLines,
} from "../src/lib/meal-turn";
import { macroEstimate, resolvePlanned } from "../src/lib/taco-match";

const ITENS = [
  { alimento: "peito de frango grelhado", medidaCaseira: "1 filé", gramas: 120 },
  { alimento: "arroz integral cozido", medidaCaseira: "4 colheres", gramas: 100 },
];
const OPEN = { sensitive: false, hideCalories: false };

test("porção: uma inteira é a sugerida, as outras multiplicam as gramas e a conta", () => {
  const resolved = resolvePlanned(ITENS, { allergyDetails: "" });
  assert.deepEqual(portionItems(resolved, 1), ITENS);
  assert.deepEqual(portionItems(resolved, 1.5).map((item) => item.gramas), [180, 150]);
  const one = turnFacts(resolved, 1, OPEN);
  const { kcal, protein } = macroEstimate(resolved);
  assert.deepEqual([one.kcal, one.protein], [Math.round(kcal!), Math.round(protein!)]);
  assert.equal(turnFacts(resolved, 2, OPEN).kcal, Math.round(kcal! * 2));
  assert.deepEqual([0.5, 1, 1.5, 2].map(portionLabel), ["½ porção", "1 porção", "1½ porção", "2 porções"]);
});

test("sem gramas do agente: a porção usa a medida comum do alimento, e o que a tabela não tem fica como veio", () => {
  const resolved = resolvePlanned(
    [
      { alimento: "banana prata", medidaCaseira: "1 unidade", gramas: null },
      { alimento: "xyzabc inexistente", medidaCaseira: "1 punhado", gramas: null },
    ],
    { allergyDetails: "" },
  );
  const [banana, unknown] = portionItems(resolved, 2);
  assert.ok(banana!.gramas! > 0);
  assert.equal(unknown!.gramas, null);
  assert.deepEqual(turnLines(portionItems(resolved, 1), false).map((line) => line.amount), ["1 unidade", "1 punhado"]);
});

test("prato: desenhos sem repetir e, sem alimento conhecido, o emoji da opção ou o da refeição", () => {
  const resolved = resolvePlanned([...ITENS, ITENS[0]!], { allergyDetails: "" });
  const arts = turnArts({ emoji: "🍽️" }, resolved, "Jantar");
  assert.equal(new Set(arts).size, arts.length);
  assert.equal(arts.length, 2);
  const unknown = resolvePlanned([{ alimento: "xyzabc", medidaCaseira: "1", gramas: 10 }], { allergyDetails: "" });
  assert.deepEqual(turnArts({ emoji: "🍌" }, unknown, "Jantar"), ["banana"]);
  assert.deepEqual(turnArts({ emoji: "🍽️" }, unknown, "Jantar"), ["pot-of-food"]);
});

test("privacidade: sensível sem números nem quantidades, calorias ocultas só sem kcal", () => {
  const resolved = resolvePlanned(ITENS, { allergyDetails: "" });
  const sensitive = turnFacts(resolved, 1, { sensitive: true, hideCalories: false });
  assert.deepEqual([sensitive.kcal, sensitive.protein], [null, null]);
  assert.ok(turnLines(ITENS, true).every((line) => line.amount === null));
  const hidden = turnFacts(resolved, 1, { sensitive: false, hideCalories: true });
  assert.equal(hidden.kcal, null);
  assert.ok(hidden.protein! > 0);
});

test("o que sobra do dia e o alérgeno do prato", () => {
  assert.equal(turnLeft(400, 835), "sobram 435");
  assert.equal(turnLeft(400, 280), "120 a mais");
  assert.equal(turnLeft(400, null), null);
  assert.equal(turnLeft(null, 800), null);
  const resolved = resolvePlanned(ITENS, { allergyDetails: "Tenho alergia a frango" });
  assert.deepEqual(turnAllergens(resolved), ["peito de frango grelhado"]);
});
