import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { arcDash } from "../../lib/charts";
import { tapFeedback } from "../../lib/haptics";
import { WEEK_SPOTS, weekPlateAt, type WeekPlate } from "../../lib/one-table";
import { FoodArt } from "../FoodArt";

const CENTER = 43;
const RADIUS = 40;
const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Os últimos sete dias em sete pratos: o dedo passa por eles e o balão conta. */
export function WeekScene({ plates, selected, onSelect }: { plates: readonly WeekPlate[]; selected: number; onSelect: (index: number) => void }) {
  const scene = useRef<HTMLDivElement>(null);
  const pick = (index: number | null) => {
    if (index === null || index === selected) return;
    tapFeedback();
    onSelect(index);
  };
  const under = (event: PointerEvent) => {
    const box = scene.current!.getBoundingClientRect();
    pick(weekPlateAt(event.clientX - box.left, event.clientY - box.top, box.width, box.height));
  };
  const walk = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    pick(Math.max(0, Math.min(plates.length - 1, selected + step)));
  };
  return (
    <div
      ref={scene}
      className="week-scene"
      role="slider"
      tabIndex={0}
      aria-label="Dia da semana"
      aria-valuemin={1}
      aria-valuemax={plates.length}
      aria-valuenow={selected + 1}
      aria-valuetext={plates[selected]!.text}
      onKeyDown={walk}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        under(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons) under(event);
      }}
    >
      {plates.map(({ date, label, art, percent }, i) => (
        <div
          key={date}
          className="week-plate"
          data-on={i === selected || undefined}
          data-morph={i === selected || undefined}
          style={{ left: `${WEEK_SPOTS[i]!.x}%`, top: `${WEEK_SPOTS[i]!.y}%` }}
        >
          <svg viewBox="0 0 86 86" aria-hidden="true">
            <circle className="plate-rim-track" cx={CENTER} cy={CENTER} r={RADIUS} strokeWidth={4} />
            {percent !== null && percent > 0 && (
              <circle
                className="plate-rim-value"
                cx={CENTER}
                cy={CENTER}
                r={RADIUS}
                strokeWidth={4}
                strokeDasharray={arcDash(RADIUS, percent)}
                transform={`rotate(-90 ${CENTER} ${CENTER})`}
              />
            )}
          </svg>
          {art && <FoodArt art={art} />}
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}
