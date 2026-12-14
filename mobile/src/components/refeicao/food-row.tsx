import { Check, Plus } from "@/components/ui/icons";
import { useEffect, useRef } from "react";
import { Pressable, View } from "react-native";
import { friendlyName } from "@shared/lib/food-search";
import { fmtNumber } from "@shared/lib/format";
import { defaultPortion, inferUnit, measureById, qtyFor, rowPortion, type PortionUnit } from "@shared/lib/household-measures";
import { MEAL_TEXT_COPY } from "@shared/lib/meal-text";
import type { FoodItem, MealItem } from "@shared/types";
import { AppText } from "@/components/ui";
import { focusNode } from "@/lib/focus";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { FoodThumb } from "./food-icon";
import { MeasureIcon } from "./measure-icon";
import { PortionEditor } from "./portion-editor";
import { srOnly, webAttrs } from "./web-a11y";

const MACROS = [
  ["Proteínas", "proteinPer100g"],
  ["Carboidratos", "carbsPer100g"],
  ["Gorduras", "fatPer100g"],
] as const;

/** Proteínas, carboidratos e gorduras de uma porção: só no leitor de tela, a bandeja mostra o total em cores. */
function MacroWords({ food, grams }: { food: FoodItem; grams: number }) {
  return (
    <AppText style={srOnly}>
      {MACROS.map(([label, field]) => `${label} ${fmtNumber((food[field] * grams) / 100)} g`).join(", ")}
    </AppText>
  );
}

type PrepProps = { label: string; variants: FoodItem[]; selected: FoodItem; onSelect?: (food: FoodItem) => void };

