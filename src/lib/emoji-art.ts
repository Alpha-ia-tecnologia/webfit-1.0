/**
 * O que a tela desenha no lugar de um emoji guardado nos dados (opções da anamnese, despensa, receitas, respostas do
 * agente): comida vira o desenho Noto e o resto, o ícone fino do app. O emoji em si nunca aparece: cada aparelho tem
 * os seus, e eles não combinam com os desenhos do app.
 */
import type { PhosphorName } from "../design/phosphor";
import { artOfEmoji, type FoodArt } from "./food-art";

const ICON_OF_EMOJI: Record<string, PhosphorName> = {
  "🚶": "personSimpleWalk",
  "🏃": "personSimpleRun",
  "🏋️": "barbell",
  "🤸": "personSimpleThrow",
  "🏁": "flagCheckered",
  "🚴": "personSimpleBike",
  "🏊": "personSimpleSwim",
  "🧘": "personSimpleTaiChi",
  "💃": "musicNotes",
  "⚽": "soccerBall",
  "🥋": "boxingGlove",
  "💉": "syringe",
  "🩹": "bandaids",
  "🧪": "flask",
  "⏱️": "timer",
  "⚠️": "warning",
  "💧": "drop",
  "🍽️": "forkKnife",
};

export type EmojiArt = { food: FoodArt } | { icon: PhosphorName };

/** null quando o emoji não tem desenho (o agente pode mandar qualquer um): a tela fica só com o texto. */
export function emojiArt(emoji: string): EmojiArt | null {
  const food = artOfEmoji(emoji);
  if (food) return { food };
  const icon = ICON_OF_EMOJI[emoji];
  return icon ? { icon } : null;
}
