import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import foods from "../src/data/foods.json";
import { FOOD_DRAWINGS } from "../src/design/food-drawings";
import { iconDrawing } from "../src/design/app-icons";
import { PHOSPHOR } from "../src/design/phosphor";
import { FOOD_ART, foodArt, GROUP_ART, MACRO_ART, mealArt, slotArt } from "../src/lib/food-art";
import { greyDrawing, scopeDrawing } from "../src/lib/food-drawing";
import type { FoodItem } from "../src/types";
import { ART_DIR, DRAWINGS_FILE, renderDrawings } from "../scripts/build-food-art";

const food = (name: string, category = "") => ({ name, category }) as FoodItem;
const meal = (...names: string[]) => ({ items: names.map((name) => ({ food: food(name), grams: 100 })) });

test("cada desenho citado existe como arquivo, e o texto do app é o mesmo do arquivo", () => {
  const files = readdirSync(ART_DIR).map((file) => file.replace(/\.svg$/, ""));
  assert.deepEqual([...new Set(FOOD_ART)].sort(), files.sort());
  assert.equal(
    readFileSync(DRAWINGS_FILE, "utf8"),
    renderDrawings(),
    "Rode: node --import tsx scripts/build-food-art.ts",
  );
  // Sem filtro, máscara nem arquivo externo: o react-native-svg desenha só formas e degradês.
  for (const svg of Object.values(FOOD_DRAWINGS)) assert.doesNotMatch(svg, /<(filter|mask|image|use|style)\b|xlink/);
});

test("todo alimento da TACO tem um desenho", () => {
  const missing = (foods as FoodItem[]).filter((item) => foodArt(item) === null).map((item) => item.name);
  assert.deepEqual(missing, []);
});

test("o desenho vem do nome; ovo na frigideira, salada e nomes desconhecidos têm regra própria", () => {
  assert.equal(foodArt(food("Pão, trigo, francês")), "bread");
  assert.equal(foodArt(food("Ovos mexidos")), "cooking");
  assert.equal(foodArt(food("Ovo, de galinha, inteiro, frito")), "cooking");
  assert.equal(foodArt(food("Ovo, de galinha, inteiro, cozido/10minutos")), "egg");
  assert.equal(foodArt(food("Salada, de legumes, cozida no vapor")), "green-salad");
  assert.equal(foodArt(food("Receita da vó")), null);
});

test("a refeição mostra até três alimentos, sem repetir o desenho", () => {
  assert.deepEqual(mealArt([meal("Arroz branco", "Arroz integral", "Feijão", "Frango", "Alface")]), [
    "cooked-rice",
    "beans",
    "poultry-leg",
  ]);
  assert.deepEqual(mealArt([meal("Banana"), meal("Café")]), ["banana", "hot-beverage"]);
  assert.deepEqual(mealArt([meal("Banana", "Café")], 1), ["banana"]);
  assert.deepEqual(mealArt([meal("Receita da vó"), {}]), []);
});

test("refeição por vir, macros e grupos têm desenho", () => {
  for (const art of [slotArt("Almoço"), slotArt("Refeição sem nome"), ...Object.values(MACRO_ART), ...Object.values(GROUP_ART)])
    assert.ok(art in FOOD_DRAWINGS, art);
});

test("os ícones Phosphor têm o traço fino, e os da barra de abas também o da aba aberta", () => {
  const icons: [string, { light: string; regular?: string }][] = Object.entries(PHOSPHOR);
  for (const [name, icon] of icons) assert.match(icon.light, /^m/i, name);
  for (const name of ["house", "bookOpen", "chatCircle", "chartBar", "user"] as const) {
    assert.match(PHOSPHOR[name].regular, /^m/i, name);
    assert.notEqual(PHOSPHOR[name].light, PHOSPHOR[name].regular, name);
  }
});

test("ícone pequeno engrossa o traço fino; o grande fica fino", () => {
  assert.equal(iconDrawing("check", { size: 24 }).extra, 0);
  assert.equal(iconDrawing("check", { size: 14 }).extra, 4);
  assert.equal(iconDrawing("check", { size: 12, strokeWidth: 3 }).extra, 12);
  assert.equal(iconDrawing("house", { size: 24, weight: "regular" }).d, PHOSPHOR.house.regular);
});

test("no app nativo, a comida que ainda não veio fica toda em cinza", () => {
  assert.equal(greyDrawing('<path fill="#fff"/><path fill="#ff0000"/>'), '<path fill="#ffffff"/><path fill="#363636"/>');
  for (const [art, svg] of Object.entries(FOOD_DRAWINGS)) {
    const colors = greyDrawing(svg).match(/#[0-9a-f]{6}\b/gi) ?? [];
    assert.ok(colors.length > 0, art);
    for (const color of colors) assert.match(color, /^#(..)\1\1$/i, `${art}: ${color}`);
  }
});

test("cada desenho na tela tem os próprios degradês", () => {
  assert.equal(scopeDrawing('<g id="a"/><path fill="url(#a)"/>', "r1"), '<g id="a-r1"/><path fill="url(#a-r1)"/>');
  for (const [art, svg] of Object.entries(FOOD_DRAWINGS)) {
    const scoped = scopeDrawing(svg, "r1");
    const ids = new Set([...scoped.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
    for (const [, used] of scoped.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.has(used), `${art}: ${used}`);
  }
});