/** Preparos do alimento (cozido · cru): na bandeja, trocar mantém a porção (a linha fechada só diz o nome). */
function PrepChips({ label, variants, selected, onSelect }: PrepProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.preps} role="group" aria-label={`Preparo de ${label}`}>
      {variants.map((variant) => {
        const isOn = variant.id === selected.id;
        const text = friendlyName(variant.name).prep ?? "simples";
        return (
          <Pressable
            key={variant.id}
            accessibilityRole="button"
            accessibilityLabel={text}
            accessibilityState={{ selected: isOn }}
            {...webAttrs({ "aria-pressed": isOn })}
            onPress={() => onSelect?.(variant)}
            style={styles.prepHit}
          >
            {({ pressed }) => (
              <View style={[styles.prep, isOn && styles.prepOn, pressed && styles.pressed]}>
                <AppText size={fontSize.base} color={isOn ? colors.white : colors.text}>
                  {text}
                </AppText>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

type Props = {
  label: string;
  variants: FoodItem[];
  selected: FoodItem;
  query?: string;
  hideCalories: boolean;
  /** Porção sugerida em gramas (frequentes: a da última vez). */
  suggestion?: number;
  item?: MealItem;
  unit?: PortionUnit;
  /** O alimento acabou de ser adicionado: leva o foco ao "Aumentar" do editor. */
  shouldFocusEditor?: boolean;
  /** Entrou pela descrição sem porção dita (DIARIO-07): "Falta porção" até a pessoa conferir. */
  needsPortion?: boolean;
  onKeepPortion?: () => void;
  onEditorFocused?: () => void;
  onSelect?: (food: FoodItem) => void;
  onAdd: (food: FoodItem, grams: number, unit: PortionUnit) => void;
  onChange: (food: FoodItem, grams: number, unit: PortionUnit) => void;
  onRemove: (food: FoodItem) => void;
};

/**
 * Um alimento na lista (FoodRow do web, conceito 02): o desenho, o nome com o preparo ("Arroz integral,
 * cozido"), porção sugerida em medida caseira, kcal e "+". Na bandeja, o editor
 * de porção, os preparos (quando há mais de um) e o check que tira o item.
 */
export function FoodRow({
  label,
  variants,
  selected,
  query = "",
  hideCalories,
  suggestion,
  item,
  unit,
  shouldFocusEditor = false,
  needsPortion = false,
  onKeepPortion,
  onEditorFocused,
  onSelect,
  onAdd,
  onChange,
  onRemove,
}: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const plusRef = useRef<View>(null);
  // Ao adicionar, o "+" some e o editor aparece (nesta linha ou na do prato, que acaba de
  // montar): o foco vai para o "Aumentar" do editor.
  useEffect(() => {
    if (!shouldFocusEditor || !item) return;
    focusNode(plusRef.current);
    onEditorFocused?.();
  }, [shouldFocusEditor, item, onEditorFocused]);
  const prep = friendlyName(selected.name).prep;
  const title = prep ? `${label}, ${prep}` : label;
  const portion =
    suggestion !== undefined
      ? { unit: inferUnit(selected, suggestion), grams: suggestion }
      : defaultPortion(selected);
  const measure = measureById(selected, portion.unit);
  const portionText = measure
    ? `${rowPortion(qtyFor(portion.grams, measure), measure)} ≈ ${fmtNumber(portion.grams, 1)} g`
    : `${fmtNumber(portion.grams, 1)} g`;
  return (
    <View style={styles.card} role="listitem">
      <View style={styles.main}>
        <FoodThumb food={selected} size={44} />
        <View style={styles.body}>
          <AppText size={fontSize.lg} lineHeight={fontSize.lg * 1.3} accessibilityRole="header">
            {title}
          </AppText>
          {item ? (
            <View style={styles.inRow}>
              <AppText style={srOnly}>Na bandeja</AppText>
              {variants.length > 1 ? <PrepChips label={label} variants={variants} selected={selected} onSelect={onSelect} /> : null}
              {needsPortion ? (
                <>
                  <View style={styles.flag}>
                    <View style={styles.flagDot} />
                    <AppText size={fontSize.base}>
                      {MEAL_TEXT_COPY.missing}
                    </AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${MEAL_TEXT_COPY.keep} de ${label}`}
                    onPress={onKeepPortion}
                    style={({ pressed }) => [styles.keep, pressed && styles.keepPressed]}
                  >
                    <AppText size={fontSize.md}>
                      {MEAL_TEXT_COPY.keep}
                    </AppText>
                  </Pressable>
                </>
              ) : null}
            </View>
          ) : (
            <>
              <View style={styles.portion}>
                <MeasureIcon unit={portion.unit} size={16} color={colors.muted} />
                <AppText size={fontSize.md} color={colors.muted} numberOfLines={1} style={styles.shrink}>
                  {portionText}
                </AppText>
              </View>
              <MacroWords food={selected} grams={portion.grams} />
            </>
          )}
        </View>
        {item ? (
          // O check da bandeja tira o item (mesmo nome acessível do antigo "Remover").
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remover ${selected.name}`}
            onPress={() => onRemove(selected)}
            style={({ pressed }) => [styles.remove, pressed && styles.addPressed]}
          >
            <Check size={22} color={colors.white} />
          </Pressable>
        ) : (
          <>
            {!hideCalories && (
              <View style={styles.kcal}>
                <AppText heading size={fontSize.xl} align="center" style={styles.tabular}>
                  {fmtNumber((selected.caloriesPer100g * portion.grams) / 100)}
                </AppText>
                <AppText size={fontSize.sm} color={colors.muted} align="center">
                  kcal
                </AppText>
              </View>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Adicionar ${selected.name}`}
              onPress={() => onAdd(selected, portion.grams, portion.unit)}
              style={({ pressed }) => [styles.add, pressed && styles.addPressed]}
            >
              <Plus size={22} color={colors.text} />
            </Pressable>
          </>
        )}
      </View>
      {item && (
        <PortionEditor
          food={item.food}
          grams={item.grams}
          unit={unit ?? "g"}
          hideCalories={hideCalories}
          plusRef={plusRef}
          onChange={(grams, next) => onChange(item.food, grams, next)}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  main: { flexDirection: "row", alignItems: "center", gap: 12 },
  body: { flex: 1, minWidth: 0, gap: 4 },
  shrink: { flexShrink: 1, minWidth: 0 },
  portion: { flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0 },
  preps: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  /** Toque de 44 px em volta da pílula de 32 (sem hitSlop, que o web ignora), sem mudar o layout. */
  prepHit: { minHeight: 44, marginVertical: -6, justifyContent: "center" },
  prep: {
    minHeight: 32,
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.surface2,
  },
  prepOn: { backgroundColor: colors.fill },
  pressed: { transform: [{ scale: 0.96 }] },
  inRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  // Falta porção: ponto âmbar de 6 px e texto âmbar 900 (atenção, nunca vermelho).
  flag: { flexDirection: "row", alignItems: "center", gap: 6 },
  flagDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.sun },
  /** Botão de texto com 44 px de toque reais; a margem negativa mantém a linha compacta. */
  keep: { minHeight: 44, minWidth: 44, marginVertical: -8, justifyContent: "center", paddingHorizontal: 4 },
  keepPressed: { opacity: 0.7 },

  tabular: { fontVariant: ["lining-nums", "tabular-nums"] },
  kcal: { flexShrink: 0 },
  add: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface2,
  },
  addPressed: { transform: [{ scale: 0.92 }] },
  /** Check da bandeja (tocar tira o item): círculo verde de 44 px com o check branco. */
  remove: {
    alignSelf: "flex-start",
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.fill,
  },
}));
