import { Ban, ChefHat, Info, Leaf, Sparkles, Stethoscope, Target, type AppIcon } from "@/components/ui/icons";
import { useState, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { macroShare } from "@shared/lib/diary-day";
import type { DietChip } from "@shared/lib/diet";
import { fmtNumber } from "@shared/lib/format";
import { partLine, type PlanEnergy } from "@shared/lib/plan-energy";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText, IconButton, MacroBar } from "@/components/ui";
import { CountUp } from "@/components/ui/metric";
import { makeStyles, useTheme } from "@/theme/theme";
import { fontSize, themeMacroColor } from "@/theme/tokens";
import { PlanEnergyBar } from "./plan-energy-bar";

const CHIP_ICON: Record<DietChip["kind"], AppIcon> = {
  goal: Target,
  allergy: Ban,
  pattern: Leaf,
  time: ChefHat,
  professional: Stethoscope,
};
/** "30 min para cozinhar" → "30 min" visível; o resto só para leitores de tela. */
const TIME_TAIL = " para cozinhar";

/** Metas do dia (dailyTargets): kcal e macros em gramas. */
export interface DayGoal {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

/** Abaixo desta largura (o @media 359px do web) o número grande desce um degrau. */
const NARROW_BELOW_WIDTH = 360;
const MACROS = [
  { key: "protein", name: "Proteínas" },
  { key: "carbs", name: "Carboidratos" },
  { key: "fat", name: "Gorduras" },
] as const;

type Props = {
  hasPlan: boolean;
  /** "hoje", "ontem", "há 3 dias" (data do plano). */
  updatedAt: string | null;
  /** Metas do dia; null no perfil sensível (sem números nem barra). */
  goal: DayGoal | null;
  hideCalories: boolean;
  /** A parte de cada refeição no gasto do dia; null sem conta confiável ou sem calorias à mostra. */
  energy: PlanEnergy | null;
  chips: readonly DietChip[];
  /** Linha "2 de 5 refeições hoje" com os horários (só com plano estruturado de hoje). */
  progress: ReactNode;
  /** Conteúdo do (i) "Sobre esta dieta": resumo, nota dos horários e o aviso educativo. */
  about: ReactNode;
  /** Avisos (consentimento, agente) e, sem plano, os botões de gerar. */
  children?: ReactNode;
};

/**
 * Cabeçalho do dia da dieta (PlanDayHeader do web): quem fez e quando, a meta do dia em número grande com a barra
 * dos macros, o que ela considera e a linha "2 de 5 refeições hoje". Números só das metas (dailyTargets) e do diário; nada com calorias ocultas nem no perfil sensível.
 */
export function PlanDayHeader({ hasPlan, updatedAt, goal, hideCalories, energy, chips, progress, about, children }: Props) {
  const styles = useStyles();
  const { scheme, colors } = useTheme();
  const macroColors = themeMacroColor(scheme);
  const isNarrow = useWindowDimensions().width < NARROW_BELOW_WIDTH;
  /** Refeição tocada na barra: o número grande passa a ser o dela. */
  const [pickedIndex, setPicked] = useState<number | null>(null);
  const picked = energy?.parts.find((part) => part.index === pickedIndex) ?? null;
  const [isInfoOpen, setInfoOpen] = useState(false);
  const grams =
    goal && goal.protein !== null && goal.carbs !== null && goal.fat !== null
      ? { protein: goal.protein, carbs: goal.carbs, fat: goal.fat }
      : null;
  const share = grams ? macroShare(grams) : null;
  const kcal = goal && !hideCalories ? goal.calories : null;
  const hasGoal = kcal !== null || grams !== null;
  return (
    <View style={styles.root}>
      <View style={styles.top}>
        {hasPlan ? (
          <>
            <Sparkles size={15} color={colors.muted} />
            <View style={styles.byline}>
              <AppText size={fontSize.base} color={colors.muted}>
                Feita pelo seu agente
              </AppText>
              {updatedAt ? (
                <AppText size={fontSize.base} color={colors.muted}>
                  {`· atualizada ${updatedAt}`}
                </AppText>
              ) : null}
            </View>
          </>
        ) : null}
        <View style={styles.info}>
          <IconButton icon={Info} variant="soft" accessibilityLabel="Sobre esta dieta" expanded={isInfoOpen} onPress={() => setInfoOpen(!isInfoOpen)} />
        </View>
      </View>
      <AppText heading size={fontSize["3xl"]} accessibilityRole="header" style={hasPlan ? srOnly : undefined}>
        {hasPlan ? "Seu plano de refeições" : "Um plano que considera você"}
      </AppText>
      {hasPlan ? null : (
        <AppText size={fontSize.lg} color={colors.muted} style={styles.lede}>
          Refeições, porções e trocas a partir da sua anamnese.
        </AppText>
      )}
      {isInfoOpen ? <View style={styles.about}>{about}</View> : null}
      {hasPlan && hasGoal ? (
        <View style={styles.goal}>
          {kcal !== null ? (
            <View style={styles.kcal}>
              <AppText heading size={isNarrow ? fontSize["7xl"] : fontSize.hero} style={styles.tabular}>
                <CountUp value={picked?.calories ?? kcal} />
              </AppText>
              <AppText size={fontSize.xl} color={colors.muted}>
                kcal
              </AppText>
              {/* Linha própria: trocar de refeição não empurra a barra. */}
              <AppText size={fontSize.lg} color={colors.muted} style={styles.what}>
                {picked ? partLine(picked) : "meta do dia"}
              </AppText>
            </View>
          ) : (
            <AppText heading size={fontSize["2xl"]}>
              Sua meta do dia
            </AppText>
          )}
          {energy && kcal !== null ? <PlanEnergyBar energy={energy} picked={pickedIndex} onPick={setPicked} /> : null}
          {share ? <MacroBar share={share} size="md" label={`Proteínas: ${share.protein}% da meta do dia`} /> : null}
          {grams ? (
            <View role="list" aria-label="Macronutrientes do dia" style={styles.macros}>
              {MACROS.map((m) => (
                <View key={m.key} role="listitem" accessible accessibilityLabel={`${m.name}: ${fmtNumber(grams[m.key])} g`} style={styles.macro}>
                  <View style={[styles.dot, { backgroundColor: macroColors[m.key] }]} />
                  <AppText size={fontSize.md} style={styles.tabular}>
                    {`${m.name} ${fmtNumber(grams[m.key])} g`}
                  </AppText>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      <View role="list" aria-label="Personalização da dieta" style={styles.chips}>
        {chips.map(({ kind, label }) => {
          const Icon = CHIP_ICON[kind];
          const isTime = kind === "time" && label.endsWith(TIME_TAIL);
          return (
            <View key={kind} role="listitem" style={styles.chip}>
              <Icon size={16} color={colors.muted} />
              <AppText size={fontSize.base} color={colors.muted}>
                {isTime ? label.slice(0, -TIME_TAIL.length) : label}
                {isTime ? <AppText style={srOnly}>{TIME_TAIL}</AppText> : null}
              </AppText>
            </View>
          );
        })}
      </View>
      {progress ? (
        <View style={styles.progress}>{progress}</View>
      ) : null}
      {children}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { gap: 18, paddingBottom: 8 },
  top: { flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0 },
  byline: { flexShrink: 1, flexDirection: "row", flexWrap: "wrap", columnGap: 4, minWidth: 0 },
  info: { marginLeft: "auto" },
  lede: { marginTop: -8 },
  about: { gap: 8 },
  goal: { gap: 12, minWidth: 0 },
  kcal: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8 },
  what: { flexBasis: "100%" },
  tabular: { fontVariant: ["tabular-nums"] },
  macros: { flexDirection: "row", flexWrap: "wrap", columnGap: 18, rowGap: 4 },
  macro: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 24 },
  progress: { paddingTop: 18, borderTopWidth: 1, borderTopColor: colors.borderSoft },
}));
