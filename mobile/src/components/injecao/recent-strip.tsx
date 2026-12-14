import type { Ref } from "react";
import { Pressable, Text, View } from "react-native";
import { fmtDayMonth } from "@shared/lib/format";
import { recentSummary, shortSpotLabel } from "@shared/lib/injection";
import type { Spot } from "@shared/lib/rotation";
import type { InjectionEntry } from "@shared/types";
import { srOnly, webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Card } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontFamily, fontSize, textSize } from "@/theme/tokens";
import { BodyMapMini } from "./body-map-mini";

const HIDDEN = { "aria-hidden": true, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;

type Props = {
  injections: readonly InjectionEntry[];
  today: string;
  /** Frequência informada (aplicações por mês): "semanais" no subtítulo. */
  perMonth: number | null | undefined;
  /** Próxima aplicação estimada (só quando a pessoa acompanha a frequência) e o local sugerido. */
  next: { date: string; spot: Spot } | null;
  onSeeAll: () => void;
  /** Título "Últimas aplicações": recebe o foco quando a folha "Aplicação registrada" fecha. */
  headingRef?: Ref<Text>;
};

/**
 * "Últimas aplicações" (conceito 10; RecentStrip do web): faixa com as três últimas (data, há quanto tempo,
 * miniatura do local e o nome curto) e, para quem acompanha a frequência, a próxima estimada. Registros sem lado acendem a zona inteira: nada inventado.
 */
export function RecentStrip({ injections, today, perMonth, next, onSeeAll, headingRef }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { items, subtitle } = recentSummary(injections, today, perMonth);
  if (!items.length) return null;
  return (
    <Card style={styles.card} testID="recent-strip">
      <View style={styles.head}>
        <View style={styles.grow}>
          <Text ref={headingRef} accessibilityRole="header" {...webAttrs({ tabIndex: -1 })} style={styles.heading}>
            Últimas aplicações
          </Text>
          <AppText size={fontSize.md} color={colors.muted}>
            {subtitle}
          </AppText>
        </View>
        <Pressable accessibilityRole="button" onPress={onSeeAll} style={({ pressed }) => [styles.all, pressed && styles.pressed]}>
          <AppText size={fontSize.md} color={colors.muted}>
            Ver todas
          </AppText>
        </Pressable>
      </View>
      <View role="list" aria-label="Últimas aplicações" style={styles.strip}>
        {items.map((item, i) => (
          <View key={item.entry.id} role="listitem" style={styles.column} testID="recent-injection">
            <AppText heading size={fontSize.lg}>
              {item.dateLabel}
            </AppText>
            <AppText size={fontSize.sm} color={colors.muted}>
              {item.agoLabel}
            </AppText>
            <BodyMapMini framed tone={i === items.length - 1 ? "last" : "past"} site={item.entry.site} side={item.entry.side ?? null} prefix="Local" />
            <AppText style={styles.site} {...HIDDEN}>
              {item.shortLabel}
            </AppText>
          </View>
        ))}
        {next ? (
          <View role="listitem" style={styles.column} testID="recent-injection-next">
            <AppText heading size={fontSize.lg}>
              {fmtDayMonth(next.date)}
            </AppText>
            <AppText size={fontSize.sm} color={colors.muted}>
              próxima
              <AppText style={srOnly}> estimada</AppText>
            </AppText>
            <BodyMapMini framed tone="next" site={next.spot.site} side={next.spot.side} prefix="Local sugerido" />
            <AppText style={styles.site} {...HIDDEN}>
              {shortSpotLabel(next.spot.site, next.spot.side)}
            </AppText>
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((colors, scheme) => ({
  card: { gap: 10, paddingVertical: 18 },
  head: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  heading: {
    fontFamily: fontFamily(),
    fontSize: textSize(fontSize["2xl"], scheme),
    lineHeight: Math.round(textSize(fontSize["2xl"], scheme) * 1.3),
    color: colors.text,
  },
  // "Ver todas": alvo de 44 pt que sobe para a linha do título (o margin-top −8 do web).
  all: { minHeight: 44, marginTop: -8, paddingHorizontal: 2, justifyContent: "center" },
  pressed: { opacity: 0.7 },
  strip: { flexDirection: "row" },
  column: { flex: 1, minWidth: 0, alignItems: "center" },
  site: { textAlign: "center" },
}));
