import { View } from "react-native";
import type { InsightChip } from "@shared/lib/progress-insights";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/**
 * Destaques calculados (EVOL-06): "94% da meta", "6 de 7 dias" numa lista com nome
 * ("Destaques de Água"). O texto curto fica à vista; o leitor de tela ouve a frase completa.
 * Nenhuma cor de julgamento: acima de 100% é o mesmo texto neutro.
 */
export function InsightChips({ chips, label }: { chips: readonly InsightChip[]; label: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  if (!chips.length) return null;
  return (
    <View role="list" aria-label={label} style={styles.list}>
      {chips.map((chip) => (
        <View key={chip.key} role="listitem" style={styles.chip}>
          <AppText size={fontSize.md} color={colors.muted} style={styles.text} aria-hidden>
            {chip.text}
          </AppText>
          <AppText style={srOnly}>{chip.aria}</AppText>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  list: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 4 },
  // Num mini gráfico estreito (150 pt), a pílula mais longa quebra a linha em vez de passar da borda.
  chip: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" },

  text: { flexShrink: 1, fontVariant: ["tabular-nums"] },
}));
