import type { ReactNode } from "react";

type Props = {
  percent: number | null;
  label: string;
  children: ReactNode;
};

const ARC = "M 20 100 A 80 80 0 0 1 180 100";
const STROKE = 10;

/** Medidor em meio círculo: o consumido no tomate do app sobre o trilho claro, com o número no centro. */
export function Gauge({ percent, label, children }: Props) {
  const clamped = percent === null ? 0 : Math.min(100, Math.max(0, percent));
  return (
    <div className="gauge" role="img" aria-label={label}>
      <svg viewBox="0 0 200 110" aria-hidden="true" focusable="false">
        <path d={ARC} fill="none" stroke="var(--wf-mesa-tomato-track)" strokeWidth={STROKE} strokeLinecap="round" />
        {clamped > 0 && (
          <path
            className="gauge-value"
            d={ARC}
            fill="none"
            stroke="var(--wf-mesa-tomato)"
            strokeWidth={STROKE}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100"
            strokeDashoffset={100 - clamped}
          />
        )}
      </svg>
      <div className="gauge-center">{children}</div>
    </div>
  );
}
