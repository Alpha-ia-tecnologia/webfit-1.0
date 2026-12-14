import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOG_FOODS, TACO_TOTAL, TBCA_TOTAL } from "../src/lib/food-catalog";
import { allergenIn, allergenTokens } from "../src/lib/allergens";
import { foodArt } from "../src/lib/food-art";
import { foodGroupsOf, PREPARED_GROUPS } from "../src/lib/food-groups";
import { foodCategoryOf } from "../src/lib/food-categories";
import { foodEmoji, friendlyName, isCatalogFood, isTacoFood, searchFoods } from "../src/lib/food-search";
import { defaultPortion, measuresFor } from "../src/lib/household-measures";
import { mealTotals } from "../src/lib/domain";
import { macroEstimate, matchTaco, resolvePlanned, tacoCandidates } from "../src/lib/taco-match";
import { foodSchema, type FoodItem } from "../src/types";

const tbca = CATALOG_FOODS.filter((f) => f.id.startsWith("tbca-"));
const scrambled = tbca.filter((f) => f.category === "Ovos e derivados");
const first = (query: string) => searchFoods(CATALOG_FOODS, query).groups[0]!;

test("os alimentos da TBCA entram ao lado da TACO, com a fonte e os valores publicados", () => {
  assert.equal(tbca.length, TBCA_TOTAL);
  assert.equal(scrambled.length, 2);
  assert.equal(CATALOG_FOODS.length, TACO_TOTAL + TBCA_TOTAL);
  assert.equal(new Set(CATALOG_FOODS.map((f) => f.id)).size, CATALOG_FOODS.length);
  for (const food of tbca) {
    assert.ok(foodSchema.safeParse(food).success, food.name);
    assert.equal(food.source, `TBCA, USP/FoRC, alimento ${food.id.slice("tbca-".length)}`);
    assert.ok(!isTacoFood(food) && isCatalogFood(food));
    // A energia publicada precisa bater com a dos macros (4/4/9); a fibra, contada no carboidrato total, rende menos.
    const fromMacros = food.proteinPer100g * 4 + food.carbsPer100g * 4 + food.fatPer100g * 9;
    const slack = Math.max(3, food.caloriesPer100g * 0.06);
    assert.ok(Math.abs(fromMacros - food.caloriesPer100g) <= slack, `${food.name}: ${fromMacros}`);
  }
  const plain = scrambled.find((f) => f.id === "tbca-BRC0065J")!;
  assert.deepEqual(
    [plain.caloriesPer100g, plain.proteinPer100g, plain.carbsPer100g, plain.fatPer100g],
    [146, 12.2, 2.3, 9.77],
  );
});

test("busca: 'ovos mexidos', 'ovo mexido' e 'mexido' acham o preparo próprio, com as duas versões no mesmo grupo", () => {
  for (const query of ["ovos mexidos", "ovo mexido", "mexidos", "Ovo Mexido"]) {
    const group = first(query);
    assert.equal(group.label, "Ovos mexidos", query);
    assert.equal(group.selected.id, "tbca-BRC0065J", query);
    assert.deepEqual(group.variants.map((v) => friendlyName(v.name).prep), ["sem óleo", "com margarina"]);
  }
  assert.equal(first("ovos mexidos com margarina").selected.id, "tbca-BRC0067J");
});

test("busca por 'ovo' continua sugerindo o ovo inteiro primeiro e mostra os mexidos", () => {
  const { groups } = searchFoods(CATALOG_FOODS, "ovo");
  assert.equal(groups[0]!.label, "Ovo inteiro");
  assert.ok(groups.slice(0, 6).some((g) => g.label === "Ovos mexidos"));
});

test("porção, categoria, emoji e alergia tratam os mexidos como ovo", () => {
  for (const food of scrambled) {
    assert.deepEqual(measuresFor(food).map((m) => [m.id, m.grams]), [["unidade", 50], ["colher-sopa", 25]]);
    assert.deepEqual(defaultPortion(food), { unit: "unidade", qty: 2, grams: 100 });
    assert.equal(foodCategoryOf(food).key, foodCategoryOf({ id: "taco-488", category: "" }).key);
    assert.deepEqual(foodGroupsOf(food), ["carnes"]);
    assert.equal(foodEmoji(food), "🥚");
    assert.ok(allergenIn(food.name, allergenTokens("alergia a ovo"), "food"));
  }
});

