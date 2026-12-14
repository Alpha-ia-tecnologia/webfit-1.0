/**
 * Os alimentos ditos na conversa → alimentos da tabela, com a porção dita, a de sempre da pessoa ou a medida de casa.
 * Conservador: um nome que a tabela não tem fica em `missing` e aparece escrito, em vez de virar outro alimento.
 * Aqui se abre a tabela inteira; o Hoje, que só mostra a pergunta já pronta, não importa este arquivo.
 */
import type { ChatAskItem, DiaryEntry, FoodItem } from "../types";
import { foodParts, singularWords, WATER_RE, waterVolume } from "./chat-words";
import { CATALOG_FOODS } from "./food-catalog";
import { friendlyName, normalize, searchFoods } from "./food-search";
import { defaultPortion, gramsFor, measuresFor, type MeasureId } from "./household-measures";
import { frequentFoods, MAX_ITEM_GRAMS } from "./meals";
import { leadingAmount, type MealTextUnit } from "./meal-text";
import { matchTaco, statedPortion } from "./taco-match";

/** Como se fala → o alimento da tabela (id) que se quer dizer. Dois ids: um prato que são dois alimentos. */
const SPOKEN: Record<string, string | readonly string[]> = {
  bife: "taco-377",
  bifinho: "taco-377",
  "bife acebolado": "taco-377",
  carne: "taco-377",
  "carne assada": "taco-363",
  "carne cozida": "taco-328",
  "carne de panela": "taco-328",
  "carne grelhada": "taco-377",
  churrasco: "taco-381",
  almondega: "taco-331",
  peixe: "tbca-BRC0486E",
  "peixe grelhado": "tbca-BRC0486E",
  "peixe frito": "taco-308",
  tilapia: "tbca-BRC0486E",
  atum: "taco-277",
  presunto: "taco-439",
  "peito de peru": "taco-425",
  castanha: "taco-588",
  "castanha de caju": "taco-588",
  strogonoff: "taco-537",
  estrogonofe: "taco-537",
  "strogonoff de carne": "taco-537",
  "strogonoff de frango": "taco-538",
  "estrogonofe de frango": "taco-538",
  "carne de porco": "taco-432",
  porco: "taco-432",
  "batata palha": "taco-90",
  "pao na chapa": ["taco-53", "taco-261"],
  coxinha: "taco-386",
  pastel: "taco-56",
  bolo: "taco-18",
  "bolo simples": "taco-18",
  salada: ["alface", "tomate"],
  saladinha: ["alface", "tomate"],
  "salada verde": "alface",
  "salada de alface": "alface",
  "salada de folhas": "alface",
  "salada de tomate": "tomate",
  "salada de alface e tomate": ["alface", "tomate"],
  whey: "tbca-BRC0097N",
  "whey protein": "tbca-BRC0097N",
  hamburguer: "tbca-BRC0245A",
  "x burguer": "tbca-BRC0248A",
  "x burger": "tbca-BRC0248A",
  "x salada": "tbca-BRC0248A",
  cheeseburger: "tbca-BRC0248A",
  misto: "tbca-BRC0267A",
  "hot dog": "tbca-BRC0243A",
  "cachorro quente": "tbca-BRC0243A",
  pingado: "tbca-BRC0044H",
  media: "tbca-BRC0044H",
  "cafe pingado": "tbca-BRC0044H",
  "cafe preto": "taco-471",
  "cafe puro": "taco-471",
  cafezinho: "taco-471",
  expresso: "taco-471",
  espresso: "taco-471",
  achocolatado: "taco-455",
  nescau: "taco-455",
  toddy: "taco-455",
  "leite com chocolate": "taco-455",
  vitamina: "tbca-BRC0072G",
  suco: "taco-215",
  "suco natural": "taco-215",
  limonada: "taco-219",
  refri: "taco-480",
  refrigerante: "taco-480",
  coca: "taco-480",
  "coca cola": "taco-480",
  guarana: "taco-481",
  espaguete: "tbca-BRC0116A",
  massa: "tbca-BRC0116A",
  miojo: "taco-39",
  iogurtes: "taco-448",
  pao: "taco-53",
  "pao de forma": "taco-52",
  "pao integral": "taco-52",
  torrada: "taco-63",
  ovo: "taco-488",
  "ovo cozido": "taco-488",
  ricota: "taco-469",
};
/** Palavras que mudam o alimento: sem elas na tabela, é melhor dizer que não achou. */
const CHANGES_FOOD = /\b(?:zero|diet|vegetal|vegan[oa]|verde|doce|sec[oa]|palha|sem gluten|sem lactose|em po)\b|^sanduiche natural/;
/** "Vitamina D", "vitamina B12", remédio e banho não são comida. */
const NOT_FOOD =
  /\bvitaminas?\s+(?:[a-k]\b|b\s?\d|k\d|d\d)|\b(?:remedio|comprimido|capsula|medicament|antibiotic|vacina|injecao|dose|banho|sol|chuva|susto|cuidado|metformina|creatina|omega|suplemento|multivitaminico|melatonina|anticoncepcional)/;
