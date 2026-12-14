import { useState } from "react";
import { Linking, View } from "react-native";
import { activityFactors, ageAt, goalsFor } from "@shared/lib/domain";
import { fmtKg, fmtNumber } from "@shared/lib/format";
import { AUTO_GOALS, canAdjustGoals, commitManualGoals, goalOrigin, goalRuler, hasManualGoals } from "@shared/lib/space";
import { AppText, Button, Sheet } from "@/components/ui";
import { RotateCcw } from "@/components/ui/icons";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";

const EQUATION_URL = "https://pubmed.ncbi.nlm.nih.gov/2305711/";
/** Aparelho sem navegador (ou link recusado): aviso, nunca uma rejeição sem tratamento. */
const LINK_FAILED = "Não foi possível abrir o link neste aparelho.";
/** Largura reservada a cada marcador da régua (número e rótulo centralizados). */
const STOP_WIDTH = 72;
const HIDDEN = { "aria-hidden": true, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;

/** "Como calculamos?" (GoalsHowSheet do web): a régua do repouso ao gasto com a meta no meio, a equação e a volta ao automático. */
export function GoalsHowSheet({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, commit, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const p = state.profile!;
  const goals = goalsFor(p);
  const ruler = p.hideCalories || goals.reason ? null : goalRuler(goals);
  const reset = async () => {
    setBusy(true);
    const saved = await commitManualGoals(commit, AUTO_GOALS, "Metas de volta ao automático.");
    setBusy(false);
    if (saved) onClose();
  };
  return (
    <Sheet visible title="Como calculamos?" onClose={onClose}>
      <View style={styles.how} testID="goals-how">
        {ruler && <GoalRuler basal={ruler.basal} target={ruler.target} expenditure={ruler.expenditure} />}
        <View>
          <AppText size={fontSize.xl} testID="goal-origin">
            {goalOrigin(p, goals).label}
          </AppText>
          <AppText size={fontSize.md} color={colors.muted}>
            {goals.source}.
          </AppText>
        </View>
        {ruler && (
          <AppText size={fontSize.md} color={colors.muted}>
            {/* Números do corpo ocultos (ESPACO-13): a equação sem peso nem altura. */}
            {p.hideBodyNumbers
              ? `Mifflin–St Jeor com seu peso, altura, idade e sexo = ${fmtNumber(ruler.basal)} kcal.`
              : `Mifflin–St Jeor: 10 × ${fmtKg(p.weight)} + 6,25 × ${p.height} cm − 5 × ${ageAt(p.birthDate)} anos ${
                  p.sex === "masculino" ? "+ 5" : "− 161"
                } = ${fmtNumber(ruler.basal)} kcal.`}{" "}
            Gasto: {fmtNumber(ruler.basal)} × {fmtNumber(activityFactors[p.activityLevel], 3)} = {fmtNumber(ruler.expenditure)} kcal, pelo seu
            nível de atividade.
          </AppText>
        )}
        {ruler && goals.note ? (
          <AppText size={fontSize.md} color={colors.muted}>
            {goals.note}
          </AppText>
        ) : null}
        <View>
          <AppText size={fontSize.md} color={colors.muted}>
            A água é você quem define.
          </AppText>
          <Button
            label="Referência da equação"
            variant="link"
            onPress={() => void Linking.openURL(EQUATION_URL).catch(() => notify(LINK_FAILED, "warning"))}
          />
        </View>
        {hasManualGoals(p) && canAdjustGoals(p) && (
          <Button label="Voltar ao automático" variant="secondary" wide icon={RotateCcw} busy={busy} onPress={() => void reset()} />
        )}
      </View>
    </Sheet>
  );
}

/** Régua basal → meta → gasto; o leitor de tela recebe a frase completa. */
function GoalRuler({ basal, target, expenditure }: { basal: number; target: number; expenditure: number }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const min = Math.min(basal, target);
  const max = Math.max(expenditure, target);
  const position = (value: number) => (max === min ? 50 : ((value - min) / (max - min)) * 100);
  const stops = [
    { key: "basal", label: "Basal", value: basal },
    { key: "meta", label: "Meta", value: target },
    { key: "gasto", label: "Gasto", value: expenditure },
  ];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Basal ${fmtNumber(basal)} kcal, meta ${fmtNumber(target)} kcal, gasto estimado ${fmtNumber(expenditure)} kcal por dia.`}
      style={styles.ruler}
    >
      <View style={styles.rulerTrack} />
      {stops.map((stop) => (
        <View key={stop.key} style={[styles.rulerStop, { left: `${position(stop.value)}%` }]} {...HIDDEN}>
          <View style={[styles.rulerDot, stop.key === "meta" && { borderColor: colors.text }]} />
          <AppText size={fontSize.md} style={styles.tabular}>
            {fmtNumber(stop.value)}
          </AppText>
          <AppText size={fontSize.sm} color={colors.muted}>
            {stop.label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  how: { gap: 14 },
  tabular: { fontVariant: ["tabular-nums"] },
  ruler: { height: 76, marginTop: 4, marginHorizontal: STOP_WIDTH / 2 },
  rulerTrack: { position: "absolute", top: 10, left: 0, right: 0, height: 6, borderRadius: radius.pill, backgroundColor: colors.tableLine },
  rulerStop: { position: "absolute", top: 0, width: STOP_WIDTH, marginLeft: -STOP_WIDTH / 2, alignItems: "center", paddingTop: 24 },
  rulerDot: {
    position: "absolute",
    top: 6,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3,
    borderColor: colors.inkOff,
    backgroundColor: colors.surface,
  },
}));
