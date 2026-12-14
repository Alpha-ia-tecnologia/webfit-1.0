import extraJson from "../data/extra-foods.json";
import foodsJson from "../data/foods.json";
import type { FoodItem } from "../types";
import { isTacoFood } from "./food-search";

/**
 * Catálogo de alimentos do app: a TACO inteira (foods.json, gerado da planilha oficial) e os preparos
 * que ela não tem, tirados da TBCA (USP/FoRC). Ficam em arquivos separados para a importação da TACO
 * continuar reproduzível; cada alimento leva a própria fonte.
 */

export const TACO_FOODS: readonly FoodItem[] = (foodsJson as FoodItem[]).filter(isTacoFood);
const TBCA_FOODS: readonly FoodItem[] = extraJson as FoodItem[];

export const CATALOG_FOODS: readonly FoodItem[] = [...TACO_FOODS, ...TBCA_FOODS];
export const TACO_TOTAL = TACO_FOODS.length;
export const TBCA_TOTAL = TBCA_FOODS.length;

/** Título da seção de resultados, com as tabelas que aparecem nela. */
export const catalogTitle = (foods: readonly Pick<FoodItem, "id">[]): string =>
  foods.every(isTacoFood) ? "Tabela TACO" : "Tabelas TACO e TBCA";

export const TACO_URL = "https://nepa.unicamp.br/categoria/taco/";
export const TBCA_URL = "https://www.tbca.net.br/";
