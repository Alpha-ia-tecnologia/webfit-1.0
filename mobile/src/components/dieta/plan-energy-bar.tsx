import { useEffect } from "react";
import { Pressable, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { fmtNumber } from "@shared/lib/format";
import { partLabel, type EnergyPart, type PlanEnergy } from "@shared/lib/plan-energy";
import { AppText } from "@/components/ui";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { selectionHaptic } from "@/lib/haptics";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, mixColors } from "@/theme/tokens";

const GROW = { duration: 500, easing: Easing.bezier(0.16, 1, 0.3, 1), reduceMotion: ReduceMotion.System } as const;
const STEP_MS = 90;
const TINT = 0.18;
const ART = 30;
const PICKED_SCALE = 1.2;

/** O pedaço de uma refeição; a largura é a parte dela no gasto do dia. */
function Part({ part, order, share, isPicked, onPress }: { part: EnergyPart; order: number; share: number; isPicked: boolean; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const grown = useSharedValue(0);
  const art = useSharedValue(1);
  useEffect(() => {
    grown.value = withDelay(order * STEP_MS, withTiming(1, GROW), ReduceMotion.System);
  }, [grown, order]);
  useEffect(() => {
    art.value = withTiming(isPicked ? PICKED_SCALE : 1, { ...GROW, duration: 250 });
  }, [art, isPicked]);
  const rise = useAnimatedStyle(() => ({ transform: [{ scaleX: 0.2 + 0.8 * grown.value }] }));
  const lift = useAnimatedStyle(() => ({ transform: [{ scale: art.value }] }));
  return (
    <Animated.View style={[styles.part, { flexBasis: `${share}%` }, rise]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={partLabel(part)}
        accessibilityState={{ selected: isPicked }}
        aria-pressed={isPicked}
        onPress={() => {
          selectionHaptic();
          onPress();
        }}
        style={[
          styles.hit,
          order === 0 && styles.first,
          { backgroundColor: isPicked ? colors.tomato : mixColors(colors.tomato, colors.bg, TINT) },
        ]}
      >
        {part.art ? (
          <Animated.View style={lift}>
            <FoodArt art={part.art} size={ART} />
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/**
 * O dia da dieta na escala do gasto (PlanEnergyBar do web): cada refeição é um pedaço que se toca, o traço é a meta e o
 * que sobra até o fim é o que a pessoa gasta a mais do que come.
 */
export function PlanEnergyBar({ energy, picked, onPick }: { energy: PlanEnergy; picked: number | null; onPick: (index: number | null) => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { parts, goal, spent, scale } = energy;
  return (
    <View style={styles.root} testID="plan-energy-bar">
      <View role="group" accessibilityLabel="Calorias de cada refeição" style={styles.track}>
        {parts.map((part, order) => (
          <Part
            key={part.index}
            part={part}
            order={order}
            share={(part.calories / scale) * 100}
            isPicked={picked === part.index}
            onPress={() => onPick(picked === part.index ? null : part.index)}
          />
        ))}
        <View pointerEvents="none" style={[styles.goal, { left: `${(goal / scale) * 100}%` }]} />
      </View>
      {spent !== null && (
        <View style={styles.spent}>
          <Phosphor name="fireSimple" size={18} color={colors.muted} />
          <AppText size={fontSize.md} color={colors.muted} style={styles.tabular}>
            {`gasto ${fmtNumber(spent)} kcal`}
          </AppText>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { gap: 8 },
  track: { flexDirection: "row", height: 56, borderRadius: 14, backgroundColor: colors.surface2 },
  part: { flexGrow: 0, flexShrink: 1, minWidth: 0, height: "100%", paddingRight: 2, transformOrigin: "left center" },
  hit: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: 4 },
  first: { borderTopLeftRadius: 14, borderBottomLeftRadius: 14 },
  goal: { position: "absolute", top: -5, bottom: -5, width: 2, marginLeft: -1, backgroundColor: colors.text },
  spent: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4 },
  tabular: { fontVariant: ["tabular-nums"] },
}));
