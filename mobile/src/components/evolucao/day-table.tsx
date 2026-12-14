import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, ReduceMotion, ZoomIn } from "react-native-reanimated";
import { localTime } from "@shared/lib/domain";
import { stageDishes, stageWhen, type StageDish } from "@shared/lib/evolution-stage";
import { fmtNumber } from "@shared/lib/format";
import { tableAt } from "@shared/lib/plate";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { ClothStripes } from "@/components/ui/cloth-stripes";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { selectionHaptic } from "@/lib/haptics";
import { useApp } from "@/state/app-context";
import { LookProvider, makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, mixColors } from "@/theme/tokens";

const PAGE_PADDING = 16;
const CLOTH_PADDING = 12;
const DISH_GAP = 12;
const MAX_DISH = 106;
const SHADE = 5;
const RIM = 9;
/** A comida ocupa 70% do prato; cada desenho, 44% disso, ou 62% quando é um só. */
const FOOD_AREA = 0.7;
const FOOD = { one: 0.62, many: 0.44 } as const;
const DISH_IN = ZoomIn.duration(220).reduceMotion(ReduceMotion.System);
const INFO_IN = FadeIn.duration(200).reduceMotion(ReduceMotion.System);

function Dish({ dish, size, date, isChosen, onPress }: { dish: StageDish; size: number; date: string; isChosen: boolean; onPress: () => void }) {
  const styles = useStyles();
  const area = size * FOOD_AREA;
  const food = area * (dish.arts.length === 1 ? FOOD.one : FOOD.many);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={dish.spoken}
      accessibilityState={{ selected: isChosen }}
      {...webAttrs({ "aria-pressed": isChosen })}
      onPress={onPress}
      testID="day-dish"
      style={({ pressed }) => [styles.dish, { width: size, height: size, borderRadius: size / 2 }, pressed && styles.dishPressed]}
    >
      <View
        collapsable={false}
        pointerEvents="none"
        style={[styles.rim, isChosen ? styles.rimOn : { top: RIM, right: RIM, bottom: RIM, left: RIM }, { borderRadius: size / 2 }]}
      />
      <View pointerEvents="none" style={[styles.foods, { width: area }]}>
        {dish.arts.map((art) => (
          <Animated.View key={`${date}-${art}`} entering={DISH_IN} style={{ margin: area * 0.01 }}>
            <FoodArt art={art} size={food} />
          </Animated.View>
        ))}
      </View>
    </Pressable>
  );
}

/**
 * O que foi comido no dia escolhido no gráfico (DayTable do web): um prato por refeição, sobre o pano do Hoje. Tocar num
 * prato mostra quanto ele teve; a seta abre esse dia no Diário.
 */
export function DayTable({ date, today }: { date: string; today: string }) {
  const { clock } = useApp();
  return (
    <LookProvider look={tableAt(localTime(clock))}>
      <Table date={date} today={today} />
    </LookProvider>
  );
}

function Table({ date, today }: { date: string; today: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const router = useRouter();
  const width = useWindowDimensions().width;
  const { state, setDate } = useApp();
  const [chosen, setChosen] = useState<string | null>(null);
  const hideCalories = state.profile?.hideCalories === true;
  const dishes = stageDishes(state, date, { hideCalories });
  const dish = dishes.find((d) => d.category === chosen) ?? null;
  const when = stageWhen({ from: date, to: date }, today);
  const room = width - CLOTH_PADDING * 2 - DISH_GAP * (dishes.length - 1);
  const size = Math.min(MAX_DISH, Math.floor(room / Math.max(1, dishes.length)));
  const open = () => {
    setDate(date);
    router.push("/diario");
  };
  return (
    <View role="region" aria-label={`Pratos de ${when}`} testID="day-table" style={styles.cloth}>
      <ClothStripes width={width} />
      <View style={styles.dishes}>
        {dishes.map((item) => (
          <Dish
            key={item.category}
            dish={item}
            size={size}
            date={date}
            isChosen={item === dish}
            onPress={() => {
              selectionHaptic();
              setChosen(item === dish ? null : item.category);
            }}
          />
        ))}
      </View>
      {dish && (
        <Animated.View entering={INFO_IN} style={styles.info} testID="day-dish-info">
          <AppText size={fontSize.lg} style={styles.name}>
            {dish.category}
          </AppText>
          {!dish.isEmpty && !hideCalories && (
            <AppText size={fontSize.lg} color={colors.tomato} style={styles.tabular}>
              {fmtNumber(dish.calories)} kcal
            </AppText>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${when} no Diário`} onPress={open} style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
            <Phosphor name={dish.isEmpty ? "plus" : "arrowRight"} size={22} color={colors.text} />
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  cloth: {
    marginHorizontal: -PAGE_PADDING,
    paddingVertical: 18,
    paddingHorizontal: CLOTH_PADDING,
    backgroundColor: colors.tableCloth,
    overflow: "hidden",
  },
  dishes: { flexDirection: "row", justifyContent: "center", gap: DISH_GAP },
  dish: { alignItems: "center", justifyContent: "center", backgroundColor: colors.plate, boxShadow: `0px ${SHADE}px 0px ${colors.tableShade}` },
  dishPressed: { transform: [{ scale: 0.96 }] },
  rim: { position: "absolute", borderWidth: 1, borderColor: mixColors(colors.plateInk, colors.plate, 0.12) },
  rimOn: { top: 0, right: 0, bottom: 0, left: 0, borderWidth: 3, borderColor: colors.plateInk },
  foods: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center" },
  info: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    marginTop: 16,
    paddingLeft: 16,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  name: { flex: 1, minWidth: 0 },
  open: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  tabular: { fontVariant: ["tabular-nums"] },
}));
