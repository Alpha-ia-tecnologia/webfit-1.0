import { Platform, View } from "react-native";
import type { ExpiryPill as Pill } from "@shared/lib/pantry-view";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** No web o nome completo vem do aria-label de uma imagem; no aparelho, do elemento acessível. */
const LABELLED = Platform.OS === "web" ? ({ role: "img" } as const) : ({ accessible: true } as const);

/**
 * Validade da linha: "2 dias" e "Venceu ontem" no fundo de aviso, "5 dias" / "3 meses" só em texto. O leitor de tela
 * ouve a frase completa (`label`, ou "Vence em 2 dias · 08/10").
 */
export function ExpiryPill({ pill, label, testID }: { pill: Pill; label?: string; testID?: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View
      {...LABELLED}
      accessibilityLabel={label ?? pill.full}
      testID={testID ?? `pantry-expiry-${pill.tone}`}
      style={[styles.pill, pill.tone !== "ok" && styles.notice]}
    >
      <AppText size={fontSize.base} color={pill.tone === "ok" ? colors.muted : colors.text} numberOfLines={1} style={styles.tabular}>
        {pill.compact}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  pill: { flexShrink: 0, minHeight: 26, justifyContent: "center" },
  notice: { paddingHorizontal: 9, borderRadius: 8, backgroundColor: colors.sunWash },
  tabular: { fontVariant: ["tabular-nums"] },
}));
