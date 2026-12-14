import { useState } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import { SIDES, SITES } from "@shared/lib/injection";
import type { RotationModel } from "@shared/lib/rotation";
import type { InjectionSide, InjectionSite } from "@shared/types";
import { BodyMap } from "@/components/injecao/body-map";
import { AppText, Card } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** A partir desta largura do cartão, as figuras ficam à esquerda e os rádios numa coluna à direita. */
const SIDE_BY_SIDE_MIN = 290;

/** "Sugerido", em texto miúdo depois do nome. */
function SuggestedTag({ isOn }: { isOn: boolean }) {
  const colors = useThemeColors();
  return (
    <AppText size={fontSize.sm} color={isOn ? colors.onFillSoft : colors.muted}>
      Sugerido
    </AppText>
  );
}

/** Rádios "Local de aplicação" com a etiqueta "Sugerido" no próximo local do rodízio. */
export function SiteRadios({
  site,
  suggested,
  onSite,
  isColumn = false,
}: {
  site: InjectionSite;
  suggested: InjectionSite;
  onSite: (site: InjectionSite) => void;
  /** Um embaixo do outro, ao lado do mapa; sem isso, três lado a lado. */
  isColumn?: boolean;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Local de aplicação" style={[styles.radios, isColumn && styles.radiosColumn]}>
      {SITES.map((s) => {
        const isOn = s.key === site;
        return (
          <Pressable
            key={s.key}
            accessibilityRole="radio"
            accessibilityLabel={s.label}
            accessibilityState={{ checked: isOn }}
            aria-checked={isOn}
            onPress={() => onSite(s.key)}
            style={({ pressed }) => [styles.radio, isColumn ? styles.radioColumn : styles.radioFlex, isOn && styles.radioOn, pressed && styles.pressed]}
          >
            <AppText size={fontSize.md} color={isOn ? colors.white : colors.text}>
              {s.label}
            </AppText>
            {s.key === suggested && <SuggestedTag isOn={isOn} />}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * "Lado do corpo" (SERINGA-04): Esquerdo e Direito por extenso (o nome acessível é o texto à vista), com
 * "Sugerido" no oposto do último lado usado nesse local. Sem lado escolhido, nenhum rádio fica marcado.
 */
export function SideRadios({
  side,
  suggested,
  onSide,
  compact = false,
}: {
  side: InjectionSide | null;
  suggested: InjectionSide | null;
  onSide: (side: InjectionSide) => void;
  /** "Direito Sugerido" numa linha só (folha de confirmação). */
  compact?: boolean;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.sideBlock}>
      {/* O grupo já se chama "Lado do corpo": o rótulo à vista não é lido duas vezes. */}
      <View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <AppText size={fontSize.md} color={colors.muted}>
          Lado do corpo
        </AppText>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Lado do corpo" style={styles.sides}>
        {SIDES.map((s) => {
          const isOn = s.key === side;
          return (
            <Pressable
              key={s.key}
              accessibilityRole="radio"
              accessibilityLabel={s.label}
              accessibilityState={{ checked: isOn }}
              aria-checked={isOn}
              onPress={() => onSide(s.key)}
              style={({ pressed }) => [styles.radio, compact ? styles.sidePill : styles.sideRadio, isOn && styles.radioOn, pressed && styles.pressed]}
            >
              <AppText size={fontSize.md} color={isOn ? colors.white : colors.text}>
                {s.label}
              </AppText>
              {s.key === suggested && <SuggestedTag isOn={isOn} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

type Props = {
  site: InjectionSite;
  side: InjectionSide | null;
  /** Local sugerido pelo rodízio e lado sugerido para o local escolhido. */
  suggestedSite: InjectionSite;
  suggestedSide: InjectionSide | null;
  model: RotationModel;
  onSite: (site: InjectionSite) => void;
  onSide: (side: InjectionSide) => void;
  /** "Última aplicação há 2 dias · Abdômen à esquerda." ou "Ainda não há aplicações registradas." */
  hint: string;
};

/** Local (SERINGA-04): mapa de rodízio (frente e costas, resumo visual) nos dois modos, rádios de local e de lado e a última aplicação. */
export function SiteCard({ site, side, suggestedSite, suggestedSide, model, onSite, onSide, hint }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [width, setWidth] = useState(0);
  const isSide = width >= SIDE_BY_SIDE_MIN;
  return (
    <Card style={styles.card}>
      <AppText heading size={fontSize["2xl"]} accessibilityRole="header">
        Local
      </AppText>
      <View style={isSide ? styles.sideRow : styles.stack} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
        <BodyMap site={site} side={side} model={model} />
        <View style={isSide ? styles.controls : styles.stack}>
          <SiteRadios site={site} suggested={suggestedSite} onSite={onSite} isColumn={isSide} />
          <SideRadios side={side} suggested={suggestedSide} onSide={onSide} />
        </View>
      </View>
      <AppText color={colors.muted}>{hint}</AppText>
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 14, paddingVertical: 18 },
  stack: { gap: 12 },
  sideRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  controls: { flex: 1, minWidth: 0, gap: 12 },
  radios: { flexDirection: "row", gap: 8 },
  radiosColumn: { flexDirection: "column" },
  radio: {
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: colors.surface2,
  },
  radioFlex: { flex: 1, minWidth: 0 },
  radioColumn: { alignItems: "flex-start", paddingHorizontal: 12 },
  radioOn: { backgroundColor: colors.fill },
  pressed: { transform: [{ scale: 0.97 }] },
  sideBlock: { gap: 6 },
  sides: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  sideRadio: { flexGrow: 1, flexBasis: 64, minHeight: 44 },
  sidePill: { flexGrow: 1, flexBasis: 120, minHeight: 44, flexDirection: "row", gap: 6 },
}));
