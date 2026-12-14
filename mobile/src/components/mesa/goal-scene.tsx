import { View } from "react-native";
import { fmtNumber } from "@shared/lib/format";
import { dialShare, goalFoods, rimReach, TABLE_PLATE, type GoalRim } from "@shared/lib/one-table";
import type { Profile } from "@shared/types";
import { AppText } from "@/components/ui";
import { FoodArt } from "@/components/ui/food-art";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { PlateFace } from "./plate-face";
import { RimKnob } from "./rim-knob";
import { plateBox, useMorph, type Box, type Stage } from "./stage";

const MIN_TEXT = 13;
const FOOD_WIDTH = 72;

/** A meta do dia na borda do mesmo prato (GoalScene do web): girar muda as calorias, e as gramas acompanham. */
export function GoalScene({
  stage,
  from,
  profile,
  today,
  rim,
  value,
  text,
  onChange,
}: {
  stage: Stage;
  from: Box | null;
  profile: Profile;
  today: string;
  rim: GoalRim;
  value: number;
  text: string;
  onChange: (value: number) => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const box = plateBox(stage);
  const { unit } = stage;
  const motion = useMorph(from, box);
  const scale = box.size / TABLE_PLATE.size;
  const big = unit * 11.4;
  const small = Math.max(MIN_TEXT, unit * 4.2);
  const label = Math.max(MIN_TEXT, unit * 4.6);
  const art = unit * 11;
  const tall = art + 2 + label * 1.25;
  return (
    <PlateFace box={box} share={rimReach(dialShare(value, rim))} tone={colors.tomato} isSteady motion={motion} testID="goal-plate">
      <View pointerEvents="none" style={styles.core}>
        <AppText isExact size={big} lineHeight={big * 1.18} color={colors.plateInk} maxFontSizeMultiplier={1.15} style={styles.tabular}>
          {fmtNumber(value)}
        </AppText>
        <AppText isExact size={small} lineHeight={small * 1.25} color={colors.plateInk2} maxFontSizeMultiplier={1.15}>
          kcal
        </AppText>
      </View>
      {goalFoods(profile, value, today).map(({ art: name, grams, name: macro, x, y }) => (
        <View
          key={name}
          accessible
          accessibilityLabel={`${fmtNumber(grams)} g de ${macro}`}
          style={[styles.food, { left: x * scale - FOOD_WIDTH / 2, top: y * scale - tall / 2 }]}
        >
          <FoodArt art={name} size={art} />
          <AppText isExact size={label} lineHeight={label * 1.25} color={colors.plateInk} maxFontSizeMultiplier={1.1} style={styles.tabular}>
            {fmtNumber(grams)} g
          </AppText>
        </View>
      ))}
      {rim.isFree && (
        <RimKnob size={box.size} value={value} range={rim} label="Meta de calorias" text={`${fmtNumber(value)} kcal. ${text}`} onChange={onChange} />
      )}
    </PlateFace>
  );
}

const useStyles = makeStyles(() => ({
  core: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  food: { position: "absolute", width: FOOD_WIDTH, alignItems: "center", gap: 2 },
  tabular: { fontVariant: ["tabular-nums"] },
}));
