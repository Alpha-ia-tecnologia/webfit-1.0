import { Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { PhosphorName } from "@shared/design/phosphor";
import { arcDash } from "@shared/lib/charts";
import type { StartItem } from "@shared/lib/evolution";
import { circlePath } from "@/components/hoje/ring-path";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

const SIZE = 60;
const RADIUS = 27;
const RING = circlePath(SIZE / 2, RADIUS);
const ICONS: Record<StartItem["key"], { icon: PhosphorName; label: string }> = {
  pesagem: { icon: "scales", label: "Pesagem" },
  refeicoes: { icon: "forkKnife", label: "Refeições" },
  agua: { icon: "drop", label: "Água" },
};

/** Primeira visita: os poucos registros que dão vida ao gráfico, em anéis que se fecham. Tocar registra. */
export function StartRings({ items, onOpen }: { items: readonly StartItem[]; onOpen: (key: StartItem["key"]) => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View role="group" accessibilityLabel="Sua linha de partida" testID="start-rings" style={styles.rings}>
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={`${item.label}: ${item.done} de ${item.total}`}
          onPress={() => onOpen(item.key)}
          style={({ pressed }) => [styles.item, pressed && styles.pressed]}
        >
          <View style={styles.ring}>
            <View style={styles.layer} testID="start-ring">
              <Svg width={SIZE} height={SIZE}>
                <Path d={RING} fill="none" stroke={colors.tableLine} strokeWidth={4} />
                {item.done > 0 && (
                  <Path
                    d={RING}
                    fill="none"
                    stroke={colors.text}
                    strokeWidth={4}
                    strokeLinecap="round"
                    strokeDasharray={arcDash(RADIUS, (item.done / item.total) * 100)}
                  />
                )}
              </Svg>
            </View>
            <Phosphor name={item.done >= item.total ? "check" : ICONS[item.key].icon} size={26} color={colors.text} />
          </View>
          <AppText size={fontSize.md}>{ICONS[item.key].label}</AppText>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  rings: { flexDirection: "row", justifyContent: "space-around" },
  item: { alignItems: "center", gap: 6, paddingVertical: 4, paddingHorizontal: 8 },
  ring: { width: SIZE, height: SIZE, alignItems: "center", justifyContent: "center" },
  layer: { position: "absolute", top: 0, left: 0 },
  pressed: { opacity: 0.6 },
}));
