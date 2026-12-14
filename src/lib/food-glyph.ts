/**
 * Emoji de alimentos (Registrar refeição, Dieta, Despensa e respostas do agente).
 * Só enfeite: o texto ao lado sempre diz o que é, então `null` vira o ícone da refeição.
 * Leve de propósito (sem a Tabela TACO).
 */
import type { FoodItem } from "../types";
import { foodEmoji } from "./food-search";

/** O que foodEmoji devolve quando nada casa (etiqueta genérica): aqui vira null. */
const GENERIC_EMOJI = "🏷️";
/** Palavras curtas ("de", "com", "pão") não bastam para achar o alimento por palavra solta. */
const MIN_WORD_LENGTH = 4;

const known = (emoji: string) => (emoji === GENERIC_EMOJI ? null : emoji);

/** Emoji de um alimento da TACO (ou da pessoa): pelo nome, depois pela categoria; null sem nenhum. */
export function glyphForFood(food: Pick<FoodItem, "name" | "category">): string | null {
  return known(foodEmoji(food));
}

/**
 * Emoji de um nome livre (despensa, plano, sugestão do agente): o nome inteiro e, sem acerto,
 * cada palavra no singular ("Ovos caipiras" → 🥚). null quando nada casa.
 */
export function glyphForName(name: string): string | null {
  const direct = known(foodEmoji({ name, category: "" }));
  if (direct) return direct;
  for (const word of name.split(/[^\p{L}]+/u)) {
    if (word.length < MIN_WORD_LENGTH) continue;
    const emoji = known(foodEmoji({ name: word.replace(/s$/i, ""), category: "" }));
    if (emoji) return emoji;
  }
  return null;
}
