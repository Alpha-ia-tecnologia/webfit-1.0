import {
  Activity,
  Droplet,
  Gauge,
  HeartPulse,
  Scale,
  ShieldCheck,
  Stethoscope,
  Syringe,
  TestTube,
  type AppIcon,
} from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import {
  CARE_BUTTON_LABEL,
  CARE_NOTES_CLOSING,
  CARE_SHEET_TITLE,
  careItemsOf,
  type CareIconKey,
  type CareItem,
} from "@shared/lib/conditions";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Button, Sheet } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** Ícones dos cuidados (os nomes vêm de lib/conditions, compartilhados com o web). */
export const CARE_ICON: Record<CareIconKey, AppIcon> = {
  heartPulse: HeartPulse,
  droplet: Droplet,
  testTube: TestTube,
  activity: Activity,
  gauge: Gauge,
  scale: Scale,
  syringe: Syringe,
  shieldCheck: ShieldCheck,
  stethoscope: Stethoscope,
};
const HIDDEN = {
  "aria-hidden": true,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

const keyOf = (item: CareItem) => (item.key === "outro" ? item.text : item.key);

/**
 * Cuidados do perfil junto das metas (CareChips do web): um chip neutro por cuidado ("Pressão alta",
 * "Glicose", "Caneta"…) e o botão-texto "Cuidados"; qualquer um abre a folha "Cuidados do seu perfil"
 * (ícone, rótulo e frase curta por cuidado; o fechamento como nota de rodapé). Só texto: sem números,
 * dados do corpo ou dose; aparece também com "Ocultar calorias".
 */
export function CareChips({ notes }: { notes: readonly string[] }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isOpen, setOpen] = useState(false);
  const items = careItemsOf(notes);
  if (!items.length) return null;
  const open = () => setOpen(true);
  return (
    <View style={styles.row} role="group" aria-label={CARE_SHEET_TITLE} testID="care-chips">
      {items.map((item) => {
        const Icon = CARE_ICON[item.icon];
        return (
          <Pressable
            key={keyOf(item)}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            {...webAttrs({ "aria-haspopup": "dialog" })}
            onPress={open}
            style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
          >
            <Icon size={18} color={colors.text} />
            <AppText size={fontSize.sm}>
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
      <Button label={CARE_BUTTON_LABEL} variant="text" size="sm" icon={Stethoscope} onPress={open} />
      {isOpen && <CareSheet items={items} onClose={() => setOpen(false)} />}
    </View>
  );
}

/** "Cuidados do seu perfil": ícone, rótulo e frase curta por cuidado, com o fechamento no pé. */
export function CareSheet({ items, onClose }: { items: readonly CareItem[]; onClose: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Sheet visible title={CARE_SHEET_TITLE} onClose={onClose}>
      <View role="list" style={styles.list}>
        {items.map((item) => {
          const Icon = CARE_ICON[item.icon];
          return (
            <View key={keyOf(item)} role="listitem" style={styles.item}>
              <View style={styles.icon} {...HIDDEN}>
                <Icon size={24} color={colors.text} />
              </View>
              <View style={styles.copy}>
                <AppText size={fontSize.lg}>
                  {item.label}
                </AppText>
                <AppText size={fontSize.md} color={colors.muted}>
                  {item.body}
                </AppText>
              </View>
            </View>
          );
        })}
      </View>
      <AppText size={fontSize.sm} color={colors.muted} style={styles.closing}>
        {CARE_NOTES_CLOSING}
      </AppText>
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  // .care-chips: chips e "Cuidados" numa linha que quebra.
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6, rowGap: 8 },
  // .care-chip: 32 px, raio total, tom neutro.
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 34,
    paddingLeft: 10,
    paddingRight: 12,
    borderRadius: 10,
    backgroundColor: colors.surface2,
  },
  pressed: { backgroundColor: colors.surface2, transform: [{ scale: 0.97 }] },
  // Folha: .care-sheet-list / .care-sheet-icon / .care-sheet-closing.
  list: { gap: 14 },
  item: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  icon: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  closing: { paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderSoft },
}));