/** O que não diz quanto: "um prato de", "um pouco de". */
const VAGUE = /^(?:(?:um|uma|uns|umas|meio|meia)\s+)?(?:pouc[oa]s?|pouquinho|bocado|tanto|prato|pratinho|pratao|tigela|porcao|pedac(?:o|inho)|punhado|mao cheia|montinho|quantidade|bastante|muit[oa]s?)\s+(?:de\s+|da\s+|do\s+)?/;
const TRAILING_AMOUNT = /^(.+?)\s+(\d+(?:[.,]\d+)?\s*(?:g|gr|gramas?|kg|ml|l|litros?))$/;
const ARTICLE = /^(?:[oa]s?|uns|umas|algumas?|alguns|meu|minha|aquel[ea]s?)\s+/;
/** Dose de proteína em pó: o medidor leva duas colheres de sopa. */
const SCOOP = /^(\S+)\s+(?:scoops?|medidor(?:es)?|doses?)\s+de\s+/;
const SCOOP_SPOONS = 2;

/** Uma unidade do que a tabela de medidas não tem: sempre aproximada, para a pessoa acertar no prato. */
const USUAL_GRAMS: readonly [RegExp, number][] = [
  [/^chocolate/, 25],
  [/^(coxinha|pastel)/, 50],
  [/^torrada/, 10],
];
const usualGrams = (food: FoodItem): number | undefined => USUAL_GRAMS.find(([re]) => re.test(normalize(food.name)))?.[1];
/** Medida que conta unidades ("dois cafés", "três bananas"), na ordem em que é procurada. */
const COUNTABLE: readonly MeasureId[] = ["unidade", "fatia", "file", "bife", "pote", "xicara", "copo", "folha"];
/** "um copo de suco" quando o alimento não tem copo nas medidas. */
const CUP_GRAMS: Partial<Record<MealTextUnit, number>> = { copo: 200, xicara: 200 };

export interface FoodContext {
  /** Os alimentos que a pessoa cadastrou, antes da tabela. */
  own: readonly FoodItem[];
  /** id → porção da última vez, em gramas. */
  usual: ReadonlyMap<string, number>;
}
/** O que a pessoa costuma comer, com a porção da última vez (90 dias). */
export function foodContext(
  state: { foods: readonly FoodItem[]; diary: readonly DiaryEntry[] },
  category: string,
  today: string,
): FoodContext {
  const frequent = frequentFoods(state.diary, category, today, Number.POSITIVE_INFINITY);
  return { own: state.foods, usual: new Map(frequent.map(({ food, grams }) => [food.id, grams])) };
}

const byId = new Map<string, FoodItem>(CATALOG_FOODS.map((food) => [food.id, food]));
const headOf = (text: string) => normalize(text).match(/[a-z0-9]+/)?.[0] ?? "";
const bareWord = (word: string) => word.replace(/s$/, "");

