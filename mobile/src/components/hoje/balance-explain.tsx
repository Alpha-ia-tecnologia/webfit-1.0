import { ArrowRight, Flame, Utensils, type AppIcon } from "@/components/ui/icons";
import { useWindowDimensions, View } from "react-native";
import { adjustmentView, type AdjustmentView } from "@shared/lib/balance-explain";
import { adjustmentExplain, type DailyTarget } from "@shared/lib/domain";
import { fmtNumber } from "@shared/lib/format";
import { balanceStatus, percentOf } from "@shared/lib/today";
import { CareChips } from "@/components/espaco/care-chips";
import { AppText, Sheet } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { Gauge } from "./gauge";

/** Largura até a qual "Consumidas" e "Gasto estimado" ficam empilhados (o mesmo corte do web). */
const NARROW_WIDTH = 360;

/**
 * "Como calculamos": o balanço energético do dia com o gasto estimado e a origem da meta.
 * Aberto pelo Hoje e pelo (i) do Diário; só existe com as calorias visíveis (BalanceExplain do web).
 */
export function BalanceExplain({
  visible,
  consumed,
  goals,
  onClose,
}: {
  visible: boolean;
  consumed: number;
  goals: DailyTarget;
  onClose: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  // Até 360 px as duas estatísticas ficam uma sob a outra (o rótulo não cabe ao lado do ícone), como no web.
  const isNarrow = useWindowDimensions().width <= NARROW_WIDTH;
  const percent = percentOf(consumed, goals.calories);
  const remaining = goals.calories === null ? null : goals.calories - consumed;
  const status = balanceStatus(consumed, goals.calories);
  const adjust = adjustmentView(goals);
  const label =
    goals.calories === null
      ? `${fmtNumber(consumed)} kcal consumidas, sem meta definida`
      : `${fmtNumber(consumed)} de ${fmtNumber(goals.calories)} kcal, ${percent}% da meta`;
  return (
    <Sheet visible={visible} title="Como calculamos" onClose={onClose}>
      <View style={styles.rowBetween}>
        <AppText size={fontSize.base} accessibilityRole="header">
          Balanço energético
        </AppText>
        <AppText size={fontSize.md} color={colors.muted}>
          {status.label}
        </AppText>
      </View>
      <Gauge percent={percent} label={label}>
        <AppText size={fontSize["5xl"]}>
          {fmtNumber(remaining === null ? consumed : Math.abs(remaining))}
        </AppText>
        <AppText size={fontSize.sm} color={colors.muted}>
          {remaining === null ? "kcal consumidas" : remaining >= 0 ? "kcal restantes" : "kcal acima do planejado"}
        </AppText>
      </Gauge>
      <View style={[styles.stats, isNarrow && styles.statsStacked]}>
        <Stat icon={Utensils} label="Consumidas" value={fmtNumber(consumed)} unit="kcal" />
        <Stat
          icon={Flame}
          label={goals.expenditure !== null ? "Gasto estimado" : "Meta do dia"}
          value={
            goals.expenditure !== null
              ? fmtNumber(goals.expenditure)
              : goals.calories !== null
                ? fmtNumber(goals.calories)
                : "Não definida"
          }
          unit={goals.expenditure !== null || goals.calories !== null ? "kcal" : undefined}
        />
      </View>
      <AppText size={fontSize.sm} color={colors.muted}>
        {goals.source}
        {goals.expenditure !== null ? " · gasto diário estimado pela fórmula de Mifflin-St Jeor." : "."}
      </AppText>
      {goals.note ? (
        <AppText size={fontSize.sm} color={colors.muted}>
          {goals.note}
        </AppText>
      ) : null}
      {adjust ? <AdjustmentRows view={adjust} label={adjustmentExplain(goals) ?? undefined} /> : null}
      <CareChips notes={goals.careNotes} />
    </Sheet>
  );
}

/**
 * Ajuste dinâmico do dia (AdjustmentRows do web): `Meta-base 1.806 → hoje 1.953`, o delta com o
 * motivo numa linha e, se houver, `Proteína +9 g`. Usado em "Como calculamos" e na folha do chip de ajuste do
 * Hoje; o leitor de tela recebe a frase inteira (`label`: adjustmentExplain ou a frase do ajuste).
 */
export function AdjustmentRows({ view, label: a11yLabel }: { view: AdjustmentView; label?: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const label = (text: string) => (
    <AppText size={fontSize.sm} color={colors.muted}>
      {text}
    </AppText>
  );
  const number = (text: string) => (
    <AppText size={fontSize.lg} style={styles.tabular}>
      {text}
    </AppText>
  );
  return (
    <View
      style={styles.adjust}
      testID="balance-adjust"
      accessible
      accessibilityLabel={a11yLabel}
    >
      {view.calories ? (
        <>
          <View style={styles.adjustRow}>
            {label("Meta-base")}
            {number(view.calories.base)}
            <ArrowRight size={14} color={colors.muted} />
            {label(view.dayLabel)}
            {number(view.calories.target)}
          </View>
          <View style={styles.adjustRow}>
            <AppText size={fontSize.md} style={styles.tabular}>
              {`${view.calories.direction === "up" ? "↑" : "↓"} ${view.calories.delta}`}
            </AppText>
            <AppText size={fontSize.sm} color={colors.muted} style={styles.shrink}>
              {view.calories.why}
            </AppText>
          </View>
        </>
      ) : null}
      {view.protein ? (
        <View style={styles.adjustRow}>
          {label("Proteína")}
          {number(view.protein.delta)}
          <AppText size={fontSize.sm} color={colors.muted} style={styles.shrink}>
            {view.protein.why}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

function Stat({ icon: Icon, label, value, unit }: { icon: AppIcon; label: string; value: string; unit?: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.stat}>
      <Icon size={22} color={colors.text} />
      <View style={styles.shrink}>
        <AppText size={fontSize.sm} color={colors.muted}>
          {label}
        </AppText>
        <AppText size={fontSize.xl}>
          {value}
          {unit ? (
            <AppText size={fontSize.sm} color={colors.muted}>
              {` ${unit}`}
            </AppText>
          ) : null}
        </AppText>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  rowBetween: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" },
  stats: {
    flexDirection: "row",
    gap: 12,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.borderSoft,
  },
  statsStacked: { flexDirection: "column" },
  stat: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 10, minWidth: 0 },
  // .balance-adjust: Meta-base → hoje, o delta e o motivo embaixo.
  adjust: { gap: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  adjustRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6, rowGap: 4 },
  tabular: { fontVariant: ["tabular-nums"] },
  shrink: { flexShrink: 1, minWidth: 0 },
}));
