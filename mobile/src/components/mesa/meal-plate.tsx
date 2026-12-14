import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  cubicBezier,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import type { PhosphorName } from "@shared/design/phosphor";
import type { PlateMetric, PlateReadout } from "@shared/lib/day-plate";
import { foodArt, slotArt } from "@shared/lib/food-art";
import { friendlyName } from "@shared/lib/food-search";
import { fmtNumber } from "@shared/lib/format";
import { dialShare, foodGrow, foodSpots, plateUnit, portionParts, rimReach, TABLE_PLATE } from "@shared/lib/one-table";
import type { OneTable } from "@shared/lib/use-table";
import type { ChatAskItem } from "@shared/types";
import { useMetricTone } from "@/components/hoje/metric-tone";
import { useHop } from "@/components/hoje/use-hop";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { CountUp } from "@/components/ui/metric";
import { selectionHaptic } from "@/lib/haptics";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { mixColors } from "@/theme/tokens";
import { PlateFace } from "./plate-face";
import { RimKnob } from "./rim-knob";
import { onPlate, plateBox, useMorph, type Box, type Stage } from "./stage";

/** De onde um alimento que acabou de chegar saiu na mesa; undefined quando ele já estava no prato. */
export type OriginOf = (foodId: string) => Box | undefined;

const MIN_TEXT = 13;
const MIN_HIT = 44;
/** O desenho nasce no tamanho da maior porção e só encolhe: nítido em qualquer uma. */
const MAX_GROW = 1.22;
const ART = 14.4;
const OUT = 26;
const FLIGHT_MS = 520;
const NEXT_MS = 60;
/** Altura da curva de chegada e o giro no meio do caminho. */
const ARC = 46;
const TILT = 12;
const EASE = cubicBezier(0.16, 1, 0.3, 1);
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const MOVE = { duration: 450, easing: EASE_OUT } as const;

const METRIC_ICON: Record<PlateMetric, PhosphorName> = { calories: "fireSimple", meals: "forkKnife", protein: "egg", carbs: "grains", fat: "acorn" };
const METRIC_WORD: Record<PlateMetric, string> = {
  calories: "kcal",
  meals: "refeições",
  protein: "g de proteína",
  carbs: "g de carboidrato",
  fat: "g de gordura",
};

