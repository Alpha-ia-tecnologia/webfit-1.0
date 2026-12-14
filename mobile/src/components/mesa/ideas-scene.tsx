import { useEffect, useRef, useState, type RefObject } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";
import { fmtNumber } from "@shared/lib/format";
import type { TableIdea } from "@shared/lib/one-table";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { useMorph, type Box, type Stage } from "./stage";

const DISH = 62;
const GAP = 32;
const ART = 16.5;
const EASE = cubicBezier(0.16, 1, 0.3, 1);

function Dish({
  idea,
  size,
  unit,
  from,
  box,
  isTurned,
  label,
  showsCalories,
  showsProtein,
  onPress,
}: {
  idea: TableIdea;
  size: number;
  unit: number;
  from: Box | null;
  box: Box;
  isTurned: boolean;
  label: string;
  showsCalories: boolean;
  showsProtein: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const morph = useMorph(from, box);
  return (
    <Animated.View style={morph}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: isTurned }}
        {...webAttrs({ "aria-pressed": isTurned })}
        onPress={onPress}
        testID="idea"
      >
        <Animated.View
          collapsable={false}
          style={[
            styles.dish,
            { width: size, height: size, borderRadius: size / 2 },
            { transform: [{ perspective: 900 }, { rotateY: isTurned ? "360deg" : "0deg" }] },
            { transitionProperty: "transform", transitionDuration: isReduced ? 0 : 500, transitionTimingFunction: EASE },
          ]}
        >
          {isTurned ? (
            <View style={styles.back}>
              {showsCalories && (
                <View style={styles.fact}>
                  <Phosphor name="fireSimple" size={26} color={colors.plateInk} />
                  <AppText size={fontSize["2xl"]} color={colors.plateInk} style={styles.tabular}>
                    {fmtNumber(idea.kcal)}
                  </AppText>
                </View>
              )}
              {showsProtein && (
                <View style={styles.fact}>
                  <Phosphor name="egg" size={26} color={colors.plateInk} />
                  <AppText size={fontSize["2xl"]} color={colors.plateInk} style={styles.tabular}>
                    {fmtNumber(idea.protein)} g
                  </AppText>
                </View>
              )}
            </View>
          ) : (
            <View style={[styles.front, { padding: size * 0.17 }]}>
              {idea.arts.map((art) => (
                <FoodArt key={art} art={art} size={unit * ART} />
              ))}
            </View>
          )}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/** Pratos que se passam para o lado (IdeasScene do web); tocar no do meio vira e mostra os números. */
export function IdeasScene({
  stage: { width, height, unit },
  from,
  shape,
  ideas,
  selected,
  showsCalories,
  showsProtein,
  onSelect,
}: {
  stage: Stage;
  from: Box | null;
  shape: RefObject<Box | null>;
  ideas: readonly TableIdea[];
  selected: number;
  showsCalories: boolean;
  showsProtein: boolean;
  onSelect: (index: number) => void;
}) {
  const styles = useStyles();
  const row = useRef<ScrollView>(null);
  const [turned, setTurned] = useState<string | null>(null);
  const size = unit * DISH;
  const slot = size + GAP;
  const box: Box = { x: width / 2, y: height / 2, size };
  useEffect(() => {
    shape.current = box;
  });
  const goTo = (index: number) => row.current?.scrollTo({ x: index * slot, animated: true });
  return (
    <ScrollView
      ref={row}
      horizontal
      snapToInterval={slot}
      decelerationRate="fast"
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={32}
      onScroll={({ nativeEvent }) => {
        const next = Math.max(0, Math.min(ideas.length - 1, Math.round(nativeEvent.contentOffset.x / slot)));
        if (next !== selected) onSelect(next);
      }}
      style={styles.scene}
      contentContainerStyle={[styles.row, { paddingHorizontal: (width - slot) / 2 }]}
      testID="ideas-scene"
    >
      {ideas.map((idea, i) => (
        <View key={idea.key} style={[styles.slot, { width: slot }]}>
          <Dish
            idea={idea}
            size={size}
            unit={unit}
            from={i === 0 ? from : null}
            box={box}
            isTurned={turned === idea.key}
            showsCalories={showsCalories}
            showsProtein={showsProtein}
            label={[idea.name, showsCalories && `${fmtNumber(idea.kcal)} kcal`, showsProtein && `${fmtNumber(idea.protein)} g de proteína`]
              .filter(Boolean)
              .join(", ")}
            onPress={() => {
              if (i !== selected) goTo(i);
              else if (showsCalories || showsProtein) setTurned(turned === idea.key ? null : idea.key);
            }}
          />
        </View>
      ))}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors) => ({
  scene: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  row: { alignItems: "center", minHeight: "100%" },
  slot: { alignItems: "center" },
  dish: { alignItems: "center", justifyContent: "center", backgroundColor: colors.plate, boxShadow: `0px 7px 0px ${colors.tableShade}` },
  front: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignContent: "center", alignItems: "center", justifyContent: "center", gap: 4 },
  back: { alignItems: "center", gap: 10 },
  fact: { flexDirection: "row", alignItems: "center", gap: 8 },
  tabular: { fontVariant: ["tabular-nums"] },
}));
