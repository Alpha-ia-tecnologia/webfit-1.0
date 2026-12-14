import { Check, FlaskConical, Info, PenLine, RefreshCw, Syringe, type AppIcon } from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import type { SafetyItem, SafetyKey } from "@shared/lib/injection";
import { AppText, Card } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

const ICONS: Record<SafetyKey, AppIcon> = {
  conc: FlaskConical,
  syringe: Syringe,
  needle: RefreshCw,
  pen: PenLine,
};
const HIDDEN = { "aria-hidden": true, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;

/**
 * "Antes de aplicar" (conceito 10; SafetyChecklist do web): uma conferência por linha, com ícone e marcação. Só informativo:
 * tudo começa desmarcado a cada visita, nada fica salvo e nada bloqueia o registro.
 */
export function SafetyChecklist({ items }: { items: readonly SafetyItem[] }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [checked, setChecked] = useState<ReadonlySet<SafetyKey>>(() => new Set());
  const toggle = (key: SafetyKey) =>
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <Card style={styles.card} testID="safety-checklist">
      <AppText heading size={fontSize["2xl"]} accessibilityRole="header">
        Antes de aplicar
      </AppText>
      <View role="group" aria-label="Antes de aplicar" >
        {items.map((item) => {
          const Icon = ICONS[item.key];
          const isOn = checked.has(item.key);
          return (
            <Pressable
              key={item.key}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isOn }}
              accessibilityLabel={`${item.title}, ${item.sub}`}
              onPress={() => toggle(item.key)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.icon} {...HIDDEN}>
                <Icon size={22} color={colors.text} />
              </View>
              <View style={styles.texts} {...HIDDEN}>
                <AppText heading size={fontSize.lg}>
                  {item.title}
                </AppText>
                <AppText color={colors.muted}>{item.sub}</AppText>
              </View>
              <View collapsable={false} style={[styles.box, isOn && styles.boxOn]} {...HIDDEN}>
                {isOn ? <Check size={16} color={colors.white} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.note}>
        <Info size={18} color={colors.muted} />
        <AppText color={colors.muted} style={styles.grow}>
          Informativo · siga a prescrição médica
        </AppText>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 4, paddingVertical: 18 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 60,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },
  pressed: { backgroundColor: colors.wash },
  icon: { width: 26, alignItems: "center" },
  texts: { flex: 1, minWidth: 0 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.inkOff,
    alignItems: "center",
    justifyContent: "center",
  },
  boxOn: { borderColor: colors.fill, backgroundColor: colors.fill },
  note: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 10 },
  grow: { flexShrink: 1, minWidth: 0 },
}));
