/** Anel que se gira: um número por volta, do alto no sentido do relógio. Sem DOM: a web e o app usam a mesma conta. */
export const DIAL = { size: 260, center: 130, radius: 112 } as const;
/** A volta útil é um pouco menor que a inteira, para o começo e o fim não se confundirem. */
const TURN = Math.PI * 1.86;

export interface DialBounds {
  min: number;
  max: number;
  step: number;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const snap = (value: number, { min, max, step }: DialBounds) =>
  Number(clamp(min + Math.round((value - min) / step) * step, min, max).toFixed(4));

export const dialAngle = (value: number, { min, max }: DialBounds): number =>
  clamp((value - min) / (max - min), 0, 1) * TURN;

export const dialPoint = (angle: number, radius: number = DIAL.radius): { x: number; y: number } => ({
  x: Number((DIAL.center + radius * Math.sin(angle)).toFixed(2)),
  y: Number((DIAL.center - radius * Math.cos(angle)).toFixed(2)),
});

/** Traço do alto até o ponto; vazio no começo. */
export function dialArc(angle: number): string {
  if (angle < 0.001) return "";
  const from = dialPoint(0);
  const to = dialPoint(angle);
  return `M${from.x} ${from.y}A${DIAL.radius} ${DIAL.radius} 0 ${angle > Math.PI ? 1 : 0} 1 ${to.x} ${to.y}`;
}

/**
 * O ângulo sob o dedo (dx e dy a partir do centro), saindo de `now`. Passar do alto para na ponta em vez de saltar para
 * a outra. Enquanto o dedo arrasta, a alça fica nesse ângulo; o valor é que anda em passos.
 */
export function dialTurn(dx: number, dy: number, now: number): number {
  let angle = Math.atan2(dx, -dy);
  if (angle < 0) angle += Math.PI * 2;
  if (Math.abs(angle - now) > Math.PI) return now > Math.PI ? TURN : 0;
  return Math.min(angle, TURN);
}

/** O valor do passo mais próximo do ângulo. */
export const dialValue = (angle: number, bounds: DialBounds): number =>
  snap(bounds.min + (angle / TURN) * (bounds.max - bounds.min), bounds);

/** Janela do anel em volta de um valor: `reach` para cada lado, em números inteiros. */
export function dialWindow(value: number, reach: number, limits: { min: number; max: number }): { min: number; max: number } {
  const middle = Math.round(value);
  const min = clamp(middle - reach, limits.min, limits.max - reach * 2);
  return { min, max: min + reach * 2 };
}
