import { Plus, StarFilled, Trash2 } from "@/components/ui/icons";
import { useEffect, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { mealTotals } from "@shared/lib/domain";
import { onePerCategory } from "@shared/lib/food-categories";
import { fmtNumber, plural } from "@shared/lib/format";
import type { Dish } from "@shared/lib/meals";
import { AppText } from "@/components/ui";
import { focusNode } from "@/lib/focus";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { FoodThumb } from "./food-icon";
import { SectionTitle } from "./food-section";

const TILES_PER_CARD = 3;
const CARD_WIDTH = 168;

type Props = {
  dishes: Dish[];
  hideCalories: boolean;
  busy: boolean;
  /** Prato restaurado pelo "Desfazer": o foco volta para o cartão dele. */
  focusId?: string | null;
  onFocused?: () => void;
  onLoad: (dish: Dish) => void;
  onLogNow: (dish: Dish) => void;
  onRemoveFavorite: (dish: Dish) => void;
  /** Título "Seus pratos" acima (fora do painel do histórico, que já tem o título). */
  showTitle?: boolean;
  /** scroll = carrossel sob a busca; grid = duas colunas no painel do histórico do cabeçalho. */
  layout?: "scroll" | "grid";
};

/**
 * "Seus pratos": cartões que repetem uma refeição. Tocar no cartão carrega os itens para
 * conferir; o "+" registra na hora; favoritos podem ser removidos. Enquanto grava, "+" e
 * "remover" ignoram toques mas continuam focáveis.
 */
export function DishCards({
  dishes,
  hideCalories,
  busy,
  focusId,
  onFocused,
  onLoad,
  onLogNow,
  onRemoveFavorite,
  showTitle = true,
  layout = "scroll",
}: Props) {
  const isGrid = layout === "grid";
  const styles = useStyles();
  const colors = useThemeColors();
  const cards = useRef(new Map<string, View>());
  useEffect(() => {
    if (!focusId) return;
    const card = cards.current.get(focusId);
    if (!card) return;
    focusNode(card);
    onFocused?.();
  }, [focusId, dishes, onFocused]);
  const list = (
        <View style={[styles.list, isGrid && styles.grid]} role="list">
          {dishes.map((dish) => {
            const isFavorite = dish.kind === "favorito";
            const calories = mealTotals(dish.items).calories;
            return (
              <View key={`${dish.kind}-${dish.id}`} style={[styles.card, isGrid && styles.cardGrid]} role="listitem">
                {/* O cartão inteiro carrega o prato; "+" e "remover" ficam por cima. */}
                <Pressable
                  ref={(node) => {
                    if (node) cards.current.set(dish.id, node);
                    else cards.current.delete(dish.id);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={dish.loadLabel}
                  onPress={() => onLoad(dish)}
                  style={({ pressed }) => [StyleSheet.absoluteFill, styles.fill, pressed && styles.loadPressed]}
                />
                <View style={styles.content}>
                  <View style={styles.tiles} testID="dish-tiles">
                    {onePerCategory(
                      dish.items.map((i) => i.food),
                      TILES_PER_CARD,
                    ).map((food) => (
                      <FoodThumb key={food.id} food={food} size={34} />
                    ))}
                  </View>
                  <View style={[styles.title, isFavorite && styles.titleFavorite]}>
                    {isFavorite ? <StarFilled size={14} color={colors.sun} /> : null}
                    <AppText heading size={fontSize.md} numberOfLines={2} style={styles.titleText}>
                      {dish.title}
                    </AppText>
                  </View>
                  <View style={styles.meta}>
                    <AppText size={fontSize.sm} color={colors.muted}>
                      {dish.when ? `${dish.when} · ` : ""}
                      {plural(dish.items.length, "item", "itens")}
                    </AppText>
                    {!hideCalories && (
                      <AppText size={fontSize.sm} color={colors.muted}>
                        {fmtNumber(calories)} kcal
                      </AppText>
                    )}
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={dish.logLabel}
                  accessibilityState={{ disabled: busy, busy }}
                  disabled={busy}
                  tabIndex={0}
                  onPress={() => !busy && onLogNow(dish)}
                  style={({ pressed }) => [styles.add, pressed && styles.addPressed, busy && styles.disabled]}
                >
                  <Plus size={20} color={colors.text} />
                </Pressable>
                {isFavorite ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remover favorito ${dish.title}`}
                    accessibilityState={{ disabled: busy, busy }}
                    disabled={busy}
                    tabIndex={0}
                    onPress={() => !busy && onRemoveFavorite(dish)}
                    style={styles.removeHit}
                  >
                    {({ pressed }) => (
                      <View style={[styles.remove, pressed && styles.addPressed, busy && styles.disabled]}>
                        <Trash2 size={16} color={colors.muted} />
                      </View>
                    )}
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
  );
  return (
    <View style={styles.section}>
      {showTitle && <SectionTitle>Seus pratos</SectionTitle>}
      {isGrid ? (
        list
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.scroller}
          contentContainerStyle={styles.scrollerContent}
          testID="dish-scroller"
        >
          {list}
        </ScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  section: { gap: 10 },
  scroller: { marginHorizontal: -16 },
  scrollerContent: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
  list: { flexDirection: "row", gap: 8 },
  grid: { flexWrap: "wrap" },
  /** Duas colunas no painel do histórico. */
  cardGrid: { width: "auto", flexBasis: "45%", flexGrow: 1 },
  card: { width: CARD_WIDTH, minHeight: 148, borderRadius: 16, backgroundColor: colors.surface2 },

  fill: { borderRadius: 16 },
  loadPressed: { backgroundColor: colors.wash },
  // O conteúdo não recebe toques: o cartão (atrás) carrega o prato.
  content: { flex: 1, gap: 6, paddingTop: 14, paddingHorizontal: 14, paddingBottom: 14, pointerEvents: "none" },
  tiles: { flexDirection: "row", gap: 4 },
  title: { flexDirection: "row", alignItems: "center", gap: 4 },
  titleFavorite: { paddingRight: 24 },
  titleText: { flexShrink: 1 },
  meta: { marginTop: "auto", marginRight: 48 },
  add: {
    position: "absolute",
    right: 8,
    bottom: 8,
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
  },
  addPressed: { transform: [{ scale: 0.92 }] },
  /** Gravando ([aria-disabled] do web): esmaecido, mas ainda focável. */
  disabled: { opacity: 0.6 },
  /** Toque de 44 px no canto (sem hitSlop, que o web ignora); o desenho fica no meio. */
  removeHit: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  remove: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
}));