/** O alimento de um nome já sem quantidade; null quando a tabela não tem um com esse nome. */
function foodNamed(name: string, own: readonly FoodItem[], isLoose = false): readonly FoodItem[] | null {
  const spoken = SPOKEN[name] ?? SPOKEN[name.replace(/s\b/g, "")];
  const mine = own.length ? matchTaco(name, own) : null;
  if (mine) return [mine];
  if (spoken !== undefined) {
    const found = [spoken].flat().map((key) => byId.get(key) ?? matchTaco(key));
    return found.every((food): food is FoodItem => food !== null) ? found : null;
  }
  const faithful = matchTaco(name);
  if (faithful) return [faithful];
  if (!isLoose) return null;
  // "Farofa", "castanha do pará": a tabela tem o nome por extenso, e a primeira palavra dita está nele.
  const { groups, partial } = searchFoods(CATALOG_FOODS, name, { limit: 1 });
  const top = groups[0]?.selected;
  const first = bareWord(headOf(name));
  const isSame =
    top &&
    !partial &&
    first.length > 3 &&
    [headOf(top.name), headOf(friendlyName(top.name).label)].some((head) => bareWord(head) === first);
  return isSame ? [top] : null;
}

/** O mesmo, aceitando um adjetivo a mais no fim ("frango bem temperado" → frango). */
function foodSaid(raw: string, own: readonly FoodItem[]): readonly FoodItem[] | null {
  const name = singularWords(raw.replace(/-/g, " ").replace(/\s+/g, " ").trim());
  if (name.length < 2 || NOT_FOOD.test(name)) return null;
  const without = name.replace(/\s+sem\s+.+$/, "").replace(/^(omelete)\s+(?:de|com)\s+.*\bovos?$/, "$1");
  const whole = foodNamed(name, own) ?? foodNamed(without, own) ?? foodNamed(without, own, true);
  if (whole || CHANGES_FOOD.test(name)) return whole;
  const words = name.split(" ");
  for (let size = words.length - 1; size >= 1; size--) {
    if (/^(?:de|do|da|dos|das|com|no|na|ao)$/.test(words[size]!) || /^(?:de|do|da|dos|das|com|no|na|ao)$/.test(words[size - 1]!))
      return null;
    const found = foodNamed(words.slice(0, size).join(" "), own, true);
    if (found) return found;
  }
  return null;
}

