import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { GROUP_ART } from "@shared/lib/food-art";
import { dayVariety, FOOD_GROUP_TOTAL, FOOD_GROUPS, VARIETY_COPY } from "@shared/lib/food-groups";
import { srOnly, webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Sheet } from "@/components/ui";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { TableLine } from "@/components/ui/table-line";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

const ART_SIZE = 30;

/**
 * Variedade do dia (DIARIO-12, QualityCard do web): os 7 grupos do Guia Alimentar em desenhos, com cor quando apareceram
 * nas refeições. Só aparece com pelo menos uma refeição com alimentos. Lê só tipo, data e alimentos, nunca calorias: é
 * igual com "Ocultar calorias" e para perfis sensíveis. Sem vermelho, sem comemoração, sem sequência. Tocar mostra os
 * nomes.
 */
export function QualityCard({ date }: { date: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const [isOpen, setOpen] = useState(false);
  const variety = useMemo(() => dayVariety(state.diary, date), [state.diary, date]);
  if (!variety.mealCount) return null;
  const present = new Set<string>(variety.present);
  return (
    <TableLine testID="diary-quality">
      <AppText accessibilityRole="header" style={srOnly}>
        {VARIETY_COPY.title}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={variety.speech}
        {...webAttrs({ "aria-haspopup": "dialog" })}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        {FOOD_GROUPS.map((group) => (
          <FoodArt key={group.key} art={GROUP_ART[group.key]} size={ART_SIZE} isIdle={!present.has(group.key)} />
        ))}
      </Pressable>
      <Sheet visible={isOpen} title={VARIETY_COPY.title} onClose={() => setOpen(false)}>
        <AppText size={fontSize.lg}>
          {variety.count} de {FOOD_GROUP_TOTAL} grupos de alimentos
        </AppText>
        <View role="list" aria-label={VARIETY_COPY.legend}>
          {FOOD_GROUPS.map((group) => {
            const isPresent = present.has(group.key);
            return (
              <View key={group.key} role="listitem" style={styles.item} testID={isPresent ? "quality-present" : "quality-absent"}>
                <FoodArt art={GROUP_ART[group.key]} size={ART_SIZE} isIdle={!isPresent} />
                <AppText size={fontSize.lg} color={isPresent ? colors.text : colors.muted} style={styles.label}>
                  {group.short}
                </AppText>
                {isPresent ? (
                  <Phosphor name="check" size={22} color={colors.text} />
                ) : (
                  <AppText style={srOnly}>{VARIETY_COPY.absent}</AppText>
                )}
              </View>
            );
          })}
        </View>
        <AppText size={fontSize.base} lineHeight={20} color={colors.muted}>
          {VARIETY_COPY.infoText}
        </AppText>
      </Sheet>
    </TableLine>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 60, paddingVertical: 8 },
  pressed: { backgroundColor: colors.wash },
  item: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 50, borderTopWidth: 1, borderTopColor: colors.tableLine },
  label: { flex: 1, minWidth: 0 },
}));
