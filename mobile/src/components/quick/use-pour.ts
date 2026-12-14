import { useEffect, useRef, useState } from "react";
import { GLASS_ML, POUR_DELAY_MS, POUR_TICK_MS, pourNext } from "@shared/lib/water-entry";

/**
 * Segurar enche do zero; soltar para no volume alcançado (usePour do web). `delayMs` é a espera que separa segurar de
 * tocar; 0 quando o gesto já esperou.
 */
export function usePour(onChange: (ml: number) => void, delayMs: number = POUR_DELAY_MS) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [isPouring, setPouring] = useState(false);
  const stop = () => {
    clearTimeout(timer.current);
    setPouring(false);
  };
  const start = () => {
    stop();
    let ml = 0;
    const tick = () => {
      setPouring(true);
      ml = pourNext(ml);
      onChange(ml);
      if (ml >= GLASS_ML) stop();
      else timer.current = setTimeout(tick, POUR_TICK_MS);
    };
    timer.current = setTimeout(tick, delayMs);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return { isPouring, start, stop };
}
