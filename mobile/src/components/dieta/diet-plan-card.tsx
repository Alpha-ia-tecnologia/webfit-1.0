import { RefreshCw, ShieldCheck } from "@/components/ui/icons";
import { View } from "react-native";
import { visiblePlainText } from "@shared/lib/text";
import type { DietPlan } from "@shared/types";
import { AppText, Button, Card, Notice, RichText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** Faixa suave quando a anamnese mudou; o plano anterior continua visível abaixo. */
export function StaleBand({
  hasError,
  canGenerate,
  onGenerate,
}: {
  hasError: boolean;
  canGenerate: boolean;
  onGenerate: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.stale}>
      <View style={styles.staleRow}>
        <RefreshCw size={22} color={colors.text} />
        <View style={styles.staleCopy}>
          <AppText heading size={fontSize.lg} accessibilityRole="header">
            Seu plano precisa ser atualizado
          </AppText>
          <AppText size={fontSize.md}>
            Sua anamnese mudou desde esta dieta.
          </AppText>
        </View>
      </View>
      <Button
        label={hasError ? "Tentar novamente" : "Atualizar dieta"}
        icon={RefreshCw}
        wide
        disabled={!canGenerate}
        onPress={onGenerate}
      />
    </View>
  );
}

/**
 * Plano salvo; a versão desatualizada fica marcada como anterior. Sem esmaecer durante a
 * atualização: o AiProgress acima já sinaliza, e a opacidade derrubava o rodapé abaixo do contraste AA.
 */
export function DietPlanCard({
  plan,
  hideCalories,
  hideBodyNumbers = false,
  isStale,
}: {
  plan: DietPlan;
  hideCalories: boolean;
  /** Números do corpo ocultos (ESPACO-13): o texto salvo do plano também os esconde. */
  hideBodyNumbers?: boolean;
  isStale: boolean;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Card>
      {isStale ? (
        <AppText size={fontSize.base} color={colors.muted}>
          Versão anterior
        </AppText>
      ) : null}
      {/* Plano antigo (só texto): o estruturado vai direto na tela, em linha do tempo (DietStructured). */}
      <RichText text={plan.text} hideCalories={hideCalories} hideBodyNumbers={hideBodyNumbers} selectable testID="diet-plan-text" />
      {plan.meta.notes.map((note, index) => (
        <Notice key={index}>{visiblePlainText(note, hideCalories, hideBodyNumbers)}</Notice>
      ))}
      <View style={styles.foot}>
        <ShieldCheck size={14} color={colors.muted} />
        <AppText size={fontSize.sm} color={colors.muted} style={styles.footText}>
          Apoio educativo · revisão automática, sem revisão humana
        </AppText>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  stale: { gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.sunWash },
  staleRow: { flexDirection: "row", alignItems: "center", gap: 12 },

  staleCopy: { flex: 1, minWidth: 0, gap: 2 },

  foot: { flexDirection: "row", alignItems: "center", gap: 4 },
  footText: { flex: 1 },
}));
