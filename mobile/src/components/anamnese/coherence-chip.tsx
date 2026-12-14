import { Info } from "@/components/ui/icons";
import { View } from "react-native";
import { AppText, Button } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

type Props = {
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
};

/**
 * Aviso de coerência entre respostas (.coherence-chip): tom neutro, nunca bloqueia e, quando há
 * correção simples, oferece o botão ("Usar 8 h", "Incluir nos medicamentos", "Ajustar à meta").
 */
export function CoherenceChip({ text, actionLabel, onAction, testID }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View testID={testID} role="status" accessibilityLiveRegion="polite" style={[styles.chip, !(actionLabel && onAction) && styles.chipPlain]}>
      <View style={styles.row}>
        <View style={styles.icon}>
          <Info size={18} color={colors.text} />
        </View>
        <AppText size={fontSize.md} style={styles.text}>
          {text}
        </AppText>
      </View>
      {actionLabel && onAction ? <Button label={actionLabel} variant="text" onPress={onAction} style={styles.action} /> : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  chip: { gap: 2, paddingTop: 12, paddingBottom: 4, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.wash },
  chipPlain: { paddingBottom: 12 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  icon: { marginTop: 1 },
  text: { flex: 1, minWidth: 0 },
  action: { marginLeft: 26 },
}));
