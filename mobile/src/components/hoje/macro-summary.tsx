import { useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { MACRO_ART } from "@shared/lib/food-art";
import { fmtNumber } from "@shared/lib/format";
import type { macroBars } from "@shared/lib/today";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { FoodArt } from "@/components/ui/food-art";
import { CountUp, useCountUp } from "@/components/ui/metric";
import { makeStyles, useTheme } from "@/theme/theme";
import { fontSize, themeMacroColor } from "@/theme/tokens";

export type MacroValue = ReturnType<typeof macroBars>[number];

const NARROW_BELOW = 360;
const goalText = (macro: MacroValue) => (macro.goal !== null ? ` de ${fmtNumber(macro.goal)} g` : " g");

function MacroColumn({ macro, isNamed, isNarrow, onPress }: { macro: MacroValue; isNamed: boolean; isNarrow: boolean; onPress: () => void }) {
  const styles = useStyles();
  const { scheme, colors } = useTheme();
  const percent = useCountUp(macro.percent) ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${macro.label}: ${fmtNumber(macro.value)}${goalText(macro)}`}
      accessibilityState={{ expanded: isNamed }}
      {...webAttrs({ "aria-expanded": isNamed })}
      onPress={onPress}
      testID={`macro-${macro.key}`}
      style={({ pressed }) => [styles.macro, pressed && styles.pressed]}
    >
      <View style={[styles.head, isNarrow && styles.headNarrow]}>
        <FoodArt art={MACRO_ART[macro.key]} size={isNarrow ? 24 : 28} />
        <AppText size={fontSize.xl} lineHeight={24} numberOfLines={1} maxFontSizeMultiplier={1.3}>
          <CountUp value={macro.value} />
          <AppText size={fontSize.base} lineHeight={24} color={colors.muted} maxFontSizeMultiplier={1.3}>
            {" g"}
          </AppText>
        </AppText>
      </View>
      <View style={styles.bar}>
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: themeMacroColor(scheme)[macro.key] }]} />
      </View>
      {isNamed ? (
        <View>
          <AppText size={fontSize.sm} lineHeight={16.5}>
            {macro.label}
          </AppText>
          {macro.goal !== null ? (
            <AppText size={fontSize.sm} lineHeight={16.5} color={colors.muted}>
              de {fmtNumber(macro.goal)} g
            </AppText>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Proteína, carboidratos e gorduras do dia, no Hoje e no Diário (MacroSummary do web): um alimento que representa cada
 * um, os gramas e a barra até a meta. O nome e a meta aparecem ao tocar; o leitor de tela sempre os diz.
 */
export function MacroSummary({ macros }: { macros: MacroValue[] }) {
  const styles = useStyles();
  const isNarrow = useWindowDimensions().width < NARROW_BELOW;
  const [isNamed, setNamed] = useState(false);
  return (
    <View style={[styles.macros, isNarrow && styles.macrosNarrow]} role="group" aria-label="Macronutrientes do dia">
      {macros.map((macro) => (
        <MacroColumn key={macro.key} macro={macro} isNamed={isNamed} isNarrow={isNarrow} onPress={() => setNamed(!isNamed)} />
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  macros: { flexDirection: "row", gap: 16 },
  macrosNarrow: { gap: 10 },
  macro: { flex: 1, minWidth: 0, gap: 8, paddingVertical: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  headNarrow: { gap: 5 },
  bar: { height: 4, backgroundColor: colors.tableLine, overflow: "hidden" },
  fill: { height: "100%" },
  pressed: { opacity: 0.7 },
}));
