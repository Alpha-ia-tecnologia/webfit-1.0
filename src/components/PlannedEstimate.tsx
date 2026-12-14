import { macroEstimate, plateGroups, type ResolvedItem } from "../lib/taco-match";
import { MacroSplitBar } from "./MacroSplitBar";
import { MiniPlate } from "./MiniPlate";
import "./Plate.css";

/**
 * Estimativa de uma sugestão: barra de macros pela TACO (com cobertura suficiente) ou, em perfil
 * sensível, o prato com os grupos presentes. Sem dados suficientes, nada aparece.
 */
export function PlannedEstimate({
  resolved,
  sensitive,
}: {
  resolved: readonly ResolvedItem[];
  sensitive: boolean;
}) {
  if (sensitive) {
    const groups = plateGroups(resolved);
    return groups.length ? <MiniPlate groups={groups} /> : null;
  }
  const { share, source } = macroEstimate(resolved);
  return share ? <MacroSplitBar share={share} source={source} /> : null;
}
