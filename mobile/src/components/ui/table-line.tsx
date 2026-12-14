import type { ReactNode, Ref } from "react";
import { Pressable, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import { fmtNumber } from "@shared/lib/format";
import type { FoodArt as FoodArtName } from "@shared/lib/food-art";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { FoodArtRow } from "./food-art";
import { AppText } from "./text";

/** Abaixo disso as linhas apertam (os mesmos 360 px de mesa.css). */
const NARROW_BELOW = 360;
const ART = { size: 27, narrow: 22 };

/** Uma linha sobre a mesa (.table-line do web): um traço fino em cima, sem cartão em volta. */
export function TableLine({ children, style, testID, ref }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string; ref?: Ref<View> }) {
  const styles = useStyles();
  return (
    <View ref={ref} style={[styles.line, style]} testID={testID}>
      {children}
    </View>
  );
}

type HitProps = {
  /** O que a linha inteira diz ("Almoço, 12:20, arroz e feijão, 590 kcal"). */
  label?: string;
  onPress: () => void;
  children: ReactNode;
  /** A linha abre e fecha o resto dela embaixo. */
  expanded?: boolean;
  hasPopup?: "dialog";
  /** A linha é um título da tela para o leitor, como o <h3> do web. */
  isHeading?: boolean;
  /** Divide a largura com um botão ao lado. */
  isShared?: boolean;
  testID?: string;
};

/** O toque da linha: a largura toda, com 56 px de altura. */
export function LineHit({ label, onPress, children, expanded, hasPopup, isHeading = false, isShared = false, testID }: HitProps) {
  const styles = useStyles();
  const isNarrow = useWindowDimensions().width < NARROW_BELOW;
  const hit = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      {...webAttrs({ "aria-expanded": expanded, "aria-haspopup": hasPopup })}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.hit, isNarrow && styles.hitNarrow, !isHeading && isShared && styles.shared, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
  if (!isHeading) return hit;
  return (
    <View role="heading" aria-level={3} style={isShared && styles.shared}>
      {hit}
    </View>
  );
}

type NameProps = {
  children: ReactNode;
  /** Ainda não aconteceu: em tinta apagada. */
  isOpen?: boolean;
  /** Registro dentro de uma refeição com mais de um: um degrau menor. */
  isInner?: boolean;
  /** Deixa o espaço livre para o texto ao lado. */
  isTight?: boolean;
};

export function LineName({ children, isOpen = false, isInner = false, isTight = false }: NameProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={isTight ? styles.tight : styles.name}>
      <AppText size={isInner ? fontSize.md : fontSize.lg} lineHeight={isInner ? 18 : 20.4} color={isOpen ? colors.muted : colors.text}>
        {children}
      </AppText>
    </View>
  );
}

/** Nome (ou desenho) com o apoio embaixo, no mesmo lugar do nome. */
export function LineCopy({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.copy}>{children}</View>;
}

export function LineSub({ children, isFull = false }: { children: ReactNode; isFull?: boolean }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <AppText size={fontSize.base} lineHeight={17.5} color={colors.muted} numberOfLines={isFull ? undefined : 2} style={styles.sub}>
      {children}
    </AppText>
  );
}

export function LineTime({ children }: { children: string }) {
  const colors = useThemeColors();
  return (
    <AppText size={fontSize.md} color={colors.muted}>
      {children}
    </AppText>
  );
}

export function LineArts({ arts }: { arts: readonly FoodArtName[] }) {
  const isNarrow = useWindowDimensions().width < NARROW_BELOW;
  return <FoodArtRow arts={arts} size={isNarrow ? ART.narrow : ART.size} />;
}

/** Número da linha, alinhado à direita em todas ("590 kcal", "850 ml"). */
export function LineAmount({ value, unit = "kcal", isInner = false, testID }: { value: number; unit?: string; isInner?: boolean; testID?: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isNarrow = useWindowDimensions().width < NARROW_BELOW;
  return (
    <View style={[styles.amount, isNarrow && styles.amountNarrow]}>
      <AppText size={isInner ? fontSize.md : fontSize.lg} lineHeight={22} align="right" numberOfLines={1}>
        <AppText size={isInner ? fontSize.md : fontSize.lg} lineHeight={22} testID={testID}>
          {fmtNumber(value)}
        </AppText>
        <AppText size={fontSize.base} lineHeight={22} color={colors.muted}>
          {` ${unit}`}
        </AppText>
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  line: { borderTopWidth: 1, borderTopColor: colors.tableLine },
  hit: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 56, paddingVertical: 6 },
  hitNarrow: { gap: 9 },
  shared: { flex: 1, minWidth: 0 },
  pressed: { backgroundColor: colors.wash },
  name: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  tight: { flexShrink: 0, maxWidth: "70%" },
  copy: { flex: 1, minWidth: 0 },
  sub: { marginTop: 1 },
  amount: { flexShrink: 0, minWidth: 72 },
  amountNarrow: { minWidth: 62 },
}));
