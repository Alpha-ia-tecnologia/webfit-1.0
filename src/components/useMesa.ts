import { useLayoutEffect } from "react";
import { localTime } from "../lib/domain";
import { tableAt, type TableKey } from "../lib/plate";
import type { ScreenType } from "../types";

/**
 * A mesa veste o app inteiro: o <html> já nasce com `data-mesa="papel"` (index.html). Só o Hoje tem jogo americano,
 * e ele muda de cor com a hora: manhã, tarde ou noite.
 */
export function useMesa(screen: ScreenType | null): void {
  const table: TableKey = screen === "hoje" ? tableAt(localTime()) : "papel";
  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-mesa", table);
  }, [table]);
}
