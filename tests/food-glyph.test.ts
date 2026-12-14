import { test } from "node:test";
import assert from "node:assert/strict";
import { glyphForFood, glyphForName } from "../src/lib/food-glyph";
import { PANTRY_FALLBACK_GLYPH, pantryEmoji } from "../src/lib/pantry-view";
import type { FoodItem } from "../src/types";

const food = (name: string, caloriesPer100g: number, category = ""): FoodItem => ({
  id: name,
  name,
  category,
  caloriesPer100g,
  proteinPer100g: 1,
  carbsPer100g: 1,
  fatPer100g: 1,
  source: "TACO",
});

test("glyphForFood: emoji pelo nome, depois pela categoria; etiqueta genérica vira null", () => {
  assert.equal(glyphForFood(food("Arroz, integral, cozido", 124)), "🍚");
  assert.equal(glyphForFood(food("Pão, trigo, forma, integral", 253)), "🍞");
  assert.equal(glyphForFood(food("Alimento raro", 100, "Frutas e derivados")), "🍎");
  assert.equal(glyphForFood(food("Receita da vó", 100)), null);
});

test("glyphForName: nome inteiro, depois palavra no singular; null quando nada casa", () => {
  assert.equal(glyphForName("Tomate italiano"), "🍅");
  assert.equal(glyphForName("Ovos caipiras"), "🥚");
  assert.equal(glyphForName("Arroz"), "🍚");
  assert.equal(glyphForName(""), null);
  assert.equal(glyphForName("Receita da vó"), null);
});

test("pantryEmoji delega a glyphForName e mantém o prato como reserva", () => {
  assert.equal(pantryEmoji("Ovos caipiras"), "🥚");
  assert.equal(pantryEmoji("Receita da vó"), PANTRY_FALLBACK_GLYPH);
});
