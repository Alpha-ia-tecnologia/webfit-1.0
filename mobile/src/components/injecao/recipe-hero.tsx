import { Check, History, Info, SlidersHorizontal } from "@/components/ui/icons";
import { Pressable, useWindowDimensions, View } from "react-native";
import {
  fmtConcentration,
  fmtNumber2,
  isPenMethod,
  methodInfo,
  recipeBadge,
  recipeCta,
  recipeHeading,
  syringeProfile,
  type DoseRecipe,
} from "@shared/lib/injection";
import { AppText, Button, Card } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { MethodArt } from "./method-art";
import { SyringeFigure } from "./syringe-figure";

/** Mais estreito que isto, "50 UI" e "0,50 ml" descem para a linha de baixo e o traço entre eles sai. */
const ONE_LINE_WIDTH = 350;
const HIDDEN = { "aria-hidden": true, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;

/** "50 UI / na seringa" e "0,50 ml / volume": o valor em cima, o rótulo embaixo (o dl do web). */
function Fact({ value, label }: { value: string; label: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View>
      <AppText heading size={fontSize.xl} style={styles.tabular}>
        {value}
      </AppText>
      <AppText color={colors.muted}>
        {label}
      </AppText>
    </View>
  );
}

type Props = {
  recipe: DoseRecipe;
  today: string;
  /** Dia estimado da aplicação (só quem acompanha a frequência): "Registrar aplicação de hoje". */
  isDue: boolean;
  onRegister: () => void;
  onOther: () => void;
};

/**
 * "Minha dose de sempre" (SERINGA-01, conceito 10; RecipeHero do web): a última receita com a dose em destaque,
 * UI e ml, a linha da receita, a seringa com "Aspire até aqui" e o registro em dois toques (este botão →
 * confirmar). "Outra dose" abre a calculadora. Dose com 2 casas (convenção de segurança).
 */
export function RecipeHero({ recipe, today, isDue, onRegister, onOther }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isPen = isPenMethod(recipe.method);
  const isOneLine = useWindowDimensions().width >= ONE_LINE_WIDTH;
  const vial =
    !isPen && recipe.units !== null && recipe.volumeMl !== null && recipe.syringeUnits !== null
      ? { units: recipe.units, volumeMl: recipe.volumeMl, syringeUnits: recipe.syringeUnits }
      : null;
  const line = isPen
    ? [recipe.medication, methodInfo(recipe.method).label]
    : [
        recipe.medication,
        recipe.concentrationMgPerMl !== null ? fmtConcentration(recipe.concentrationMgPerMl) : "",
        recipe.syringeUnits !== null ? `Seringa de ${recipe.syringeUnits} UI` : "",
      ].filter(Boolean);
  return (
    <Card testID="injection-recipe" style={styles.card}>
      <View style={styles.head}>
        <AppText heading size={fontSize["2xl"]} accessibilityRole="header" style={styles.title}>
          {recipeHeading(recipe)}
        </AppText>
        <View style={styles.badge}>
          <History size={14} color={colors.muted} />
          <AppText color={colors.muted}>
            {recipeBadge(recipe, today)}
          </AppText>
        </View>
      </View>
      <View style={styles.main}>
        <View style={styles.dose}>
          <AppText heading size={fontSize.hero} lineHeight={fontSize.hero} testID="injection-recipe-dose" style={styles.tabular}>
            {fmtNumber2(recipe.doseMg)}
          </AppText>
          <AppText heading size={fontSize.xl} color={colors.muted}>
            mg
          </AppText>
        </View>
        {vial ? (
          <>
            {isOneLine && <View style={styles.divider} {...HIDDEN} />}
            <View style={styles.vial}>
              <Fact value={`${vial.units} UI`} label="na seringa" />
              <Fact value={`${fmtNumber2(vial.volumeMl)} ml`} label="volume" />
            </View>
          </>
        ) : (
          <View style={styles.art}>
            <MethodArt method={recipe.method} size={56} />
          </View>
        )}
      </View>
      <View role="list" aria-label="Receita" style={styles.line}>
        {line.map((item, i) => (
          <View key={item} role="listitem" style={styles.lineItem}>
            {i > 0 ? (
              <AppText size={fontSize.md} color={colors.muted} {...HIDDEN}>
                {"·"}
              </AppText>
            ) : null}
            <AppText size={fontSize.md} color={i === 0 ? colors.text : colors.muted}>
              {item}
            </AppText>
          </View>
        ))}
      </View>
      {vial ? (
        <View style={styles.syringe}>
          <SyringeFigure profile={syringeProfile(vial.syringeUnits)} units={vial.units} tip="needle" showZero slim />
          <View style={styles.caption}>
            <Info size={14} color={colors.muted} />
            <AppText size={fontSize.sm} color={colors.muted}>
              Leia na borda do êmbolo · imagem ilustrativa
            </AppText>
          </View>
        </View>
      ) : null}
      <Button label={recipeCta(isDue)} icon={Check} size="lg" wide onPress={onRegister} style={styles.cta} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPen ? "Outra dose" : "Outra dose ou frasco novo"}
        onPress={onOther}
        style={({ pressed }) => [styles.other, pressed && styles.pressed]}
      >
        <SlidersHorizontal size={18} color={colors.text} />
        <AppText heading size={fontSize.lg}>
          Outra dose
        </AppText>
      </Pressable>
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 12, paddingTop: 18, paddingBottom: 8 },
  title: { flexShrink: 1, minWidth: 0 },
  head: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, justifyContent: "space-between" },
  badge: { flexDirection: "row", alignItems: "center", gap: 5 },
  main: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14 },
  dose: { flexDirection: "row", alignItems: "baseline", gap: 4 },
  tabular: { fontVariant: ["tabular-nums"] },
  divider: { alignSelf: "stretch", width: 1, marginVertical: 4, backgroundColor: colors.borderSoft },
  vial: { flexDirection: "row", gap: 16 },
  art: { marginLeft: "auto" },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  lineItem: { flexDirection: "row", alignItems: "center", gap: 6, marginRight: 6 },
  syringe: { marginTop: 6 },
  cta: { marginTop: 8, borderRadius: 16 },
  caption: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 6 },
  other: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    alignSelf: "center",
    minHeight: 44,
    marginTop: -4,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  pressed: { opacity: 0.7 },
}));
