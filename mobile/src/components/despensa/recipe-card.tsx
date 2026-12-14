import { Apple, Check, ChefHat, Clock, Coffee, Moon, Plus, Users, UtensilsCrossed, type AppIcon } from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { plural } from "@shared/lib/format";
import { pantryEmoji } from "@shared/lib/pantry-view";
import {
  coverageCount,
  fmtMinutes,
  RECIPE_ALL_HOME,
  recipeCoverage,
  recipeEmoji,
  recipeMissingPill,
  recipeSeal,
  recipeSealLabel,
} from "@shared/lib/recipe-set";
import { mergeSuggestions, recipeShoppingSuggestions, shoppingKey } from "@shared/lib/shopping-list";
import { visiblePlainText } from "@shared/lib/text";
import type { PantryItem, RecipeCard as Card } from "@shared/types";
import { AppText, Button, SegmentMeter } from "@/components/ui";
import { EmojiArt } from "@/components/ui/emoji-art";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { RecipeSheet } from "./recipe-sheet";
import { ShoppingSuggestSheet } from "./shopping-suggest-sheet";

const MEAL_ICON: Record<string, AppIcon> = {
  "Café da manhã": Coffee,
  "Lanche da manhã": Apple,
  Almoço: UtensilsCrossed,
  "Lanche da tarde": Apple,
  Lanche: Apple,
  Jantar: Moon,
  Ceia: Moon,
};
/** Desenhos pequenos ao lado do prato (decorativos): os itens da casa, sem repetir o do prato. */
const MAX_SIDE_GLYPHS = 3;
const DISH_SIZE = 72;
const SIDE_SIZE = 34;
const HIDDEN = {
  "aria-hidden": true,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

function sideGlyphs(card: Card, dish: string): string[] {
  const glyphs = card.ingredientesCasa.map((item) => pantryEmoji(item.nome));
  return [...new Set(glyphs)].filter((glyph) => glyph !== dish).slice(0, MAX_SIDE_GLYPHS);
}

/**
 * "+ Lista": o que falta desta receita e ainda não está na lista vai para a folha de sugestões; tudo já na lista →
 * "Na lista". Sem nada a comprar (ou receita antiga), nada aparece.
 */
function RecipeListButton({ card, name, hide, today }: { card: Card; name: string; hide: boolean; today: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const [isOpen, setOpen] = useState(false);
  const keys = new Set(card.faltaComprar.map((item) => shoppingKey(item.nome)));
  const own = recipeShoppingSuggestions(state, today, hide).filter((s) => keys.has(s.key));
  if (!own.length) return null;
  const pending = mergeSuggestions(state.shoppingList, [own]);
  return (
    <>
      {pending.length ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Lista: incluir o que falta de ${name}`}
          onPress={() => setOpen(true)}
          style={styles.listTarget}
        >
          {({ pressed }) => (
            <View style={[styles.listBtn, pressed && styles.listPressed]}>
              <Plus size={16} color={colors.text} />
              <AppText heading size={fontSize.md}>
                Lista
              </AppText>
            </View>
          )}
        </Pressable>
      ) : (
        <View style={styles.listBtn}>
          <Check size={16} color={colors.text} />
          <AppText heading size={fontSize.md}>
            Na lista
          </AppText>
        </View>
      )}
      <ShoppingSuggestSheet visible={isOpen} preset={pending} onClose={() => setOpen(false)} />
    </>
  );
}

/** "Almoço", "35 min", "3 porções": ícone e texto, sem fundo. */
function MetaItem({ icon: Icon, text }: { icon: AppIcon; text: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.metaItem}>
      <Icon size={16} color={colors.muted} />
      <AppText size={fontSize.base} color={colors.muted}>
        {text}
      </AppText>
    </View>
  );
}

type Props = {
  card: Card;
  pantry: readonly PantryItem[];
  hide: boolean;
  today: string;
  /** Largura no carrossel. */
  width: number;
};

/**
 * Cartão de uma receita estruturada: os desenhos do prato, a refeição, o tempo e as porções, o que ela aproveita, "8 de 9 ingredientes
 * em casa" com a barra de segmentos, o que falta e "Modo preparo". A IA devolve dados; o app desenha emoji, cobertura
 * e selo (básicos marcados contam como em casa).
 */
export function RecipeCard({ card, pantry, hide, today, width }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const [isOpen, setOpen] = useState(false);
  // Um nome mascarado para o título, o botão, o painel e o nome acessível do cartão.
  const name = visiblePlainText(card.nome, hide);
  const coverage = recipeCoverage(card, pantry, today, state.kitchenBasics);
  const seal = recipeSeal(card, pantry, today);
  const missing = recipeMissingPill(card);
  const dish = recipeEmoji(card);
  const MealIcon = MEAL_ICON[card.refeicao] ?? UtensilsCrossed;
  const sealName = seal ? visiblePlainText(seal.itemName, hide) : "";
  return (
    <View role="article" accessibilityLabel={name} testID="recipe-card" style={[styles.card, { width }]}>
      <View style={styles.hero} {...HIDDEN}>
        <EmojiArt emoji={dish} size={DISH_SIZE} />
        {sideGlyphs(card, dish).map((glyph) => (
          <EmojiArt key={glyph} emoji={glyph} size={SIDE_SIZE} />
        ))}
      </View>
      <View style={styles.body}>
        <AppText heading size={fontSize.xl} numberOfLines={2} accessibilityRole="header">
          {name}
        </AppText>
        <View style={styles.meta}>
          <MetaItem icon={MealIcon} text={card.refeicao} />
          <MetaItem icon={Clock} text={fmtMinutes(card.tempoMin)} />
          <MetaItem icon={Users} text={plural(card.porcoes, "porção", "porções")} />
        </View>
        {seal ? (
          <View
            testID="recipe-seal"
            accessible
            role="img"
            accessibilityLabel={`Usa ${sealName}, que ${seal.pill.full.toLocaleLowerCase("pt-BR")}`}
          >
            <AppText size={fontSize.md} numberOfLines={1}>
              {recipeSealLabel(sealName)}
            </AppText>
          </View>
        ) : null}
        <View style={styles.coverage} testID="recipe-coverage">
          <AppText size={fontSize.md}>
            {`${coverageCount(coverage)} ${coverage.total === 1 ? "ingrediente" : "ingredientes"} em casa`}
          </AppText>
          <SegmentMeter value={coverage.have} total={coverage.total} missing={coverage.total - coverage.have} size="sm" />
        </View>
        <View style={styles.missingRow}>
          {missing ? (
            <AppText size={fontSize.md} numberOfLines={1} style={styles.shrink}>
              {visiblePlainText(missing.text, hide)}
              {missing.isOptional ? (
                <AppText size={fontSize.base} color={colors.muted}>
                  {" · opcional"}
                </AppText>
              ) : null}
              {missing.more > 0 ? (
                <AppText size={fontSize.base} color={colors.muted}>
                  {` +${missing.more}`}
                </AppText>
              ) : null}
            </AppText>
          ) : (
            <AppText size={fontSize.md}>
              {RECIPE_ALL_HOME}
            </AppText>
          )}
          {missing ? <RecipeListButton card={card} name={name} hide={hide} today={today} /> : null}
        </View>
        <Button label="Modo preparo" accessibilityLabel={`Modo preparo: ${name}`} icon={ChefHat} wide style={styles.cook} onPress={() => setOpen(true)} />
      </View>
      <RecipeSheet visible={isOpen} card={card} name={name} coverage={coverage} hide={hide} onClose={() => setOpen(false)} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { borderRadius: 18, backgroundColor: colors.surface2, overflow: "hidden" },
  hero: { flexDirection: "row", alignItems: "flex-end", gap: 10, paddingTop: 18, paddingHorizontal: 16 },
  shrink: { flexShrink: 1 },
  body: { flex: 1, gap: 12, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 16 },
  meta: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 4, marginTop: -6 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  coverage: { gap: 8, marginTop: 2 },
  missingRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 6 },
  /** "+ Lista": 34 px à vista, alvo de 44 px (margens negativas, sem crescer a linha). */
  listTarget: { minHeight: 44, marginVertical: -5, justifyContent: "center" },
  listBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.bg,
  },
  listPressed: { backgroundColor: colors.wash },
  /** Os cartões do carrossel têm a mesma altura: o botão fica embaixo. */
  cook: { marginTop: "auto" },
}));
