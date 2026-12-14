import type { CSSProperties } from "react";
import { Syringe } from "../icons";
import { arcDash, circumference, ringSegments } from "../../lib/charts";
import type { NextDose, NextDoseText } from "../../lib/treatment";
import "./NextDoseRing.css";

const VIEW = 88;
const RING_RADIUS = 38;
const RING_CENTER = 44;
const RING_GAP = 4;
const STROKE = 5;
/** Intervalos de 2 a 14 dias viram segmentos (um por dia); os outros, um arco contínuo. */
const SEGMENT_MIN = 2;
const SEGMENT_MAX = 14;
const ROTATE = `rotate(-90 ${RING_CENTER} ${RING_CENTER})`;
const FG = "var(--wf-tone-medication-fg)";
const TRACK = "var(--wf-border-soft)";

type Props = {
  next: NextDose;
  text: NextDoseText;
  /**
   * segments: um traço por dia do intervalo (Hoje) · arc: arco contínuo com o número maior (Seringa).
   */
  variant?: "segments" | "arc";
  /** Lado em px (o desenho escala). Hoje 78–88; Seringa 90–96. */
  size?: number;
  /** data-testid: "next-dose-ring" (Hoje) ou "next-application-ring" (Seringa). */
  testId?: string;
};

/**
 * Anel da próxima dose estimada (contagem regressiva): nunca vermelho nem âmbar, mesmo depois da
 * data. O nome acessível (text.aria) diz "estimada" e o dia do ciclo. Sem dose no desenho.
 */
export function NextDoseRing({ next, text, variant = "segments", size = VIEW, testId = "next-dose-ring" }: Props) {
  const isArc = variant === "arc";
  const isSegmented = !isArc && next.intervalDays >= SEGMENT_MIN && next.intervalDays <= SEGMENT_MAX;
  const filled = Math.min(next.elapsedDays, next.intervalDays);
  const c = circumference(RING_RADIUS);
  const style = { "--dose-ring-size": `${size}px` } as CSSProperties;
  return (
    <div
      className={isArc ? "dose-ring is-arc" : "dose-ring"}
      style={style}
      role="img"
      aria-label={text.aria}
      data-testid={testId}
    >
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true" focusable="false">
        {isSegmented ? (
          ringSegments(RING_RADIUS, next.intervalDays, RING_GAP).map((segment, i) => (
            <circle key={i} className={i < filled ? "dose-ring-fill" : "dose-ring-track"} cx={RING_CENTER} cy={RING_CENTER}
              r={RING_RADIUS} fill="none" strokeWidth={STROKE} strokeLinecap="butt" stroke={i < filled ? FG : TRACK}
              strokeDasharray={`${segment.length} ${c}`} strokeDashoffset={segment.offset} transform={ROTATE} />
          ))
        ) : (
          <>
            <circle className="dose-ring-track" cx={RING_CENTER} cy={RING_CENTER} r={RING_RADIUS} fill="none"
              strokeWidth={STROKE} stroke={TRACK} />
            {next.progress > 0 && (
              <circle className="dose-ring-fill" cx={RING_CENTER} cy={RING_CENTER} r={RING_RADIUS} fill="none"
                strokeWidth={STROKE} strokeLinecap="round" stroke={FG}
                strokeDasharray={arcDash(RING_RADIUS, next.progress)} transform={ROTATE} />
            )}
          </>
        )}
      </svg>
      <span className="dose-ring-center">
        {text.ring ? (
          <>
            <strong className={text.unit ? "" : "is-word"}>{text.ring}</strong>
            {text.unit && <small>{text.unit}</small>}
          </>
        ) : (
          <Syringe size={24} aria-hidden="true" />
        )}
      </span>
    </div>
  );
}
