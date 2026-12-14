import { useRef, type KeyboardEvent } from "react";
import { tapFeedback } from "../../lib/haptics";
import { dialShare, dialValue, rimPoint, rimShareAt, TABLE_PLATE, type DialRange } from "../../lib/one-table";

const { size } = TABLE_PLATE;
const STEPS: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 };

/** A ponta da borda do prato: gira com o dedo ou com as setas. */
export function RimKnob({
  value,
  range,
  label,
  text,
  onChange,
  onRelease,
}: {
  value: number;
  range: DialRange;
  label: string;
  text: string;
  /** `isHeld`: o dedo ainda está na borda. */
  onChange: (value: number, isHeld: boolean) => void;
  onRelease?: () => void;
}) {
  const knob = useRef<HTMLDivElement>(null);
  const isHeld = useRef(false);
  const share = dialShare(value, range);
  const at = rimPoint(share);
  const move = (next: number, held: boolean) => {
    if (next === value) return;
    tapFeedback();
    onChange(next, held);
  };
  const release = () => {
    if (!isHeld.current) return;
    isHeld.current = false;
    onRelease?.();
  };
  const turnKey = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    const to = event.key === "Home" ? range.min : event.key === "End" ? range.max : step ? value + step * range.step : null;
    if (to === null) return;
    event.preventDefault();
    move(Math.round(Math.max(range.min, Math.min(range.max, to)) * 100) / 100, false);
  };
  return (
    <div
      ref={knob}
      className="plate-knob"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      aria-valuenow={value}
      aria-valuetext={text}
      style={{ left: `${(at.x / size) * 100}%`, top: `${(at.y / size) * 100}%` }}
      onKeyDown={turnKey}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        isHeld.current = true;
      }}
      onPointerMove={(event) => {
        const plate = knob.current?.parentElement?.getBoundingClientRect();
        if (!isHeld.current || !plate) return;
        const dx = event.clientX - plate.left - plate.width / 2;
        const dy = event.clientY - plate.top - plate.height / 2;
        move(dialValue(rimShareAt(dx, dy, share), range), true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    />
  );
}
