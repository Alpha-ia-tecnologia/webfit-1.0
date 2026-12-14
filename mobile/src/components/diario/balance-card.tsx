import { Pressable, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import Animated, { FadeInUp, FadeOut } from "react-native-reanimated";
import { adjustmentChipText, proteinChipText } from "@shared/lib/day";
import { balanceEquation } from "@shared/lib/diary-day";
import type { DailyTarget } from "@shared/lib/domain";
import { MACRO_ART } from "@shared/lib/food-art";
import { fmtNumber } from "@shared/lib/format";
import { macroBars, percentOf, type Totals } from "@shared/lib/today";
import { MacroSummary } from "@/components/hoje/macro-summary";
import { srOnly, webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { FoodArt } from "@/components/ui/food-art";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { MacroDonut } from "./macro-donut";

/** Altura da faixa que acompanha a rolagem. */
const BAND_HEIGHT = 48;
const BAND_ART = 18;
/** Até esta largura o número desce um degrau (o @media 359px do web). */
const NARROW_BELOW = 360;

type Props = {
  totals: Totals;
  goals: DailyTarget;
  hideCalories: boolean;
  /** "Balanço de hoje" no dia de hoje; "Balanço do dia" nos outros. */
  isToday?: boolean;
  onExplain: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/**
 * Balanço do dia no Diário (DIARIO-09, BalanceCard do web): "165 kcal restantes de 1.800", a barra do que já foi e os
 * macros do mesmo bloco do Hoje; tocar no número abre "Como calculamos". O ajuste dinâmico do dia aparece escrito
 * embaixo da barra, só quando houve. Com as calorias ocultas não há número de kcal nem explicação, só a proporção dos
 * macros.
 */
export function BalanceCard({ totals, goals, hideCalories, isToday = false, onExplain, onLayout }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isNarrow = useWindowDimensions().width < NARROW_BELOW;
  const equation = hideCalories ? null : balanceEquation(totals.calories, goals.calories);
  const percent = percentOf(totals.calories, goals.calories) ?? 0;
  // Delta do ajuste (kcal ou, sem ajuste de kcal, a proteína somada): informação, nunca alerta.
  const delta = adjustmentChipText(goals, { hideCalories, isToday }) ?? proteinChipText(goals.proteinBoost);
  const kcal = fmtNumber(equation ? equation.result : totals.calories);
  const words = !equation
    ? "kcal no dia"
    : equation.over
      ? `kcal acima de ${fmtNumber(equation.goal)}`
      : `kcal restantes de ${fmtNumber(equation.goal)}`;
  const line = (
    <>
      <AppText size={isNarrow ? fontSize["5xl"] : fontSize["6xl"]} lineHeight={isNarrow ? 36 : 44}>
        {kcal}
      </AppText>
      <AppText size={fontSize.lg} color={colors.muted}>
        {words}
      </AppText>
    </>
  );
  return (
    <View style={styles.balance} onLayout={onLayout} testID="diary-balance">
      <AppText accessibilityRole="header" style={srOnly}>
        {isToday ? "Balanço de hoje" : "Balanço do dia"}
      </AppText>
      {hideCalories ? null : (
        <View style={styles.left}>
          {equation ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${kcal} ${words}. Como calculamos`}
              {...webAttrs({ "aria-haspopup": "dialog" })}
              onPress={onExplain}
              testID="diary-left"
              style={({ pressed }) => [styles.leftLine, pressed && styles.pressed]}
            >
              {line}
            </Pressable>
          ) : (
            <View accessible accessibilityLabel={`${kcal} ${words}`} style={styles.leftLine} testID="diary-left">
              {line}
            </View>
          )}
          {equation ? (
            <View style={styles.bar} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden>
              {percent > 0 && <View style={[styles.barFill, { width: `${percent}%` }]} />}
            </View>
          ) : null}
        </View>
      )}
      {delta ? (
        <View accessible accessibilityLabel={goals.adjustmentNote ?? delta} testID="balance-delta">
          <AppText size={fontSize.md} color={colors.muted}>
            {delta}
          </AppText>
        </View>
      ) : null}
      {hideCalories && <MacroDonut macros={totals} />}
      <MacroSummary macros={macroBars(totals, goals)} />
    </View>
  );
}

/**
 * Faixa de 48 px, de borda a borda, que aparece quando o balanço sai da tela: o que resta (sem kcal com as calorias
 * ocultas) e os gramas de cada macro, no desenho dele. Repete o balanço, então fica fora do leitor de tela.
 */
export function BalanceBand({ totals, goals, hideCalories }: Omit<Props, "onExplain" | "onLayout" | "isToday">) {
  const styles = useStyles();
  const colors = useThemeColors();
  const equation = hideCalories ? null : balanceEquation(totals.calories, goals.calories);
  return (
    <Animated.View
      entering={FadeInUp.duration(200)}
      exiting={FadeOut.duration(150)}
      style={styles.band}
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      testID="diary-band"
    >
      {hideCalories ? null : (
        <AppText size={fontSize.xl} lineHeight={24} maxFontSizeMultiplier={1.2} numberOfLines={1} style={styles.bandKcal}>
          {fmtNumber(equation ? equation.result : totals.calories)}
          <AppText size={fontSize.base} lineHeight={24} color={colors.muted} maxFontSizeMultiplier={1.2}>
            {!equation ? " kcal" : equation.over ? " kcal acima" : " kcal restantes"}
          </AppText>
        </AppText>
      )}
      <View style={styles.bandMacros}>
        {macroBars(totals, goals).map((m) => (
          <View key={m.key} style={styles.bandMacro}>
            <FoodArt art={MACRO_ART[m.key]} size={BAND_ART} />
            <AppText size={fontSize.base} color={colors.muted} maxFontSizeMultiplier={1.2} numberOfLines={1}>
              {fmtNumber(m.value)} g
            </AppText>
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => ({
  /** A folga até a primeira linha do dia. */
  balance: { gap: 12, paddingBottom: 8 },
  left: { gap: 8 },
  leftLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8, minHeight: 44 },
  pressed: { opacity: 0.6 },
  bar: { height: 7, backgroundColor: colors.tomatoTrack, overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: colors.tomato },
  band: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    height: BAND_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.tableLine,
  },
  /** Em tela estreita ou com letra grande, quem cede espaço é a legenda, não os macros. */
  bandKcal: { flexShrink: 1 },
  bandMacros: { flexDirection: "row", gap: 12 },
  bandMacro: { flexDirection: "row", alignItems: "center", gap: 4 },
}));
