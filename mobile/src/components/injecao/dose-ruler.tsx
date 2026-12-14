import { TriangleAlert } from "@/components/ui/icons";
import { useId, useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Svg, { Path, Pattern, Rect } from "react-native-svg";
import type { DoseRuler as Ruler } from "@shared/lib/injection";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";

/** Abaixo desta largura da trilha os rótulos alternam acima e abaixo (como o @container do web). */
const NARROW_TRACK = 300;
const TRACK_H = 6;
const PIN = { width: 12, height: 9 } as const;

/** Rótulo centrado no meio da faixa (âncora de largura zero, sem numberOfLines: "Manutenção" nunca é cortado). */
function BandLabel({ left, label, isActive }: { left: number; label: string; isActive: boolean }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={[styles.anchor, { left }]}>
      <AppText size={fontSize.sm} color={isActive ? colors.text : colors.muted}>
        {label}
      </AppText>
    </View>
  );
}

/** A faixa "Acima": listras vermelhas claras, ou vermelho cheio quando a dose está nela. */
function Hatch() {
  const colors = useThemeColors();
  const id = `${useId().replace(/[^a-zA-Z0-9]/g, "")}-hatch`;
  return (
    <Svg width="100%" height={TRACK_H}>
      <Pattern id={id} patternUnits="userSpaceOnUse" width={8} height={8}>
        <Rect x={0} y={0} width={8} height={8} fill={colors.surface2} />
        <Path d="M-2 2 L2 -2 M0 8 L8 0 M6 10 L10 6" stroke={colors.tomatoTrack} strokeWidth={2.8} />
      </Pattern>
      <Rect x={0} y={0} width="100%" height={TRACK_H} fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * Régua da bula (SERINGA-05): quatro faixas iguais, "Acima" hachurada, e o marcador na dose. Só a trilha
 * tem o nome acessível; o aviso "Acima das doses habituais" é irmão dela e nunca bloqueia o registro.
 */
export function DoseRuler({ ruler, aboveText }: { ruler: Ruler; aboveText: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [width, setWidth] = useState(0);
  const isNarrow = width > 0 && width < NARROW_TRACK;
  const centers = ruler.bands.map((_, i) => ((i + 0.5) / ruler.bands.length) * width);
  const labelRow = (keep: (index: number) => boolean) => (
    <View style={styles.labels} {...HIDDEN}>
      {width > 0 &&
        ruler.bands.map((b, i) =>
          keep(i) ? <BandLabel key={b.key} left={centers[i]!} label={b.label} isActive={b.key === ruler.active} /> : null,
        )}
    </View>
  );
  return (
    <View style={styles.wrap} testID="injection-ruler">
      {/* Rótulos alternados na largura estreita: 1º e 3º acima da trilha, 2º e 4º abaixo. */}
      {isNarrow && labelRow((i) => i % 2 === 0)}
      <View
        accessibilityRole="image"
        accessibilityLabel={ruler.ariaLabel}
        style={styles.track}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      >
        <View style={styles.bands}>
          {ruler.bands.map((b) => {
            const isActive = b.key === ruler.active;
            return (
              <View key={b.key} collapsable={false} style={[styles.band, isActive && (b.isHatched ? styles.bandAbove : styles.bandOn)]}>
                {b.isHatched && !isActive ? <Hatch /> : null}
              </View>
            );
          })}
        </View>
        <View style={styles.markerRow}>
          {width > 0 && (
            <View style={[styles.anchor, { left: (ruler.markerPercent / 100) * width }]}>
              <Svg width={PIN.width} height={PIN.height} viewBox="0 0 12 9">
                <Path d="M6 0 L12 9 L0 9 Z" fill={colors.text} />
              </Svg>
            </View>
          )}
        </View>
      </View>
      {labelRow((i) => !isNarrow || i % 2 === 1)}
      {ruler.active === "acima" && (
        <View role="status" style={styles.alert}>
          <TriangleAlert size={18} color={colors.text} />
          <AppText size={fontSize.md} style={styles.grow}>
            <AppText size={fontSize.md}>Acima das doses habituais.</AppText> {aboveText}
          </AppText>
        </View>
      )}
    </View>
  );
}

const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
  "aria-hidden": true,
} as const;

const useStyles = makeStyles((colors) => ({
  wrap: { gap: 4, marginTop: 4 },
  track: { width: "100%" },
  bands: { flexDirection: "row", gap: 3 },
  band: { flex: 1, height: TRACK_H, borderRadius: radius.pill, overflow: "hidden", backgroundColor: colors.surface2 },
  bandOn: { backgroundColor: colors.text },
  bandAbove: { backgroundColor: colors.tomato },
  markerRow: { height: PIN.height + 1, marginTop: 2 },
  anchor: { position: "absolute", top: 0, width: 0, alignItems: "center" },
  labels: { height: 22, width: "100%" },
  alert: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    backgroundColor: colors.sunWash,
  },
  grow: { flex: 1, minWidth: 0 },
}));