test("a IA reconhece ovos mexidos no plano e na descrição da refeição", () => {
  assert.equal(matchTaco("ovos mexidos")?.id, "tbca-BRC0065J");
  assert.equal(matchTaco("ovo mexido")?.id, "tbca-BRC0065J");
  assert.equal(tacoCandidates(["ovos mexidos"])[0]?.id, "tbca-BRC0065J");
  // Ingrediente que a tabela não tem: sem correspondência, em vez de um número errado.
  assert.equal(matchTaco("ovos mexidos com queijo"), null);
});

test("a estimativa diz de que tabela veio", () => {
  const item = (alimento: string, gramas: number) => ({ alimento, gramas, medida: "" });
  const sources = (...items: ReturnType<typeof item>[]) =>
    macroEstimate(resolvePlanned(items as never, { allergyDetails: "" })).source;
  assert.equal(sources(item("pão francês", 50)), "TACO");
  assert.equal(sources(item("ovos mexidos", 100)), "TBCA");
  assert.equal(sources(item("pão francês", 50), item("ovos mexidos", 100)), "TACO e TBCA");
});

test("dois ovos mexidos somam 146 kcal e 12,2 g de proteína", () => {
  const food = CATALOG_FOODS.find((f) => f.id === "tbca-BRC0065J") as FoodItem;
  const totals = mealTotals([{ food, grams: defaultPortion(food).grams }]);
  assert.equal(totals.calories, 146);
  assert.equal(totals.macros.protein, 12.2);
});

test("os alimentos do dia a dia são achados pelo nome falado, com porção e desenho próprios", () => {
  const cases: [string, string, string, number, string][] = [
    ["leite", "Leite integral", "copo", 200, "glass-of-milk"],
    ["leite desnatado", "Leite desnatado", "copo", 200, "glass-of-milk"],
    ["café com leite", "Café com leite", "xicara", 200, "hot-beverage"],
    ["macarrão", "Macarrão", "escumadeira", 110, "spaghetti"],
    ["granola", "Granola com mel", "colher-sopa", 30, "sheaf-of-rice"],
    ["pizza", "Pizza de muçarela", "fatia", 180, "pizza"],
    ["pizza de calabresa", "Pizza de calabresa", "fatia", 180, "pizza"],
    ["misto quente", "Misto quente", "unidade", 90, "sandwich"],
    ["cachorro-quente", "Cachorro-quente", "unidade", 150, "sandwich"],
    ["sanduíche de hambúrguer", "Sanduíche de hambúrguer", "unidade", 140, "hamburger"],
    ["sopa", "Sopa de macarrão e legumes", "concha", 260, "pot-of-food"],
    ["tapioca", "Tapioca sem recheio", "unidade", 60, "flatbread"],
    ["tapioca com queijo", "Tapioca com queijo", "unidade", 110, "flatbread"],
    ["filé de tilápia", "Filé de tilápia", "file", 100, "fish"],
    ["vitamina de banana", "Vitamina de banana", "copo", 200, "glass-of-milk"],
    ["proteína em pó", "Proteína em pó (whey)", "colher-sopa", 30, "glass-of-milk"],
  ];
  for (const [said, label, unit, grams, art] of cases) {
    const food = matchTaco(said);
    assert.ok(food, said);
    assert.equal(friendlyName(food.name).label, label, said);
    assert.deepEqual([defaultPortion(food).unit, defaultPortion(food).grams], [unit, grams], said);
    assert.equal(foodArt(food), art, said);
  }
  assert.equal(matchTaco("leite em pó integral")?.id, "taco-459");
  assert.equal(matchTaco("hambúrguer grelhado")?.id, "taco-417");
});

test("todo alimento da TBCA tem desenho, categoria conhecida e, se for prato pronto, os grupos do dia", () => {
  for (const food of tbca) {
    assert.ok(foodArt(food), food.name);
    assert.notEqual(foodCategoryOf(food).key, "outros", food.name);
    if (food.category === "Alimentos preparados") assert.ok(PREPARED_GROUPS[food.id]?.length, food.name);
  }
});
