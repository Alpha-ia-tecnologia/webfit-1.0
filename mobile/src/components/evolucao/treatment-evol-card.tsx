import { Syringe } from "@/components/ui/icons";
import { ScrollView, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { circumference, donutArcs } from "@shared/lib/charts";
import { siteCounts } from "@shared/lib/rotation";
import { showsCycleGrid } from "@shared/lib/symptoms";
import { doseCards, type DoseTimeline } from "@shared/lib/treatment";
import type { InjectionEntry, InjectionSite } from "@shared/types";
import { circlePath } from "@/components/hoje/ring-path";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Card } from "@/components/ui";
import { useIsFlatCard } from "@/components/ui/card";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, type ThemeColors } from "@/theme/tokens";
import { CycleGridCard } from "./cycle-grid-card";

const CARD_WIDTH = 148;
const CARD_GAP = 10;
const DONUT = 72;
const DONUT_RADIUS = 28;
const DONUT_STROKE = 6;
const DONUT_GAP = 4;
/** Cor de cada local na rosca: tinta no abdômen, amarelo na coxa e azul no braço. */
const siteColors = (colors: ThemeColors): Record<InjectionSite, string> => ({ abdomen: colors.text, coxa: colors.sun, braco: colors.waterDeep });
const HIDDEN = { "aria-hidden": true, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;

/** Rosca "Locais nos últimos 90 dias": uma fatia por local, total no centro; o nome acessível traz as contagens. */
function SiteDonut({ injections, today }: { injections: readonly InjectionEntry[]; today: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const siteColor = siteColors(colors);
  const { counts, total, aria } = siteCounts(injections, today);
  if (!total)
    return (
      <AppText size={fontSize.base} color={colors.muted}>
        Sem aplicações nos últimos 90 dias.
      </AppText>
    );
  const center = DONUT / 2;
  const d = circlePath(center, DONUT_RADIUS);
  const full = circumference(DONUT_RADIUS);
  const arcs = donutArcs(
    DONUT_RADIUS,
    counts.map((c) => c.count),
    DONUT_GAP,
  );
  return (
    <View style={styles.donutRow}>
      <View>
        <View testID="site-donut" accessibilityRole="image" accessibilityLabel={aria} style={styles.donut}>
          <Svg width={DONUT} height={DONUT} viewBox={`0 0 ${DONUT} ${DONUT}`}>
            <Circle cx={center} cy={center} r={DONUT_RADIUS} fill="none" stroke={colors.surface2} strokeWidth={DONUT_STROKE} />
            {counts.map((c, i) => {
              const arc = arcs[i];
              if (!arc || arc.length <= 0) return null;
              return (
                <Path
                  key={c.site}
                  d={d}
                  fill="none"
                  stroke={siteColor[c.site]}
                  strokeWidth={DONUT_STROKE}
                  strokeDasharray={`${arc.length} ${full}`}
                  strokeDashoffset={arc.offset}
                />
              );
            })}
          </Svg>
          <View style={styles.donutCenter} {...HIDDEN}>
            <AppText heading size={fontSize.lg} style={styles.tabular}>
              {total}
            </AppText>
          </View>
        </View>
      </View>
      <View style={styles.legend} {...HIDDEN}>
        <AppText size={fontSize.base} color={colors.muted}>
          {`${total} ${total === 1 ? "aplicação" : "aplicações"}`}
        </AppText>
        {counts.map((c) => (
          <View key={c.site} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: siteColor[c.site] }]} />
            <AppText size={fontSize.md}>
              {c.label} {c.count}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

type Props = {
  timeline: DoseTimeline;
  injections: readonly InjectionEntry[];
  today: string;
};

/**
 * "Medicação injetável" na Evolução (EVOL-04): cartões "Por dose" (do mais recente ao mais antigo) e a
 * rosca dos locais nos últimos 90 dias. Informativo: nenhum peso, kcal ou variação aqui. Logo depois, como
 * irmão (a tela da Evolução não muda), o "Seu ciclo" (SERINGA-07) quando showsCycleGrid permite.
 */
export function TreatmentEvolCard({ timeline, injections, today }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isFlat = useIsFlatCard();
  const cards = doseCards(timeline, today);
  const { state } = useApp();
  const showsGrid = state.profile !== null && showsCycleGrid(state.profile, injections, today);
  return (
    <>
      <Card testID="evol-treatment-card" style={styles.card}>
        {isFlat ? null : (
          <View style={styles.head}>
            <Syringe size={24} color={colors.text} />
            <AppText heading size={fontSize["2xl"]} accessibilityRole="header" style={styles.grow}>
              Medicação injetável
            </AppText>
          </View>
        )}
        <AppText size={fontSize.md} color={colors.muted} accessibilityRole="header">
          Por dose
        </AppText>
        <ScrollView
          testID="dose-carousel"
          horizontal
          role="list"
          accessibilityLabel="Por dose"
          {...webAttrs({ tabIndex: 0 })}
          showsHorizontalScrollIndicator={false}
          snapToInterval={CARD_WIDTH + CARD_GAP}
          decelerationRate="fast"
          contentContainerStyle={styles.carousel}
        >
          {cards.map((c) => (
            <View key={c.key} role="listitem" style={styles.dose}>
              <AppText heading size={fontSize["3xl"]} style={styles.tabular}>
                {c.dose}
              </AppText>
              <AppText size={fontSize.md} numberOfLines={1}>
                {c.medication}
              </AppText>
              <AppText size={fontSize.sm} color={colors.muted}>
                {c.period}
              </AppText>
              <AppText size={fontSize.sm} color={colors.muted}>
                {c.count}
              </AppText>
              {c.isLatest && <AppText size={fontSize.sm}>Mais recente</AppText>}
            </View>
          ))}
        </ScrollView>
        <AppText size={fontSize.md} color={colors.muted} accessibilityRole="header">
          Locais nos últimos 90 dias
        </AppText>
        <SiteDonut injections={injections} today={today} />
        <AppText size={fontSize.sm} color={colors.muted}>
          Informativo: siga a prescrição de quem acompanha seu tratamento.
        </AppText>
      </Card>
      {showsGrid && <CycleGridCard diary={state.diary} injections={injections} today={today} />}
    </>
  );
}

const useStyles = makeStyles((colors, scheme) => ({
  card: { gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1, minWidth: 0 },

  carousel: { gap: CARD_GAP, paddingBottom: 2 },
  dose: {
    width: CARD_WIDTH,
    gap: 2,
    paddingVertical: 4,
    paddingRight: 18,
    borderRightWidth: 1,
    borderRightColor: colors.borderSoft,
  },

  donutRow: { flexDirection: "row", alignItems: "center", gap: 18 },

  donut: { width: DONUT, height: DONUT },
  donutCenter: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  legend: { flex: 1, minWidth: 0, gap: 4 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  tabular: { fontVariant: ["tabular-nums"] },
}));
