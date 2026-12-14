import { useCallback, useEffect, useRef, useState } from "react";
import { GLASS_ML, POUR_DELAY_MS, POUR_TICK_MS, pourNext } from "../lib/water-entry";

/** Segurar enche do zero; soltar para no volume alcançado. Vale no toque, no mouse e no teclado. */
export function usePour(onChange: (ml: number) => void) {
  const timer = useRef(0);
  const [isPouring, setPouring] = useState(false);
  const stop = useCallback(() => {
    window.clearTimeout(timer.current);
    setPouring(false);
  }, []);
  const start = () => {
    stop();
    let ml = 0;
    const tick = () => {
      setPouring(true);
      ml = pourNext(ml);
      onChange(ml);
      if (ml >= GLASS_ML) stop();
      else timer.current = window.setTimeout(tick, POUR_TICK_MS);
    };
    timer.current = window.setTimeout(tick, POUR_DELAY_MS);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { isPouring, start, stop };
}
