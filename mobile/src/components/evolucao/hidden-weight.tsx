import { Pressable, View } from "react-native";
import type { PhosphorName } from "@shared/design/phosphor";
import { BODY_PRIVACY_COPY, hiddenJourneyText } from "@shared/lib/body-privacy";
import type { NextWeighIn } from "@shared/lib/evolution";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";

/** "Ocultar números do corpo" (ESPACO-13): quantas pesagens e a próxima, sem peso, curva, meta nem variação. */
export function HiddenWeight({
  count,
  next,
  onWeighIns,
  onAdjust,
}: {
  count: number;
  /** Próxima pesagem sugerida; null em perfil calmo. */
  next: NextWeighIn | null;
  onWeighIns: () => void;
  onAdjust: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const actions: { icon: PhosphorName; label: string; onPress: () => void; opens?: "dialog" }[] = [
    { icon: "scales", label: BODY_PRIVACY_COPY.weighIns, onPress: onWeighIns, opens: "dialog" },
    { icon: "slidersHorizontal", label: BODY_PRIVACY_COPY.adjust, onPress: onAdjust },
  ];
  return (
    <View style={styles.box} testID="journey-hidden">
      <Phosphor name="eyeSlash" size={40} color={colors.muted} />
      <AppText align="center">{hiddenJourneyText(count)}</AppText>
      {next && (
        <AppText align="center" color={colors.muted}>
          {next.label}
        </AppText>
      )}
      <View style={styles.actions}>
        {actions.map((action) => (
          <Pressable
            key={action.label}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            {...webAttrs({ "aria-haspopup": action.opens })}
            onPress={action.onPress}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <Phosphor name={action.icon} size={22} color={colors.text} />
            <AppText>{action.label}</AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  box: { alignItems: "center", gap: 10, paddingTop: 44, paddingBottom: 24, paddingHorizontal: 16 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 18, rowGap: 4 },
  action: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  pressed: { opacity: 0.6 },
}));
