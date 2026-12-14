import { Clock, Thermometer, Timer, Users, Utensils, type AppIcon } from "@/components/ui/icons";
import { View } from "react-native";
import { recipeChips } from "@shared/lib/recipe-set";
import type { RecipeCard } from "@shared/types";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** Ícones dos chips na ordem de recipeChips: refeição, tempo e rendimento. */
const CHIP_ICONS: AppIcon[] = [Utensils, Clock, Users];

/** Chips "Almoço", "20 min", "2 porções" com os ícones de refeição, tempo e rendimento. */
export function RecipeChips({ card }: { card: RecipeCard }) {
  const styles = useStyles();
  return (
    <View style={styles.chips}>
      {recipeChips(card).map((text, i) => (
        <Chip key={i} icon={CHIP_ICONS[i]!} text={text} />
      ))}
    </View>
  );
}

/** Tempo e temperatura de um passo ("25 min", "200 °C"), de stepExtras. */
export function StepExtras({ extras }: { extras: string[] }) {
  const styles = useStyles();
  if (!extras.length) return null;
  return (
    <View style={styles.chips}>
      {extras.map((text) => (
        <Chip key={text} icon={text.endsWith("°C") ? Thermometer : Timer} text={text} />
      ))}
    </View>
  );
}

function Chip({ icon: Icon, text }: { icon: AppIcon; text: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.chip}>
      <Icon size={16} color={colors.muted} />
      <AppText size={fontSize.base} color={colors.muted}>
        {text}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5 },
}));