/** Quanto foi dito, em gramas; null quando a medida não serve para o alimento. */
function gramsSaid(food: FoodItem, quantity: number, unit: MealTextUnit | null): number | null {
  if (unit) {
    const stated = statedPortion(food, { quantity, unit });
    if (stated) return stated.grams;
    const cup = CUP_GRAMS[unit];
    return cup ? cup * quantity : null;
  }
  const measures = measuresFor(food);
  for (const id of COUNTABLE) {
    const measure = measures.find((m) => m.id === id);
    if (measure) return gramsFor(quantity, measure);
  }
  return null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

interface PartRead {
  items: ChatAskItem[];
  hasAmount: boolean;
}
/** Um trecho ("2 conchas de feijão", "pão com manteiga") em itens; null quando o primeiro nome não é achado. */
function readPart(part: string, context: FoodContext): PartRead | null {
  const trailing = TRAILING_AMOUNT.exec(part);
  const text = (trailing ? `${trailing[2]} de ${trailing[1]}` : part).replace(
    SCOOP,
    (_, count: string) => `${(leadingAmount(`${count} colher de x`)?.quantity ?? 1) * SCOOP_SPOONS} colheres de sopa de `,
  );
  const cleaned = text.replace(VAGUE, "").replace(ARTICLE, "");
  const amount = leadingAmount(cleaned);
  const name = (amount?.rest ?? cleaned).replace(VAGUE, "").trim();
  // Pão em fatias é o de forma; contado ou sozinho, o francês.
  const said = amount?.unit === "fatia" && /^pa(?:o|es)$/.test(name) ? "pao de forma" : name;
  const foods = said ? foodSaid(said, context.own) : null;
  if (!foods) return null;
  const items = foods.map((food): ChatAskItem => {
    const grams = amount && foods.length === 1 ? gramsSaid(food, amount.quantity, amount.unit) : null;
    // "Integral o arroz": fora de ordem, o nome da tabela lê melhor.
    const asSaid = /\s(?:[oa]s?)\s/.test(said) ? friendlyName(food.name).label.toLocaleLowerCase("pt-BR") : said;
    const base = { food: { ...food }, said: asSaid.slice(0, 60) };
    if (grams !== null && grams > 0) return { ...base, grams: Math.min(round1(grams), MAX_ITEM_GRAMS) };
    const each = usualGrams(food);
    if (each) return { ...base, grams: each * (amount && !amount.unit ? amount.quantity : 1), isGuess: true };
    return { ...base, grams: context.usual.get(food.id) ?? defaultPortion(food).grams, isGuess: true };
  });
  return { items, hasAmount: amount !== null && items.some((item) => !item.isGuess) };
}

export interface FoodsRead {
  items: ChatAskItem[];
  /** Ditos e não achados, como a pessoa falou. */
  missing: string[];
  /** Água no meio da comida: o volume em ml, 0 quando não foi dito, null quando não há água. */
  water: number | null;
  /** Alguma quantidade foi dita: "duas fatias de pão" sozinho já é um relato. */
  hasAmount: boolean;
}
/** Lê a lista de alimentos de uma frase ("ovos mexidos, pão com manteiga e um copo de leite"). */
export function readFoods(list: string, context: FoodContext): FoodsRead {
  const read: FoodsRead = { items: [], missing: [], water: null, hasAmount: false };
  const take = (part: string): boolean => {
    if (WATER_RE.test(part)) {
      read.water = (read.water ?? 0) + (waterVolume(part) ?? 0);
      return true;
    }
    const found = readPart(part, context);
    if (!found) return false;
    for (const item of found.items) {
      const same = read.items.find((other) => other.food.id === item.food.id);
      if (same) same.grams = Math.min(MAX_ITEM_GRAMS, round1(same.grams + item.grams));
      else read.items.push(item);
    }
    read.hasAmount ||= found.hasAmount;
    return true;
  };
  for (const part of foodParts(list)) {
    if (take(part)) continue;
    const pieces = part.split(/\s+com\s+/);
    if (pieces.length < 2) {
      read.missing.push(part);
      continue;
    }
    for (const piece of pieces) if (!take(piece)) read.missing.push(piece);
  }
  const named = read.missing
    .map((name) => (leadingAmount(name)?.rest ?? name).replace(VAGUE, "").replace(ARTICLE, "").trim())
    .filter((name) => name.length > 1);
  return { ...read, missing: [...new Set(named)].slice(0, 6).map((name) => name.slice(0, 60)) };
}

/** Outros alimentos que aquele nome pode ser, para trocar com um toque; o atual vem primeiro. */
export function foodChoices(item: ChatAskItem, own: readonly FoodItem[], limit = 6): FoodItem[] {
  const said = item.said ?? friendlyName(item.food.name).label;
  const { groups } = searchFoods([...own, ...CATALOG_FOODS], singularWords(normalize(said)), { limit });
  const others = groups.flatMap((group, i) => (i ? [group.selected] : [group.selected, ...group.variants]));
  const label = (food: FoodItem) => normalize(food.name);
  const unique = [item.food, ...others].filter(
    (food, i, list) => !/\bcru[as]?\b/.test(label(food)) && list.findIndex((other) => other.id === food.id) === i,
  );
  return (unique[0]?.id === item.food.id ? unique : [item.food, ...unique]).slice(0, limit);
}

/** Troca o alimento de um item: a quantidade dita em gramas fica; a suposta vira a porção de casa do novo. */
export function swapFood(item: ChatAskItem, food: FoodItem): ChatAskItem {
  if (item.food.id === food.id) return item;
  return {
    ...item,
    food: { ...food },
    said: friendlyName(food.name).label.toLocaleLowerCase("pt-BR").slice(0, 60),
    grams: item.isGuess ? defaultPortion(food).grams : item.grams,
  };
}
