import { HeartHandshake } from "@/components/ui/icons";
import { View } from "react-native";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/**
 * Faixa de eco depois de uma resposta-chave (.anamnese-echo; ex.: "O agente vai deixar amendoim
 * fora das sugestões"). A região viva fica sempre montada para anunciar quando o texto muda;
 * sem texto, nada aparece. `isCompact` (caneta): um pouco mais de respiro em cima.
 */
export function Echo({ text, isCompact = false }: { text: string | null; isCompact?: boolean }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View accessibilityLiveRegion="polite" aria-live="polite">
      {text ? (
        <View style={[styles.strip, isCompact && styles.compact]}>
          <View style={styles.icon}>
            <HeartHandshake size={16} color={colors.muted} />
          </View>
          <AppText size={fontSize.base} color={colors.muted} style={styles.text}>
            {text}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  strip: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 10 },
  compact: { marginTop: 12 },
  icon: { marginTop: 1 },
  text: { flex: 1, minWidth: 0 },
}));
