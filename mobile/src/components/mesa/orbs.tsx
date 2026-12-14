import { Pressable, View } from "react-native";
import Animated, { cubicBezier, useReducedMotion, type CSSAnimationKeyframes } from "react-native-reanimated";
import { ORB_SPOTS, type TableOrb } from "@shared/lib/one-table";
import { mealWord } from "@shared/lib/diary-day";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { placeOf, type Box, type Stage } from "./stage";

const MIN = 46;
const SIZE = 14.6;
const ART = 0.66;
const IDEAS = { size: 60, left: 14, bottom: 16 } as const;
const FLOAT: CSSAnimationKeyframes = { "0%": { transform: [{ translateY: 0 }] }, "50%": { transform: [{ translateY: -6 }] }, "100%": { transform: [{ translateY: 0 }] } };
const EASE = cubicBezier(0.16, 1, 0.3, 1);

/** Na tela baixa, o de cima e os de baixo param antes da borda do pano: com a sombra e o balanço, cabem inteiros. */
const EDGE = { top: 8, bottom: 6 } as const;
const orbBox = ({ width, height, unit }: Stage, index: number): Box => {
  const size = Math.max(MIN, unit * SIZE);
  const y = (ORB_SPOTS[index]!.y / 100) * height;
  return {
    x: (ORB_SPOTS[index]!.x / 100) * width,
    y: Math.max(size / 2 + EDGE.top, Math.min(height - size / 2 - EDGE.bottom, y)),
    size,
  };
};

/** Os alimentos de costume em volta do prato, a busca e as ideias: o que se toca voa para o prato. */
export function Orbs({
  stage,
  orbs,
  category,
  taken,
  onAdd,
  onSearch,
  onIdeas,
}: {
  stage: Stage;
  orbs: readonly TableOrb[];
  category: string;
  /** Os que já estão no prato. */
  taken: ReadonlySet<string>;
  onAdd: (orb: TableOrb, from: Box) => void;
  onSearch: () => void;
  onIdeas: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const shade = `0px 4px 0px ${colors.tableShade}`;
  const search = orbBox(stage, ORB_SPOTS.length - 1);
  return (
    <>
      <View role="group" accessibilityLabel={`Pôr no prato, ${mealWord(category)}`} pointerEvents="box-none" style={styles.all}>
        {orbs.map((orb, i) => {
          const box = orbBox(stage, i);
          const isTaken = taken.has(orb.food.id);
          return (
            <Animated.View
              key={orb.key}
              pointerEvents={isTaken ? "none" : "auto"}
              aria-hidden={isTaken}
              importantForAccessibility={isTaken ? "no-hide-descendants" : "auto"}
              accessibilityElementsHidden={isTaken}
              style={[
                styles.orb,
                placeOf(box),
                {
                  opacity: isTaken ? 0 : 1,
                  transform: [{ scale: isTaken ? 0.4 : 1 }],
                  transitionProperty: ["opacity", "transform"],
                  transitionDuration: isReduced ? 0 : 250,
                  transitionTimingFunction: EASE,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={orb.name}
                focusable={!isTaken}
                onPress={() => onAdd(orb, box)}
                testID="orb"
                style={({ pressed }) => [styles.disc, { borderRadius: box.size / 2, boxShadow: shade }, pressed && styles.pressed]}
              >
                {/* Balança o desenho, não o botão: o alvo do toque fica parado. */}
                <Animated.View
                  style={
                    !isReduced && {
                      animationName: FLOAT,
                      animationDuration: "4.5s",
                      animationDelay: `${i * -0.7}s`,
                      animationTimingFunction: "ease-in-out",
                      animationIterationCount: "infinite",
                    }
                  }
                >
                  <FoodArt art={orb.art} size={box.size * ART} />
                </Animated.View>
              </Pressable>
            </Animated.View>
          );
        })}
        <View style={[styles.orb, placeOf(search)]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Buscar outro alimento"
            onPress={onSearch}
            style={({ pressed }) => [styles.disc, { borderRadius: search.size / 2, boxShadow: shade }, pressed && styles.pressed]}
          >
            <Phosphor name="magnifyingGlass" size={25} color={colors.plateInk} />
          </Pressable>
        </View>
      </View>
      <View style={styles.ideas}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ideias de refeição"
          onPress={onIdeas}
          style={({ pressed }) => [styles.disc, { borderRadius: IDEAS.size / 2, boxShadow: shade }, pressed && styles.pressed]}
        >
          <Phosphor name="bowlFood" size={30} color={colors.plateInk} />
        </Pressable>
      </View>
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  all: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  orb: { position: "absolute" },
  ideas: { position: "absolute", left: IDEAS.left, bottom: IDEAS.bottom, width: IDEAS.size, height: IDEAS.size },
  disc: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.plate },
  pressed: { transform: [{ scale: 0.92 }] },
}));
