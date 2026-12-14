/** A fita na silhueta: onde ela passa e quanto estica por centímetro. Sem DOM: a web e o app usam a mesma conta. */
import { MEASURE_LINES } from "./body-metrics";
import type { TapeKey } from "./evolution-stage";

/** Recorte da silhueta (bodyViews): 100 × 224 a partir de (40, 4). */
const VIEW = { y: 4, height: 224 } as const;
/** Quanto o dedo anda para a medida mudar 1 cm. */
export const TAPE_PX_PER_CM = 6;
const MIN_WIDTH = 24;

/** Altura da fita e a largura do corpo ali, em px, para uma silhueta de `height` px. */
export function tapeEdges(key: TapeKey, height: number): { y: number; width: number } {
  const line = MEASURE_LINES[key];
  const scale = height / VIEW.height;
  return { y: (line.y - VIEW.y) * scale, width: (line.x2 - line.x1) * scale };
}

/** A fita nova em volta da última: a ponta anda junto com o dedo (metade da folga para cada lado). */
export const tapeWidth = (width: number, centimeters: number): number =>
  Math.max(MIN_WIDTH, width + centimeters * TAPE_PX_PER_CM * 2);
