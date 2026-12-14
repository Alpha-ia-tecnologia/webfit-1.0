import { useRef, type MouseEvent } from "react";
import { useApp } from "../../lib/context";
import type { ManualGoals } from "../../lib/domain";
import { tapFeedback } from "../../lib/haptics";
import { CUPS_MIN, cupsToMl, waterCups } from "../../lib/space-face";
import { dragProps, sliderKeys } from "../drag";
import { Phosphor } from "../icons";

const LABEL = "Meta de água";

/** Meta de água em copos de 250 ml: deslizar o dedo enche ou esvazia. */
export function WaterGoal({
  draft,
  onChange,
  onSave,
}: {
  draft: Partial<ManualGoals>;
  onChange: (goals: Partial<ManualGoals>, isHeld?: boolean) => void;
  onSave: () => void;
}) {
  const { state } = useApp();
  const track = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const profile = { ...state.profile!, ...draft };
  const cups = waterCups(profile);
  if (!cups) return null;
  const put = (count: number, isHeld: boolean) => {
    const manualWater = cupsToMl(count, cups.count);
    if (manualWater === profile.manualWater) return;
    tapFeedback();
    onChange({ manualWater }, isHeld);
  };
  const under = (clientX: number) => {
    const box = track.current!.getBoundingClientRect();
    return Math.ceil(((clientX - box.left) / box.width) * cups.count);
  };
  const glasses = Array.from({ length: cups.count }, (_, i) => <i key={i} className={i < cups.filled ? "is-full" : undefined} />);
  return (
    <div className="water-goal">
      <Phosphor name="drop" size={28} />
      {cups.canSlide ? (
        <div
          ref={track}
          className="water-cups"
          role="slider"
          tabIndex={0}
          aria-label={LABEL}
          aria-valuemin={CUPS_MIN}
          aria-valuemax={cups.count}
          aria-valuenow={cups.filled}
          aria-valuetext={cups.speech}
          // Rolar a página com o dedo em cima não muda nada: só deslizar de lado ou tocar.
          {...dragProps({
            onMove: (e) => {
              if (e.type === "pointerdown") return;
              isDragging.current = true;
              put(under(e.clientX), true);
            },
            onEnd: () => {
              if (isDragging.current) onSave();
              isDragging.current = false;
            },
          })}
          onClick={(e: MouseEvent) => put(under(e.clientX), false)}
          onKeyDown={sliderKeys((steps) =>
            put(Number.isFinite(steps) ? cups.filled + steps : steps > 0 ? cups.count : CUPS_MIN, false),
          )}
        >
          {glasses}
        </div>
      ) : (
        <div className="water-cups is-still" role="img" aria-label={`${LABEL}: ${cups.speech}`}>
          {glasses}
        </div>
      )}
      <strong aria-hidden="true">{cups.text}</strong>
    </div>
  );
}
