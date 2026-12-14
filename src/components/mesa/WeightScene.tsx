import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { shiftDate } from "../../lib/dates";
import {
  goalRange,
  goalWindow,
  stageNumber,
  weightDateAt,
  weightDays,
  weightStage,
} from "../../lib/evolution-stage";
import type { TrendPoint } from "../../lib/evolution";
import { tapFeedback } from "../../lib/haptics";
import type { Profile } from "../../types";
import { Phosphor } from "../icons";

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 7, PageDown: -7 };

/** A curva do peso: o prato vira o ponto que o dedo leva, e o balão diz o número. */
export function WeightScene({
  points,
  profile,
  today,
  date,
  text,
  onDate,
}: {
  points: readonly TrendPoint[];
  profile: Profile;
  today: string;
  date: string;
  /** O que o balão diz do dia escolhido. */
  text: string;
  onDate: (date: string) => void;
}) {
  const scene = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 390, height: 420 });
  useLayoutEffect(() => {
    const element = scene.current!;
    const read = () => setSize({ width: element.clientWidth || 390, height: element.clientHeight || 420 });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const { start, days } = weightDays(points, "tudo", today);
  const goal = goalRange(profile, today) ? (profile.targetWeight ?? null) : null;
  const eta = goal === null ? null : goalWindow(profile, goal, today);
  const curve = weightStage({ points, start, days, date, goal, eta, width, height });
  const pick = (next: string) => {
    if (next === date) return;
    tapFeedback();
    onDate(next);
  };
  const under = (event: PointerEvent) =>
    pick(weightDateAt(event.clientX - scene.current!.getBoundingClientRect().left, width, start, days, goal !== null));
  const walk = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const to = shiftDate(date, step);
    pick(to < start ? start : to > today ? today : to);
  };
  return (
    <div
      ref={scene}
      className="weight-scene"
      role="slider"
      tabIndex={0}
      aria-label="Dia da curva de peso"
      aria-valuemin={0}
      aria-valuemax={days - 1}
      aria-valuenow={Math.max(0, Math.round((Date.parse(date) - Date.parse(start)) / 86_400_000))}
      aria-valuetext={text}
      onKeyDown={walk}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        under(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons) under(event);
      }}
    >
      <svg width={width} height={height} aria-hidden="true">
        <path className="weight-area" d={curve.area} />
        {curve.cone && <path className="weight-cone" d={curve.cone} />}
        {curve.goalY !== null && <path className="weight-goal" d={`M0 ${curve.goalY}H${width}`} />}
        <path className="weight-line" pathLength={1} d={curve.line} />
        {curve.marks.map((mark) => (
          <circle key={mark.key} className="weight-mark" cx={mark.x + mark.width / 2} cy={mark.y + mark.height / 2} r={3.5} />
        ))}
        {curve.goalY !== null && goal !== null && (
          <text className="weight-goal-text" x={16} y={curve.goalY - 10}>
            {stageNumber("weight", goal)}
          </text>
        )}
        {eta && curve.goalY !== null && (
          <text className="weight-goal-text" x={Math.min(width - 44, curve.coneX)} y={curve.goalY + 24} textAnchor="middle">
            {eta.label}
          </text>
        )}
      </svg>
      <div className="weight-dot" data-morph style={{ left: curve.knob.x, top: curve.knob.y }}>
        <Phosphor name="scales" size={22} />
      </div>
    </div>
  );
}
