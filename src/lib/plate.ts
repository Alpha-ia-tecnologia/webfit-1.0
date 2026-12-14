/**
 * A cor da mesa em cada hora, os lugares das refeições num prato visto de cima
 * e o copo que enche com a água. Só conta e geometria, sem DOM: a web e o app desenham a partir daqui.
 */
import { dayPeriod, type DayPeriodKey } from "./diary-day";

/** O jogo americano do Hoje acompanha a hora; o Diário não tem um ("papel"). */
export type TableKey = DayPeriodKey | "papel";
export const tableAt = (time: string): TableKey => dayPeriod(time).key;

/* ---------- geometria, num quadro de 300 × 300 ---------- */

export const PLATE = {
  size: 300,
  center: 150,
  /** Borda do prato e o lugar de cada refeição. */
  rim: 148,
  sliceRadius: 122,
  /** Os alimentos ficam nesta distância do centro, afastados por tantos graus. */
  artRadius: 120,
  artGap: 18,
} as const;
/** Vão entre lugares vizinhos, em graus. */
const SLICE_GAP = 5;
const FULL = 360;
/** Onde o copo cobre a borda do prato: a direção dele e metade do trecho coberto, em graus. */
const CUP_AT = 118;
const CUP_HALF = 23;

/** Com muitas refeições, dois alimentos em cada lugar, para um não encostar no outro. */
const artLimit = (count: number) => (count > 6 ? 2 : 3);

const point = (radius: number, degrees: number) => {
  const angle = ((degrees - 90) * Math.PI) / 180;
  return { x: PLATE.center + radius * Math.cos(angle), y: PLATE.center + radius * Math.sin(angle) };
};
const pair = ({ x, y }: { x: number; y: number }) => `${x.toFixed(2)} ${y.toFixed(2)}`;
const arc = (radius: number, from: number, to: number) =>
  `M${pair(point(radius, from))}A${radius} ${radius} 0 ${to - from > 180 ? 1 : 0} 1 ${pair(point(radius, to))}`;

/** Distância entre duas direções, de 0 a 180 graus. */
const apart = (a: number, b: number) => {
  const turn = Math.abs(a - b) % FULL;
  return Math.min(turn, FULL - turn);
};

/**
 * Giro do prato, em graus: o primeiro lugar sai do alto o mínimo necessário para o copo cobrir o menor pedaço
 * possível de uma refeição. Depende só de quantas são, então nada muda de lugar quando a pessoa registra.
 */
export function plateTurn(count: number): number {
  if (count <= 1) return 0;
  const size = FULL / count;
  const clear = CUP_HALF + ((artLimit(count) - 1) / 2) * PLATE.artGap;
  const covered = (turn: number) =>
    Math.max(...Array.from({ length: count }, (_, i) => Math.max(0, clear - apart(turn + i * size, CUP_AT))));
  let best = 0;
  for (let turn = 1; turn <= size / 2; turn++)
    for (const candidate of [turn, -turn]) if (covered(candidate) < covered(best) - 0.01) best = candidate;
  return best;
}

export interface SliceArc {
  /** Faixa do toque e do foco da refeição. */
  path: string;
  /** Meio e abertura do lugar, em graus a partir do alto. */
  middle: number;
  sweep: number;
}

/** Lugares das refeições, o dia girando no sentido do relógio. */
export function sliceArcs(count: number): SliceArc[] {
  if (count <= 0) return [];
  const size = FULL / count;
  const turn = plateTurn(count);
  return Array.from({ length: count }, (_, i) => {
    const middle = turn + i * size;
    const half = (size - SLICE_GAP) / 2;
    return { path: arc(PLATE.sliceRadius, middle - half, middle + half), middle, sweep: half * 2 };
  });
}

/** Centro de cada alimento da refeição, em % do lado do prato. */
export function artSpots(middle: number, count: number): { left: number; top: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const { x, y } = point(PLATE.artRadius, middle + (i - (count - 1) / 2) * PLATE.artGap);
    return { left: (x / PLATE.size) * 100, top: (y / PLATE.size) * 100 };
  });
}

/** Raio da água no copo visto de cima (0 a 1): a área cresce junto com o volume. */
export function cupLevel(ml: number, goalMl: number | null): number {
  if (ml <= 0) return 0;
  if (goalMl === null || goalMl <= 0) return Math.SQRT1_2;
  return Math.sqrt(Math.min(1, ml / goalMl));
}
