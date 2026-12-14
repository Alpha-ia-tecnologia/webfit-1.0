import { useLayoutEffect, useRef, useState } from "react";

/** Largura real de um elemento em px, para desenhar sem encolher o traço. */
export function useWidth<T extends HTMLElement>(initial = 358) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(Math.max(200, Math.round(el.clientWidth)));
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}
