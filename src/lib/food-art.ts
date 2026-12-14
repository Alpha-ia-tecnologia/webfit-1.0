/**
 * Desenhos de comida (Noto Emoji, Google, Apache-2.0) no lugar do emoji do aparelho, que muda de marca para
 * marca. Aqui só se decide qual desenho cada alimento usa: a web abre src/assets/food/<nome>.svg e o app lê
 * src/design/food-drawings.ts, gerado dos mesmos arquivos. Um nome digitado que não casa com nada fica sem
 * desenho (null) e a tela mostra as palavras.
 */
import type { DiaryEntry, FoodItem } from "../types";
import type { FoodGroupKey } from "./food-groups";
import { glyphForFood } from "./food-glyph";
import { normalize } from "./food-search";

const ART_OF_EMOJI = {
  "🍬": "candy",
  "🥛": "glass-of-milk",
  "🥚": "egg",
  "🫓": "flatbread",
  "🍚": "cooked-rice",
  "🍞": "bread",
  "🍝": "spaghetti",
  "🍪": "cookie",
  "🍰": "shortcake",
  "🍕": "pizza",
  "🍗": "poultry-leg",
  "🥓": "bacon",
  "🥩": "cut-of-meat",
  "🦐": "shrimp",
  "🐟": "fish",
  "🧀": "cheese-wedge",
  "☕": "hot-beverage",
  "🍵": "teacup-without-handle",
  "🍺": "beer-mug",
  "🍷": "wine-glass",
  "🥤": "cup-with-straw",
  "🍌": "banana",
  "🍊": "tangerine",
  "🍋": "lemon",
  "🍎": "red-apple",
  "🍐": "pear",
  "🍇": "grapes",
  "🍓": "strawberry",
  "🍍": "pineapple",
  "🍉": "watermelon",
  "🍈": "melon",
  "🥭": "mango",
  "🍑": "peach",
  "🥝": "kiwi-fruit",
  "🥥": "coconut",
  "🥑": "avocado",
  "🍅": "tomato",
  "🥕": "carrot",
  "🥔": "potato",
  "🌽": "ear-of-corn",
  "🥦": "broccoli",
  "🥬": "leafy-green",
  "🥒": "cucumber",
  "🫑": "bell-pepper",
  "🧅": "onion",
  "🧄": "garlic",
  "🍆": "eggplant",
  "🍄": "mushroom",
  "🍠": "roasted-sweet-potato",
  "🫘": "beans",
  "🍫": "chocolate-bar",
  "🍯": "honey-pot",
  "🥜": "peanuts",
  "🫒": "olive",
  "🧈": "butter",
  "🌾": "sheaf-of-rice",
  "🧂": "salt",
  "🥫": "canned-food",
  "🍲": "pot-of-food",
  "🍳": "cooking",
  "🍛": "curry-rice",
  "🥗": "green-salad",
  "🫙": "jar",
  "🍶": "sake",
  "🍣": "sushi",
  "🍟": "french-fries",
  "🍔": "hamburger",
  "🌿": "herb",
  "🌻": "sunflower",
  "🌶️": "hot-pepper",
  "🌱": "seedling",
  "🌰": "chestnut",
  "🥪": "sandwich",
  "🥣": "bowl-with-spoon",
  "🥞": "pancakes",
  "🌯": "burrito",
  "🌮": "taco",
  "🥙": "stuffed-flatbread",
  "🍜": "steaming-bowl",
  "🥘": "shallow-pan-of-food",
  "🍒": "cherries",
  "🫐": "blueberries",
  "🍿": "popcorn",
  "🥧": "pie",
  "🍨": "ice-cream",
  "🧇": "waffle",
  "🥟": "dumpling",
  "🧆": "falafel",
} as const;

export type FoodArt = (typeof ART_OF_EMOJI)[keyof typeof ART_OF_EMOJI];
export const FOOD_ART: readonly FoodArt[] = Object.values(ART_OF_EMOJI);

/** Desenho Noto de um emoji de comida; null nos outros (exercício, remédio). */
export const artOfEmoji = (emoji: string): FoodArt | null =>
  ART_OF_EMOJI[emoji as keyof typeof ART_OF_EMOJI] ?? null;

/** Pratos que o emoji do nome não separa: o ovo na frigideira e a salada pronta. */
const DISH_ART: readonly [RegExp, FoodArt][] = [
  [/^omelete|^ovos?\b.*(mexid|frit|estrelad)/, "cooking"],
  [/^salada\b/, "green-salad"],
];

/** Desenho de um alimento pelo nome e, sem acerto, pela categoria; null quando nada casa. */
export function foodArt(food: Pick<FoodItem, "name" | "category">): FoodArt | null {
  const name = normalize(food.name);
  const dish = DISH_ART.find(([pattern]) => pattern.test(name));
  if (dish) return dish[1];
  const emoji = glyphForFood(food);
  return emoji ? artOfEmoji(emoji) : null;
}

/** Quantos alimentos de uma refeição cabem desenhados; os outros aparecem ao abrir. */
export const MEAL_ART_LIMIT = 3;

/** Os primeiros alimentos da refeição, sem repetir desenho ("Arroz" e "Arroz integral" valem por um). */
export function mealArt(entries: readonly Pick<DiaryEntry, "items">[], limit: number = MEAL_ART_LIMIT): FoodArt[] {
  const found = new Set<FoodArt>();
  for (const entry of entries)
    for (const { food } of entry.items ?? []) {
      const art = foodArt(food);
      if (art) found.add(art);
      if (found.size >= limit) return [...found];
    }
  return [...found];
}

const SLOT_ART: Record<string, FoodArt> = {
  "Café da manhã": "hot-beverage",
  "Lanche da manhã": "tangerine",
  Almoço: "curry-rice",
  "Lanche da tarde": "red-apple",
  Lanche: "red-apple",
  Jantar: "pot-of-food",
  Ceia: "glass-of-milk",
};
/** Desenho da refeição quando ela ainda não veio, ou veio sem alimentos conhecidos. */
export const slotArt = (category: string): FoodArt => SLOT_ART[category] ?? "curry-rice";

export const MACRO_ART: Record<"protein" | "carbs" | "fat", FoodArt> = {
  protein: "egg",
  carbs: "bread",
  fat: "avocado",
};
export const GROUP_ART: Record<FoodGroupKey, FoodArt> = {
  cereais: "bread",
  feijoes: "beans",
  verduras: "leafy-green",
  frutas: "tangerine",
  castanhas: "peanuts",
  leite: "cheese-wedge",
  carnes: "cut-of-meat",
};
