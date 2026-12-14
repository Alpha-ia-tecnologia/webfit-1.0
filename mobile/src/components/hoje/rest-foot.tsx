import { Pressable, View } from "react-native";
import type { PhosphorName } from "@shared/design/phosphor";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** O pé da gaveta: as telas que saíram da barra quando o Hoje virou uma mesa só. */
export function RestFoot({
  unread,
  onDiary,
  onReminders,
  onQuick,
  onEdit,
}: {
  unread: number;
  onDiary: () => void;
  onReminders: () => void;
  onQuick: () => void;
  onEdit: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const item = (icon: PhosphorName, text: string, label: string, onPress: () => void, hasDot = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <View>
        <Phosphor name={icon} size={28} color={colors.text} />
        {hasDot && <View style={styles.dot} />}
      </View>
      <AppText size={fontSize.base} maxFontSizeMultiplier={1.3}>
        {text}
      </AppText>
    </Pressable>
  );
  return (
    <View style={styles.foot}>
      {item("bookOpen", "Diário", "Diário", onDiary)}
      {item("bell", "Lembretes", `Lembretes${unread ? `, ${unread} não lidos` : ""}`, onReminders, unread > 0)}
      {item("plus", "Registro", "Registro rápido", onQuick)}
      {item("slidersHorizontal", "Editar", "Editar Hoje", onEdit)}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  foot: { flexDirection: "row", justifyContent: "space-evenly", paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.tableLine },
  item: { minWidth: 68, minHeight: 64, alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 14 },
  pressed: { backgroundColor: colors.wash },
  dot: { position: "absolute", top: -2, right: -4, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.tomato },
}));
