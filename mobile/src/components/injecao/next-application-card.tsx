import { BellRing, Clock, History, MapPin } from "@/components/ui/icons";
import { View } from "react-native";
import type { NextApplicationModel } from "@shared/lib/treatment";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { NextDoseRing } from "./next-dose-ring";

const RING = 96;
const HISTORY_ICON = 64;
const HIDDEN = { "aria-hidden": true, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;

/**
 * "Próxima aplicação" (conceito 10; NextApplicationCard do web): o anel da contagem, a data estimada, o lembrete e o
 * local sugerido, soltos na página. Informativo: nunca mostra dose nem "atrasada". Na gestação ou sem acompanhar a
 * frequência ("history"), só a última aplicação, sem anel e sem data estimada.
 */
export function NextApplicationCard({ model }: { model: NextApplicationModel }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isEstimate = model.variant === "estimate" && model.next !== null && model.text !== null;
  const LineIcon = isEstimate && model.timeLine.includes("lembrete") ? BellRing : Clock;
  return (
    <View testID="next-application" style={styles.card}>
      {isEstimate && model.next && model.text ? (
        <NextDoseRing next={model.next} text={model.text} variant="arc" size={RING} testID="next-application-ring" />
      ) : (
        <View style={styles.icon} {...HIDDEN}>
          <History size={30} color={colors.text} />
        </View>
      )}
      <View style={styles.body}>
        <AppText size={fontSize.md} color={colors.muted} accessibilityRole="header">
          {model.kicker}
        </AppText>
        <AppText heading size={fontSize["3xl"]}>
          {model.dateTitle}
        </AppText>
        <View style={styles.line}>
          <LineIcon size={16} color={colors.muted} />
          <AppText size={fontSize.md} color={colors.muted} style={styles.grow}>
            {model.timeLine}
          </AppText>
        </View>
        {model.hint ? (
          <AppText size={fontSize.base} color={colors.muted}>
            {model.hint}
          </AppText>
        ) : null}
        <View style={[styles.line, styles.site]} testID="next-application-site">
          <MapPin size={16} color={colors.text} />
          <AppText style={srOnly}>Local sugerido: </AppText>
          <AppText size={fontSize.md} style={styles.grow}>
            {model.suggestedLabel}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  card: { flexDirection: "row", alignItems: "center", gap: 18, paddingTop: 8, paddingBottom: 20 },
  icon: { width: HISTORY_ICON, height: HISTORY_ICON, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, minWidth: 0, alignItems: "flex-start", gap: 3 },
  line: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "stretch" },
  site: { marginTop: 2 },
  grow: { flexShrink: 1, minWidth: 0 },
}));
