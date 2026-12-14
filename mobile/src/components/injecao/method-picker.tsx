import { Pressable, View } from "react-native";
import { METHODS } from "@shared/lib/injection";
import type { InjectionMethod } from "@shared/types";
import { AppText, Card } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";
import { MethodArt } from "./method-art";

const CARD_MIN = 104;

/** "Como você aplica?": frasco e seringa, caneta com seletor ou caneta de dose única (SERINGA-08). */
export function MethodPicker({ value, onChange }: { value: InjectionMethod; onChange: (method: InjectionMethod) => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Card>
      <AppText heading size={fontSize["2xl"]} accessibilityRole="header">
        Como você aplica?
      </AppText>
      <View accessibilityRole="radiogroup" accessibilityLabel="Como você aplica?" style={styles.row}>
        {METHODS.map((m) => {
          const isOn = m.key === value;
          return (
            <Pressable
              key={m.key}
              accessibilityRole="radio"
              accessibilityLabel={m.label}
              accessibilityState={{ checked: isOn }}
              aria-checked={isOn}
              onPress={() => onChange(m.key)}
              style={({ pressed }) => [styles.option, isOn && styles.optionOn, pressed && styles.pressed]}
            >
              <MethodArt method={m.key} />
              <AppText heading size={fontSize.md} align="center">
                {m.label}
              </AppText>
              <AppText size={fontSize.sm} color={colors.muted} align="center">
                {m.hint}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", gap: 6 },
  option: {
    flex: 1,
    minWidth: 0,
    minHeight: CARD_MIN,
    alignItems: "center",
    gap: 2,
    paddingTop: 10,
    paddingBottom: 12,
    paddingHorizontal: 4,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.surface2,
    backgroundColor: colors.surface2,
  },
  optionOn: { borderColor: colors.text, backgroundColor: colors.bg },
  pressed: { transform: [{ scale: 0.97 }] },
}));
