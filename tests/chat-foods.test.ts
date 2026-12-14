import { test } from "node:test";
import assert from "node:assert/strict";
import { foodChoices, foodContext, readFoods, swapFood, type FoodContext } from "../src/lib/chat-foods";
import { foodList, plain } from "../src/lib/chat-words";
import type { FoodItem } from "../src/types";
import { stateFixture } from "./chat-fixtures";

const NONE: FoodContext = { own: [], usual: new Map() };
const read = (text: string, context = NONE) => readFoods(foodList(plain(text)), context);
/** "taco-488 100" por alimento; "~" quando a porção é suposta. */
const short = (text: string, context = NONE) =>
  read(text, context).items.map((i) => `${i.food.id} ${i.grams}${i.isGuess ? "~" : ""}`);

test("a quantidade dita vira gramas pela medida de casa; a que falta é suposta e marcada", () => {
  assert.deepEqual(short("Comi dois ovos mexidos"), ["tbca-BRC0065J 100"]);
  assert.deepEqual(short("2 conchas de feijão, 4 colheres de arroz e um filé de frango"), ["taco-561 200", "taco-3 100", "taco-408 100"]);
  assert.deepEqual(short("arroz 100g, feijão 80 g e frango grelhado 150g"), ["taco-3 100", "taco-561 80", "taco-410 150"]);
  assert.deepEqual(short("almocei arroz, feijão e bife"), ["taco-3 100~", "taco-561 100~", "taco-377 100~"]);
  assert.deepEqual(short("1 scoop de whey com banana"), ["tbca-BRC0097N 30", "taco-182 70~"]);
  assert.deepEqual(short("3 fatias de pão"), ["taco-52 75"]);
  assert.deepEqual(short("um pão"), ["taco-53 50"]);
});

test("'com' separa o acompanhamento, menos quando o prato é um só na tabela", () => {
  assert.deepEqual(short("pão com manteiga"), ["taco-53 50~", "taco-261 5~"]);
  assert.deepEqual(short("café com leite"), ["tbca-BRC0044H 200~"]);
  assert.deepEqual(short("uma tapioca com queijo"), ["tbca-BRC0841B 110"]);
  assert.deepEqual(short("salada"), ["taco-78 30~", "taco-157 45~"]);
});

test("o que a tabela não tem fica escrito, em vez de virar outro alimento", () => {
  for (const [text, missing] of [
    ["comi 2 brigadeiros", "brigadeiros"],
    ["coca zero", "coca zero"],
    ["leite vegetal", "leite vegetal"],
    ["sanduíche natural", "sanduiche natural"],
    ["bolo de cenoura", "bolo de cenoura"],
    ["vitamina D", "vitamina d"],
  ] as const) {
    const found = read(text);
    assert.deepEqual([found.items.length, found.missing], [0, [missing]], text);
  }
  assert.deepEqual(read("arroz e brigadeiro").missing, ["brigadeiro"]);
});

test("água no meio da comida é separada, com o volume quando foi dito", () => {
  assert.equal(read("arroz e um copo de água").water, 250);
  assert.equal(read("arroz, frango e água").water, 0);
  assert.equal(read("arroz").water, null);
  assert.deepEqual(short("água de coco"), ["taco-478 100~"]);
});

test("a porção de costume e os alimentos da pessoa vêm antes", () => {
  const own: FoodItem = {
    id: "user-1",
    name: "Iogurte da vó",
    category: "Meus alimentos",
    caloriesPer100g: 80,
    proteinPer100g: 5,
    carbsPer100g: 8,
    fatPer100g: 2,
    source: "Rótulo",
  };
  const context = foodContext({ ...stateFixture(), foods: [own] }, "Almoço", "2026-12-13");
  assert.deepEqual(short("iogurte da vó", context), ["user-1 170~"]);
  assert.deepEqual(short("arroz", { own: [], usual: new Map([["taco-3", 150]]) }), ["taco-3 150~"]);
});

test("trocar o alimento oferece os parecidos e refaz só a porção suposta", () => {
  const [item] = read("dois ovos").items;
  const choices = foodChoices(item!, []);
  assert.equal(choices[0]!.id, item!.food.id);
  assert.ok(choices.some((f) => f.id === "tbca-BRC0065J") && choices.length <= 6);
  assert.equal(new Set(choices.map((f) => f.id)).size, choices.length);
  const other = choices[1]!;
  assert.equal(swapFood(item!, other).grams, 100);
  const [guess] = read("pão").items;
  assert.equal(swapFood(guess!, foodChoices(read("pão de forma").items[0]!, [])[0]!).grams, 50);
});
