import { useSyncExternalStore } from "react";

/** Largura em que a navegação vai para a barra de baixo (BottomNav.css). */
const PHONE = "(max-width: 800px)";
const subscribe = (notify: () => void) => {
  const query = matchMedia(PHONE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

export const useIsPhone = (): boolean => useSyncExternalStore(subscribe, () => matchMedia(PHONE).matches);
