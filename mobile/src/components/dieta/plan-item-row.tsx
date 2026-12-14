import { ArrowLeftRight, Salad } from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { allergenIn } from "@shared/lib/allergens";
import { PLAN_DAY_COPY } from "@shared/lib/diet-week";
import { glyphForFood, glyphForName } from "@shared/lib/food-glyph";
import { fmtNumber } from "@shared/lib/format";
import type { ResolvedItem } from "@shared/lib/taco-match";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, FoodGlyph } from "@/components/ui";
import { selectionHaptic } from "@/lib/haptics";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { AllergenBadge } from "./planned-items";

type Props = {
  entry: ResolvedItem;
  /** Trocas revisadas do item (o texto do plano). */
  swaps: readonly string[];
  /** "no lugar de arroz branco cozido": o item trocado no dia. */
  replaces?: string;
  allergyTokens: readonly string[];
  /** Gramas ao lado da medida caseira (nunca em perfil calmo ou sensível). */
  showGrams: boolean;
  /** Na próxima refeição (fundo verde-claro) o realce da troca aberta é o branco da página. */
  isOnWash: boolean;
};

/**
 * Item do plano na refeição aberta (PlanItemRow do web): emoji, nome, medida caseira em destaque e as gramas em
 * segundo plano; as setas de troca só quando há trocas revisadas (abrem a lista, sem IA). Os números nutricionais
 * ficam na barra da refeição (TACO), nunca aqui.
 */
export function PlanItemRow({ entry, swaps, replaces, allergyTokens, showGrams, isOnWash }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isOpen, setOpen] = useState(false);
  const { item, food, status } = entry;
  const glyph = (food ? glyphForFood(food) : null) ?? glyphForName(item.alimento);
  const grams = showGrams && item.gramas ? `${fmtNumber(item.gramas)}\u00a0g` : null;
  const toggle = () => {
    selectionHaptic();
    setOpen(!isOpen);
  };
  return (
    <View role="listitem" style={styles.item}>
      <View style={styles.row}>
        <FoodGlyph glyph={glyph} icon={Salad} size={34} />
        <View style={styles.text}>
          <AppText size={fontSize.lg} lineHeight={fontSize.lg * 1.3}>
            {item.alimento}
          </AppText>
          {item.medidaCaseira || grams ? (
            <AppText size={fontSize.base} lineHeight={fontSize.base * 1.35} color={colors.muted} style={styles.tabular}>
              {item.medidaCaseira ? <AppText size={fontSize.base} lineHeight={fontSize.base * 1.35}>{item.medidaCaseira}</AppText> : null}
              {item.medidaCaseira && grams ? " · " : ""}
              {grams}
            </AppText>
          ) : null}
          {replaces || status === "allergen" ? (
            <View style={styles.tags}>
              {replaces ? (
                <AppText size={fontSize.sm} color={colors.muted} style={styles.swapTag}>
                  {PLAN_DAY_COPY.swapTag(replaces)}
                </AppText>
              ) : null}
              {status === "allergen" ? <AllergenBadge /> : null}
            </View>
          ) : null}
        </View>
        {swaps.length ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={PLAN_DAY_COPY.itemSwapLabel(item.alimento, swaps.length)}
            accessibilityState={{ expanded: isOpen }}
            {...webAttrs({ "aria-expanded": isOpen })}
            onPress={toggle}
            style={styles.swapHit}
          >
            {({ pressed }) => (
              <View style={[styles.swap, isOpen && (isOnWash ? styles.swapOpenOnWash : styles.swapOpen), pressed && styles.pressed]}>
                <ArrowLeftRight size={20} color={colors.text} />
              </View>
            )}
          </Pressable>
        ) : null}
      </View>
      {swaps.length && isOpen ? (
        <View style={styles.swaps}>
          <AppText size={fontSize.md}>
            Troque por:
          </AppText>
          <View role="list" aria-label={`Trocas para ${item.alimento}`} style={styles.swapList}>
            {swaps.map((swap) => (
              <View key={swap} role="listitem" style={styles.swapItem}>
                <AppText size={fontSize.md}>
                  {swap}
                </AppText>
                {allergenIn(swap, allergyTokens, "food") ? <AllergenBadge /> : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  item: { minHeight: 54, paddingVertical: 6, justifyContent: "center", gap: 6 },

  row: { flexDirection: "row", alignItems: "center", gap: 12, minWidth: 0 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  tabular: { fontVariant: ["tabular-nums"] },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  /** "Trocar": só o ícone, 44 px de toque. */
  swapHit: { minHeight: 44, justifyContent: "center", flexShrink: 0, width: 44 },
  swap: { alignItems: "center", minHeight: 40, borderRadius: 12, justifyContent: "center" },
  swapOpen: { backgroundColor: colors.surface2 },
  pressed: { transform: [{ scale: 0.96 }] },
  swaps: { gap: 4, paddingLeft: 46, paddingBottom: 8 },
  swapList: { gap: 4 },
  swapItem: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6, rowGap: 4 },
  swapTag: { flexShrink: 1 },
  swapOpenOnWash: { backgroundColor: colors.bg },
}));
