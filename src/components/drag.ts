import type { KeyboardEvent, PointerEvent } from "react";

interface DragOptions {
  onStart?: (event: PointerEvent<HTMLElement | SVGElement>) => void;
  onMove: (event: PointerEvent<HTMLElement | SVGElement>) => void;
  onEnd?: () => void;
}

/** Arraste com o dedo, o mouse ou a caneta: o elemento segura o ponteiro até soltar, mesmo fora dele. */
export function dragProps({ onStart, onMove, onEnd }: DragOptions) {
  return {
    onPointerDown: (event: PointerEvent<HTMLElement | SVGElement>) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      onStart?.(event);
      onMove(event);
    },
    onPointerMove: (event: PointerEvent<HTMLElement | SVGElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) onMove(event);
    },
    onLostPointerCapture: () => onEnd?.(),
  };
}

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 };

/** Setas e Page Up/Down de um controle `role="slider"`; Home e End vão às pontas. */
export function sliderKeys(onStep: (steps: number) => void) {
  return (event: KeyboardEvent) => {
    const steps = event.key === "Home" ? -Infinity : event.key === "End" ? Infinity : STEPS[event.key];
    if (steps === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    onStep(steps);
  };
}
