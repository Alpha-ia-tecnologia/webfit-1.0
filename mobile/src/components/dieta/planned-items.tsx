import { macroEstimate, plateGroups, type ResolvedItem } from "@shared/lib/taco-match";
import { MacroSplitBar, MiniPlate, TagPill } from "@/components/ui";

/** Selo (nunca vermelho) de item que coincide com a alergia declarada. */
export function AllergenBadge() {
  return <TagPill label="Possível alérgeno" tone="amber" />;
}

/**
 * Estimativa de uma sugestão, sempre recalculada pela TACO: barra P/C/G com cobertura suficiente;
 * em perfil sensível, o prato com os grupos presentes no lugar dos números; senão, nada.
 */
export function PlannedEstimate({ resolved, sensitive }: { resolved: readonly ResolvedItem[]; sensitive: boolean }) {
  if (sensitive) {
    const groups = plateGroups(resolved);
    return groups.length ? <MiniPlate groups={groups} /> : null;
  }
  const { share, source } = macroEstimate(resolved);
  return share ? <MacroSplitBar share={share} source={source} /> : null;
}