function PlateFood({
  item,
  index,
  at,
  isLeft,
  unit,
  grow,
  isPicked,
  isGhost,
  isCalled,
  category,
  origin,
  onSelect,
  onRemove,
}: {
  item: ChatAskItem;
  index: number;
  /** Centro, em px do prato. */
  at: { x: number; y: number };
  /** À esquerda do prato, o “tirar” sai para fora, longe da porção. */
  isLeft: boolean;
  unit: number;
  grow: number;
  isPicked: boolean;
  isGhost: boolean;
  isCalled: boolean;
  category: string;
  /** De onde ele vem voando, em px a partir do lugar dele. */
  origin: { x: number; y: number; scale: number } | null;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const [from] = useState(isReduced ? null : origin);
  const way = useSharedValue(from ? 0 : 1);
  useEffect(() => {
    if (from) way.value = withDelay(index * NEXT_MS, withTiming(1, { duration: FLIGHT_MS, easing: Easing.out(Easing.quad) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao chegar
  }, []);
  const x = useSharedValue(at.x);
  const y = useSharedValue(at.y);
  useEffect(() => {
    x.value = isReduced ? at.x : withTiming(at.x, MOVE);
    y.value = isReduced ? at.y : withTiming(at.y, MOVE);
  }, [x, y, at.x, at.y, isReduced]);
  const place = useAnimatedStyle(() => {
    const left = 1 - way.value;
    const arc = 4 * way.value * left;
    return {
      transform: [
        { translateX: x.value + (from?.x ?? 0) * left },
        { translateY: y.value + (from?.y ?? 0) * left - (from ? ARC * arc : 0) },
        { rotate: `${from ? TILT * arc : 0}deg` },
        { scale: 1 + ((from?.scale ?? 1) - 1) * left },
      ],
    };
  });
  const hop = useHop(isCalled ? index : null);
  const art = unit * ART * MAX_GROW;
  const hit = Math.max(MIN_HIT, unit * ART * grow);
  const name = friendlyName(item.food.name).label;
  return (
    <Animated.View style={[styles.food, isPicked && styles.foodPicked, place]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${portionParts(item).spoken}`}
        accessibilityState={{ selected: isPicked }}
        {...webAttrs({ "aria-pressed": isPicked })}
        onPress={onSelect}
        testID="plate-food"
        style={[styles.foodHit, { width: hit, height: hit, left: -hit / 2, top: -hit / 2 }]}
      >
        <Animated.View style={hop}>
          <Animated.View
            style={{
              transform: [{ scale: grow / MAX_GROW }],
              transitionProperty: "transform",
              transitionDuration: isReduced ? 0 : 200,
              transitionTimingFunction: EASE,
            }}
          >
            <FoodArt art={foodArt(item.food) ?? slotArt(category)} size={art} isIdle={isGhost} />
          </Animated.View>
        </Animated.View>
      </Pressable>
      {isPicked && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tirar ${name}`}
          onPress={onRemove}
          style={[styles.out, { left: unit * (isLeft ? -6.4 : 6.4) - MIN_HIT / 2, top: unit * -8 - MIN_HIT / 2 }]}
        >
          <View style={styles.outDisc}>
            <Phosphor name="x" size={15} color={colors.plateInk} />
          </View>
        </Pressable>
      )}
    </Animated.View>
  );
}

/**
 * O prato da mesa (MealPlate do web). Vazio, mostra como vai o dia e troca de assunto ao toque; com comida, a borda gira
 * para mudar a porção do alimento escolhido. Apagado, é o que o plano traz para agora, à espera do "sim".
 */
export function MealPlate({
  stage,
  from,
  table,
  metric,
  readout,
  originOf,
  isCalled,
  onNextMetric,
}: {
  stage: Stage;
  from: Box | null;
  table: OneTable;
  metric: PlateMetric;
  readout: PlateReadout;
  originOf: OriginOf;
  /** O agente acabou de falar da comida: o prato dá um pulinho. */
  isCalled: boolean;
  onNextMetric: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const toneOf = useMetricTone();
  const box = plateBox(stage);
  const { unit } = stage;
  const motion = useMorph(from, box);
  const { items, selected, isGhost, isOpen } = table;
  const small = Math.max(MIN_TEXT, unit * 4.2);
  const line = (text: string, key?: string) => (
    <AppText key={key} isExact size={small} lineHeight={small * 1.25} color={colors.plateInk2} align="center" maxFontSizeMultiplier={1.15}>
      {text}
    </AppText>
  );
  if (!isOpen) {
    const number = unit * (readout.word ? 8 : 15.4);
    return (
      <PlateFace box={box} share={readout.percent === null ? null : readout.percent / 100} tone={toneOf(metric)} motion={motion} testID="day-plate">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${readout.spoken}. Trocar o que o prato mostra`}
          onPress={() => {
            selectionHaptic();
            onNextMetric();
          }}
          testID="plate-center"
          style={({ pressed }) => [styles.core, { borderRadius: box.size / 2 }, pressed && styles.corePressed]}
        >
          {readout.lead && line(readout.lead)}
          <AppText
            isExact
            size={number}
            lineHeight={number * 1.18}
            color={colors.plateInk}
            align="center"
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}
            style={styles.number}
          >
            {readout.word ?? <CountUp value={readout.number ?? 0} />}
          </AppText>
          <View style={styles.unit}>
            <Phosphor name={METRIC_ICON[metric]} size={20} color={colors.plateInk} />
            {line(readout.word ? readout.caption[0]! : METRIC_WORD[metric])}
          </View>
        </Pressable>
      </PlateFace>
    );
  }
  const item = items[selected];
  const dial = item && table.dialOf(item);
  const value = item && dial ? Math.round((item.grams / dial.gramsPer) * 100) / 100 : 0;
  const parts = item && portionParts(item);
  const spots = foodSpots(items.length);
  const scale = box.size / TABLE_PLATE.size;
  const big = unit * 11;
  return (
    <PlateFace box={box} share={dial ? rimReach(dialShare(value, dial)) : null} tone={colors.tomato} isSteady motion={motion} testID="meal-plate">
      {parts && (
        <View
          pointerEvents="none"
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[styles.core, items.length === 1 && { paddingTop: unit * 25 }]}
        >
          <AppText isExact size={big} lineHeight={big * 1.15} color={colors.plateInk} maxFontSizeMultiplier={1.15} style={styles.number}>
            {parts.number}
          </AppText>
          {parts.unit ? line(plateUnit(parts.unit, items.length)) : null}
        </View>
      )}
      <View role="group" accessibilityLabel={`${table.category} no prato`} pointerEvents="box-none" style={styles.foods}>
        {items.map((food, index) => {
          const range = table.dialOf(food);
          const spot = spots[index]!;
          const on = onPlate(box, spot);
          const came = originOf(food.food.id);
          return (
            <PlateFood
              key={food.food.id}
              item={food}
              index={index}
              at={{ x: spot.x * scale, y: spot.y * scale }}
              isLeft={spot.x < TABLE_PLATE.center}
              unit={unit}
              grow={foodGrow(dialShare(food.grams / range.gramsPer, range), items.length)}
              isPicked={index === selected}
              isGhost={isGhost}
              isCalled={isCalled}
              category={table.category}
              origin={came ? { x: came.x - on.x, y: came.y - on.y, scale: Math.max(0.4, Math.min(1.2, came.size / (unit * ART))) } : null}
              onSelect={() => {
                selectionHaptic();
                table.select(index);
              }}
              onRemove={() => table.remove(index)}
            />
          );
        })}
      </View>
      {item && dial && parts && (
        <RimKnob
          size={box.size}
          value={value}
          range={dial}
          label={`Porção de ${friendlyName(item.food.name).label}`}
          text={`${parts.spoken}, ${fmtNumber(item.grams)} g`}
          onChange={table.turn}
          onRelease={table.settle}
        />
      )}
    </PlateFace>
  );
}

/** A cópia do prato que voa para o fio do dia. */
export function PlateCopy({ items, category, size }: { items: readonly ChatAskItem[]; category: string; size: number }) {
  const styles = useStyles();
  const scale = size / TABLE_PLATE.size;
  const spots = foodSpots(items.length);
  const art = TABLE_PLATE.food * scale;
  return (
    <View style={[styles.copy, { borderRadius: size / 2 }]}>
      {items.map(({ food }, i) => (
        <View key={food.id} style={{ position: "absolute", left: spots[i]!.x * scale - art / 2, top: spots[i]!.y * scale - art / 2 }}>
          <FoodArt art={foodArt(food) ?? slotArt(category)} size={art} />
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  core: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", gap: 2 },
  corePressed: { transform: [{ scale: 0.96 }] },
  number: { fontVariant: ["tabular-nums"], letterSpacing: -0.5 },
  unit: { flexDirection: "row", alignItems: "center", gap: 4 },
  foods: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  food: { position: "absolute", top: 0, left: 0, zIndex: 1 },
  foodPicked: { zIndex: 2 },
  foodHit: { position: "absolute", alignItems: "center", justifyContent: "center" },
  out: { position: "absolute", width: MIN_HIT, height: MIN_HIT, alignItems: "center", justifyContent: "center" },
  outDisc: {
    width: OUT,
    height: OUT,
    borderRadius: OUT / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.plate,
    borderWidth: 1.5,
    borderColor: mixColors(colors.plateInk, colors.plate, 0.16),
  },
  copy: { flex: 1, backgroundColor: colors.plate },
}));
