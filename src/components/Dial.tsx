import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { DIAL, dialAngle, dialArc, dialPoint, dialTurn, dialValue } from "../lib/dial";
import { tapFeedback } from "../lib/haptics";
import { dragProps, sliderKeys } from "./drag";
import "./Dial.css";

/**
 * Anel que se gira com o dedo para escolher um número; o miolo é de quem usa (um valor digitável, um prato). A alça
 * acompanha o dedo, o valor anda em passos, e ao soltar ela encaixa no passo. As setas do teclado andam um por vez.
 */
export function Dial({
  value,
  min,
  max,
  step,
  label,
  text,
  onChange,
  color = "var(--wf-mesa-fill)",
  disabled = false,
  children,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  label: string;
  /** O valor por extenso, para o leitor de tela. */
  text: string;
  onChange: (value: number) => void;
  color?: string;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const ring = useRef<SVGSVGElement>(null);
  const bounds = { min, max, step };
  /** O ângulo da alça enquanto o dedo a segura; solta, ela fica no valor. */
  const [held, setHeld] = useState<number | null>(null);
  const angle = held ?? dialAngle(value, bounds);
  const knob = dialPoint(angle);
  const put = (next: number) => {
    if (disabled || Math.abs(next - value) < step / 2) return;
    tapFeedback();
    onChange(next);
  };
  return (
    <div className="dial" style={{ "--dial": color } as CSSProperties}>
      <svg ref={ring} viewBox={`0 0 ${DIAL.size} ${DIAL.size}`}>
        <circle className="dial-track" cx={DIAL.center} cy={DIAL.center} r={DIAL.radius} />
        <path className="dial-arc" d={dialArc(angle)} />
        <g
          className="dial-knob"
          transform={`translate(${knob.x} ${knob.y})`}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={Number(value.toFixed(2))}
          aria-valuetext={text}
          aria-disabled={disabled || undefined}
          {...dragProps({
            onMove: (e) => {
              if (disabled || e.type === "pointerdown" || !ring.current) return;
              const box = ring.current.getBoundingClientRect();
              const next = dialTurn(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2, angle);
              setHeld(next);
              put(dialValue(next, bounds));
            },
            onEnd: () => setHeld(null),
          })}
          onKeyDown={sliderKeys((steps) =>
            put(Number.isFinite(steps) ? Math.min(max, Math.max(min, value + steps * step)) : steps > 0 ? max : min),
          )}
        >
          <circle className="dial-hit" r="30" />
          <circle className="dial-grip" r="15" />
          <path className="dial-lines" d="M-4-5v10M4-5v10" />
        </g>
      </svg>
      <div className="dial-center">{children}</div>
    </div>
  );
}
