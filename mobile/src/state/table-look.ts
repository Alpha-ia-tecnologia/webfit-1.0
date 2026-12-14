import { localTime } from "@shared/lib/domain";
import { tableAt, type TableKey } from "@shared/lib/plate";

/** A mesa de cada aba: no Hoje, a da hora; no Diário, a lisa. As outras abas seguem com o tema do app (null). */
export function tableOf(pathname: string, clock: Date): TableKey | null {
  if (pathname === "/") return tableAt(localTime(clock));
  return pathname === "/diario" ? "papel" : null;
}
